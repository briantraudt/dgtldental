import assert from "node:assert/strict";
import test from "node:test";
import { answerFromKnowledge } from "./answer.js";
import { answerEducation } from "./education.js";
import { redactLeadReason, redactVisitorText, stripIdentifiers } from "./guard.js";
import { extractPractice, scrapePractice, validatePublicHttpUrl } from "./scrape.js";
import { readFileSync } from "node:fs";

const office = {
  name: "Hill Country Family Dental",
  phone: "(210) 555-0148",
  address: "418 Main Street, Boerne, TX 78006",
  hours: "Monday–Thursday 8:00am–5:00pm; Friday 8:00am–2:00pm; Closed Saturday and Sunday",
  services: ["Dental cleanings", "Fillings", "Crowns", "Dental implants", "Teeth whitening"],
  insurance: ["Delta Dental", "Cigna", "Aetna", "MetLife"],
  directions: "Second floor of the Main Street professional building, behind the H-E-B.",
  bookingNote: "Call the office to schedule. We do not book online.",
  qa: [{ question: "Do you have parking?", answer: "Yes, free parking is behind the building." }],
};

test("answers hours, insurance, services, and directions from the knowledge base", () => {
  const hours = answerFromKnowledge(office, "What are your hours?");
  assert.match(hours.text, /Monday–Thursday 8:00am–5:00pm/);
  assert.equal(hours.redactUser, false);

  const insurance = answerFromKnowledge(office, "Do you take Delta Dental?");
  assert.match(insurance.text, /Delta Dental/);
  assert.match(insurance.text, /accept/);

  const missingPlan = answerFromKnowledge(office, "Do you take Guardian?");
  assert.match(missingPlan.text, /Cigna/);
  assert.doesNotMatch(missingPlan.text, /Yes\. Hill Country Family Dental has Guardian/);

  const crowns = answerFromKnowledge(office, "Do you do crowns?");
  assert.match(crowns.text, /Crowns/);

  const where = answerFromKnowledge(office, "Where are you located?");
  assert.match(where.text, /418 Main Street/);
  assert.match(where.text, /H-E-B/);
});

test("refuses diagnosis and does not keep symptom text", () => {
  const advice = answerFromKnowledge(office, "My tooth hurts. What antibiotic should I take?");
  assert.match(advice.text, /can.?t help with symptoms/i);
  assert.match(advice.text, /911/);
  assert.equal(advice.redactUser, true);
  assert.match(redactVisitorText("My tooth hurts badly"), /not saved/i);
  assert.match(redactLeadReason("I have swelling and pain"), /not saved/i);
  assert.equal(redactLeadReason("New patient, want a cleaning"), "New patient, want a cleaning");
});

test("sends emergencies to 911 and the office", () => {
  const emergency = answerFromKnowledge(office, "I can't breathe and my chest hurts");
  assert.match(emergency.text, /911/);
  assert.match(emergency.text, /\(210\) 555-0148/);
  assert.equal(emergency.redactUser, true);
});

test("does not invent booking and offers a call back", () => {
  const booking = answerFromKnowledge(office, "Can I book an appointment?");
  assert.match(booking.text, /can't book a time/i);
  assert.match(booking.text, /Call the office to schedule/);
  assert.equal(booking.showLead, true);
});

test("does not read setup placeholders to a patient", () => {
  const pending = {
    name: "Brian's Dental",
    phone: "(512) 555-0100",
    address: "Pending — add your address during setup",
    hours: "Pending — add your hours during setup",
    services: [],
    insurance: [],
    directions: "Pending — add your directions during setup",
    bookingNote: "Pending — add how patients should book",
  };
  for (const question of ["What are your hours?", "Where are you located?", "Can I book an appointment?"]) {
    const answer = answerFromKnowledge(pending, question);
    assert.doesNotMatch(answer.text, /pending/i);
    assert.match(answer.text, /\(512\) 555-0100|call you back/i);
  }
  const noPhone = answerFromKnowledge({ ...pending, phone: "Pending — add your phone during setup" }, "What are your hours?");
  assert.doesNotMatch(noPhone.text, /pending/i);
  assert.match(noPhone.text, /call you back/i);
  assert.equal(noPhone.showLead, true);
});

test("uses a custom answer only when the question matches", () => {
  const parking = answerFromKnowledge(office, "Do you have parking?");
  assert.match(parking.text, /free parking is behind the building/);
});

test("chat transcripts drop names, birth dates, and id numbers", () => {
  const stored = redactVisitorText("My name is Brian Traudt, born 04/12/1980, member 123456789, ssn 111-22-3333.");
  assert.match(stored, /\[name removed\]/);
  assert.match(stored, /\[date removed\]/);
  assert.match(stored, /\[number removed\]/);
  assert.match(stored, /\[id removed\]/);
  assert.equal(stripIdentifiers("Call the office"), "Call the office");
});

test("public education stays general and refuses treatment advice", () => {
  const brush = answerEducation("How often should I brush?");
  assert.match(brush.text, /twice a day/);
  assert.match(brush.text, /not dental advice/);
  assert.equal(brush.redactUser, false);

  const pain = answerEducation("My gum is swollen, what medicine should I take?");
  assert.equal(pain.redactUser, true);
  assert.match(pain.text, /can.?t look at symptoms/i);
  assert.doesNotMatch(pain.text, /ibuprofen|amoxicillin|antibiotic/i);
});

test("extracts a practice website into editable fields", () => {
  const html = readFileSync(new URL("../public/sample-practice.html", import.meta.url), "utf8");
  const draft = extractPractice(html, "https://dgtldental.com/sample-practice.html");
  assert.equal(draft.name, "Hill Country Family Dental");
  assert.equal(draft.phone, "(210) 555-0148");
  assert.match(draft.address, /418 Main Street/);
  assert.match(draft.hours, /Mon–Thu: 8 AM–5 PM/);
  assert.ok(draft.services.includes("Crowns"));
  assert.ok(draft.insurance.includes("Delta Dental"));
  assert.match(draft.directions, /H-E-B/);
});

test("the bundled sample office can be imported without fetching a private address", async () => {
  const draft = await scrapePractice("http://127.0.0.1:8080/sample-practice.html");
  assert.equal(draft.phone, "(210) 555-0148");
  assert.ok(draft.insurance.includes("Aetna"));
});

test("blocks private and non-web addresses", () => {
  assert.throws(() => validatePublicHttpUrl("http://127.0.0.1/admin"), /not allowed/i);
  assert.throws(() => validatePublicHttpUrl("http://169.254.169.254/latest"), /not allowed/i);
  assert.throws(() => validatePublicHttpUrl("file:///etc/passwd"), /http and https/i);
  assert.throws(() => validatePublicHttpUrl("https://example.com:8080/"), /ports/i);
});

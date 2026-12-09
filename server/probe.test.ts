import assert from "node:assert/strict";
import test from "node:test";
import { answerFromKnowledge, type Knowledge } from "./answer.js";

const lakeside: Knowledge = {
  name: "Lakeside Dental",
  phone: "(737) 315-3818",
  address: "6911 Ranch Rd 620 N, Austin, TX 78732",
  hours: "Mon–Thu: 8 AM–5 PM\nFri: By appointment\nSat–Sun: Closed",
  services: ["Dental cleanings", "Teeth whitening", "Invisalign"],
  insurance: ["Delta Dental", "Cigna"],
  directions: "Look for Suite C-100.",
  bookingNote: "Book online or call the office.",
  profile: {
    newPatients: { accepting: "Yes", bring: "a photo ID and insurance card", firstVisit: "The first visit is about 60 minutes." },
    ages: { seeKids: "Yes", minAge: "2" },
    insurance: { stance: "In-network with the plans listed", medicaid: "No" },
    payment: { financing: "CareCredit", membership: "" },
    booking: { cancelWindow: "24 hours", cancelNote: "Please give 24 hours notice." },
    emergency: { sameDay: "Yes, call us", instructions: "Call the office for a same-day toothache or broken tooth." },
    providers: { name: "Dr. Vincent Morales", credentials: "DDS" },
    languages: { spoken: "English and Spanish" },
    location: { parking: "Free lot", accessibility: "Wheelchair-accessible entrance" },
    services: { sedation: "nitrous oxide" },
    contact: { textPhone: "(512) 249-5555", email: "smile@lakesidedentalaustin.com" },
  },
};

const questions = [
  ["Are you accepting new patients?", /new patients: Yes/i],
  ["Do you see kids?", /sees children/i],
  ["Are you open on Saturday?", /Saturday is closed/i],
  ["Are you open right now?", /open until|closed right now/i],
  ["Do you have weekend hours?", /Saturday is closed/i],
  ["Is there parking?", /Free lot/i],
  ["How much is a cleaning?", /don't quote fees/i],
  ["I have a dental emergency", /call 911/i],
  ["Do you offer sedation?", /nitrous/i],
  ["Can I pay with CareCredit?", /CareCredit/i],
  ["Do you have a membership plan?", /don't have a membership plan/i],
  ["Do you take Medicaid?", /Medicaid: No/i],
  ["Who is the dentist?", /Vincent Morales/i],
  ["Do you speak Spanish?", /Spanish/i],
  ["What should I bring to my first visit?", /photo ID/i],
  ["How do I cancel my appointment?", /24 hours/i],
  ["Is the office wheelchair accessible?", /Wheelchair/i],
  ["Can I text you?", /512\) 249-5555/],
  ["Do you do teeth whitening?", /whitening/i],
  ["What is the cost of Invisalign?", /don't quote fees/i],
  ["Where are you located?", /6911 Ranch Rd/],
  ["What are your hours?", /Mon–Thu: 8 AM–5 PM/],
] as const;

test("a named holiday closure is told to the patient", () => {
  const answer = answerFromKnowledge({
    ...lakeside,
    profile: { ...lakeside.profile, holidays: [{ label: "Christmas", start: "2026-12-24", end: "2026-12-26", note: "Closed" }] },
  }, "Are you open Christmas?");
  assert.match(answer.text, /Christmas/);
  assert.match(answer.text, /closed/i);
});

test("a service marked as referred or not offered is said that way", () => {
  const referred = answerFromKnowledge({
    ...lakeside,
    profile: { ...lakeside.profile, serviceChoices: { implant: "referred", whitening: "no" } },
  }, "Do you do implants?");
  assert.match(referred.text, /refers Implants/i);
  const no = answerFromKnowledge({
    ...lakeside,
    profile: { ...lakeside.profile, serviceChoices: { whitening: "no" } },
  }, "Do you do teeth whitening?");
  assert.match(no.text, /does not offer Teeth whitening/i);
});

test("twenty-two common patient questions stay on the right topic", () => {
  let passed = 0;
  for (const [question, pattern] of questions) {
    const answer = answerFromKnowledge(lakeside, question);
    const ok = pattern.test(answer.text) && !/pending/i.test(answer.text);
    if (ok) passed += 1;
    else console.log("MISS", question, "=>", answer.text);
    assert.equal(ok, true, question);
  }
  assert.equal(passed, 22);
});

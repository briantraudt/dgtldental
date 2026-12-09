import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { combineHours } from "./practice-hours.js";
import { isGenericPracticeName, nameFromHostname } from "./practice-name.js";
import { extractPractice } from "./scrape.js";

const lakeside = readFileSync(new URL("./fixtures/lakeside.html", import.meta.url), "utf8");
const hillCountry = readFileSync(new URL("./fixtures/hill-country.html", import.meta.url), "utf8");
const sample = readFileSync(new URL("../public/sample-practice.html", import.meta.url), "utf8");

test("rejects SEO headlines and builds a name from the domain", () => {
  assert.equal(isGenericPracticeName("Dentist in Austin, TX"), true);
  assert.equal(isGenericPracticeName("Best dentist near me"), true);
  assert.equal(isGenericPracticeName("Family Dentistry"), true);
  assert.equal(nameFromHostname("https://lp.lakesidedentalaustin.com/"), "Lakeside Dental Austin");
});

test("Lakeside uses the logo name, phone, address, and clean hours", () => {
  const draft = extractPractice(lakeside, "https://lp.lakesidedentalaustin.com/");
  assert.equal(draft.name, "Lakeside Dental");
  assert.equal(draft.phone, "(737) 315-3818");
  assert.match(draft.address, /6911 Ranch Rd 620 N/);
  assert.match(draft.address, /78732/);
  assert.equal(draft.hours, "Mon–Thu: 8 AM–5 PM\nFri: By appointment\nSat–Sun: Closed");
  assert.ok(draft.services.includes("Crowns"));
  assert.ok(draft.insurance.includes("Delta Dental"));
  assert.ok(draft.insurance.includes("Cigna"));
  assert.doesNotMatch(draft.hours, /Google Maps|6911|front desk/i);
});

test("Hill Country prefers the Dentist schema name and hours", () => {
  const draft = extractPractice(hillCountry, "https://www.hillcountryfamilydental.com/");
  assert.equal(draft.name, "Hill Country Family Dental");
  assert.equal(draft.phone, "(512) 249-9147");
  assert.match(draft.address, /12129 North FM 620/);
  assert.match(draft.hours, /^Mon–Thu: 8 AM–5 PM/);
  assert.match(draft.hours, /Fri–Sun: Closed/);
  assert.ok(draft.services.includes("Dental implants"));
  assert.ok(draft.insurance.includes("Delta Dental"));
});

test("the sample office stays specific and normalized", () => {
  const draft = extractPractice(sample, "https://dgtldental.com/sample-practice.html");
  assert.equal(draft.name, "Hill Country Family Dental");
  assert.equal(draft.phone, "(210) 555-0148");
  assert.match(draft.address, /418 Main Street/);
  assert.match(draft.hours, /Mon–Thu: 8 AM–5 PM/);
  assert.match(draft.hours, /Fri: 8 AM–2 PM/);
  assert.ok(draft.services.includes("Crowns"));
  assert.ok(draft.insurance.includes("Delta Dental"));
  assert.match(draft.directions, /H-E-B/);
});

test("duplicate hour sentences collapse", () => {
  const hours = combineHours(
    "",
    "The front desk answers Monday to Thursday, 8 AM to 5 PM. The front desk answers Monday to Thursday, 8 AM to 5 PM.",
  );
  assert.equal(hours, "Mon–Thu: 8 AM–5 PM");
});

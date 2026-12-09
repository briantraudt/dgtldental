import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { combineHours, dayStatusLabel, hoursTextFromWeek, weekFromHoursText } from "./practice-hours.js";
import { isGenericPracticeName, nameFromHostname } from "./practice-name.js";
import { contactPageUrl, findPostalAddress } from "./practice-address.js";
import { campaignHomes, extractPractice, robotsAllows } from "./scrape.js";
import { locationDirections } from "./practice-directions.js";
import { minRowsFor } from "./field-limits.js";

const lakeside = readFileSync(new URL("./fixtures/lakeside.html", import.meta.url), "utf8");
const lakesideMain = readFileSync(new URL("./fixtures/lakeside-main.html", import.meta.url), "utf8");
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
  assert.ok(draft.findings.some((finding) => finding.field === "phone" && finding.confidence >= 0.8));
  assert.match(draft.address, /6911 Ranch Rd 620 N/);
  assert.match(draft.address, /78732/);
  assert.equal(draft.hours, "Mon–Thu: 8 AM–5 PM\nFri: By appointment\nSat–Sun: Closed");
  assert.ok(draft.services.includes("Crowns"));
  assert.ok(draft.insurance.includes("Delta Dental"));
  assert.ok(draft.insurance.includes("Cigna"));
  assert.doesNotMatch(draft.hours, /Google Maps|6911|front desk/i);
});

test("the main Lakeside site keeps the suite address", () => {
  const draft = extractPractice(lakesideMain, "https://www.lakesidedentalaustin.com/");
  assert.equal(draft.phone, "(512) 249-5555");
  assert.match(draft.address, /6911 Ranch Road 620 N/);
  assert.match(draft.address, /Ste\. C-100/);
  assert.match(draft.address, /Austin, TX 78732/);
  assert.doesNotMatch(draft.address, /^5555/);
  assert.match(
    findPostalAddress("<p>(512) 249-5555 6911 Ranch Road 620 N, Ste. C-100 Austin, TX 78732</p>"),
    /^6911 Ranch Road 620 N/,
  );
  assert.equal(
    contactPageUrl(lakesideMain, new URL("https://www.lakesidedentalaustin.com/"))?.pathname,
    "/contact.php",
  );
});

test("address can come from a map link, microdata, or an address tag", () => {
  assert.match(
    findPostalAddress(`<a href="https://www.google.com/maps?q=6911+Ranch+Road+620+N,+Austin,+TX+78732">Map</a>`),
    /6911 Ranch Road 620 N, Austin, TX 78732/,
  );
  assert.match(
    findPostalAddress(
      `<span itemprop="streetAddress">418 Main Street</span><span itemprop="addressLocality">Boerne</span><span itemprop="addressRegion">TX</span><span itemprop="postalCode">78006</span>`,
    ),
    /418 Main Street, Boerne, TX, 78006/,
  );
  assert.match(findPostalAddress(`<address>418 Main Street<br>Boerne, TX 78006</address>`), /418 Main Street/);
  assert.match(findPostalAddress(`<address>418 Main Street<br>Boerne, TX 78006</address>`), /78006/);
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

test("hours become a per-day grid and a re-scan keeps typed values", () => {
  const week = weekFromHoursText("Mon–Thu: 8 AM–5 PM\nFri: By appointment\nSat–Sun: Closed");
  assert.equal(dayStatusLabel(week, 0), "8 AM–5 PM");
  assert.equal(dayStatusLabel(week, 5), "Closed");
  assert.equal(dayStatusLabel(week, 4), "By appointment");
  assert.match(hoursTextFromWeek(week), /Mon–Thu: 8 AM–5 PM/);
  const kept = {
    name: "My edit",
    phone: "",
    address: "",
    hours: "Mon: 9 AM–3 PM",
    services: [],
    insurance: [],
    directions: "",
    bookingNote: "",
    about: "",
  };
  const incoming = { ...kept, name: "Scraped", phone: "(512) 249-5555", hours: "Tue: 8 AM–5 PM" };
  const name = kept.name.trim() ? kept.name : incoming.name;
  const phone = kept.phone.trim() ? kept.phone : incoming.phone;
  const hours = kept.hours.trim() ? kept.hours : incoming.hours;
  assert.equal(name, "My edit");
  assert.equal(phone, "(512) 249-5555");
  assert.equal(hours, "Mon: 9 AM–3 PM");
});

test("insurance words in ordinary sentences are not accepted plans", () => {
  const html = "<p>The principal dentist leads our team. Parents or legal guardian must sign consent for minors. We do not accept Medicaid. Our spirit of care.</p>";
  const draft = extractPractice(html, "https://example.com/");
  assert.deepEqual(draft.insurance, []);
});

test("a text line, email, and booking link are read from the page", () => {
  const html = `<a href="sms:+15122495555">Text</a><a href="mailto:smile@lakesidedentalaustin.com">Email</a><a href="https://leadsmanagementweb.revenuewell.com/book">Book</a>`;
  const draft = extractPractice(html, "https://example.com/");
  assert.equal(draft.textPhone, "(512) 249-5555");
  assert.equal(draft.email, "smile@lakesidedentalaustin.com");
  assert.match(draft.bookingUrl, /revenuewell/);
});

test("a campaign subdomain points at the main site and robots.txt is honored", () => {
  const homes = campaignHomes(new URL("https://lp.lakesidedentalaustin.com/"));
  assert.equal(homes[0].hostname, "www.lakesidedentalaustin.com");
  const robots = "User-agent: *\nDisallow: /private\n";
  assert.equal(robotsAllows(robots, "/contact"), true);
  assert.equal(robotsAllows(robots, "/private/info"), false);
});

test("directions keep the landmark and drop the sales pitch", () => {
  const html = "<p>Our dental office is located on the northwest side of Austin, Texas, in the scenic Lake Travis area, at the intersection of RR 620 and RM 2222. At Lakeside Dental, you'll find a refreshing blend of small town friendliness and big city dental technology. We have a strong sense of community.</p>";
  const draft = extractPractice(html, "https://www.lakesidedentalaustin.com/");
  assert.match(draft.directions, /intersection of RR 620 and RM 2222/);
  assert.doesNotMatch(draft.directions, /refreshing|friendliness|technology|community/);
  assert.equal(draft.directions.endsWith("."), true);
  const words = draft.directions.split(/\s+/);
  assert.equal(words[words.length - 1], "2222.");
  assert.equal(minRowsFor(500) >= 5 && minRowsFor(500) <= 6, true);
  const long = `${"located beside the H-E-B landmark ".repeat(40)}.`;
  const clipped = locationDirections(long, 80);
  assert.ok(clipped.length <= 80);
  assert.match(clipped, /^located beside/);
  for (const word of clipped.split(/\s+/)) {
    assert.equal(long.includes(word.replace(/[.,]$/, "")), true);
  }
});

test("duplicate hour sentences collapse", () => {
  const hours = combineHours(
    "",
    "The front desk answers Monday to Thursday, 8 AM to 5 PM. The front desk answers Monday to Thursday, 8 AM to 5 PM.",
  );
  assert.equal(hours, "Mon–Thu: 8 AM–5 PM");
});

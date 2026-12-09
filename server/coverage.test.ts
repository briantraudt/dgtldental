import assert from "node:assert/strict";
import test from "node:test";
import { coverageFieldHref, coverageGroups, coverageItems, coverageLinks, coverageScore } from "../src/lib/coverage.ts";
import { fieldSlug } from "../src/lib/office-fields.ts";
import { emptyProfile } from "../src/lib/office-profile.ts";

test("the coverage meter counts about 35 question types", () => {
  const items = coverageItems({
    name: "",
    phone: "",
    address: "",
    hours: "",
    services: [],
    insurance: [],
    directions: "",
    bookingNote: "",
    about: "",
    profile: emptyProfile(),
  });
  assert.ok(items.length >= 34 && items.length <= 36);
  const score = coverageScore({
    name: "Lakeside Dental",
    phone: "(737) 315-3818",
    address: "6911 Ranch Rd 620 N, Austin, TX 78732",
    hours: "Mon–Thu: 8 AM–5 PM",
    services: ["Cleanings"],
    insurance: ["Delta Dental"],
    directions: "Suite C-100",
    bookingNote: "Call the office",
    about: "Family dentistry",
    profile: {
      ...emptyProfile(),
      newPatients: { accepting: "Yes", bring: "ID", firstVisit: "60 minutes" },
      ages: { seeKids: "Yes", minAge: "2" },
      insurance: { stance: "In-network", medicaid: "No" },
      payment: { methods: "Visa", financing: "CareCredit", membership: "None" },
      booking: { method: "Call", url: "", cancelWindow: "24 hours", cancelNote: "24 hours notice" },
      emergency: { sameDay: "Yes, call us", instructions: "Call us" },
      providers: { name: "Dr. Morales", credentials: "DDS", bio: "Family dentist", photoUrl: "" },
      languages: { spoken: "English and Spanish" },
      contact: { textPhone: "(512) 249-5555", email: "smile@example.com" },
      location: { parking: "Free lot", accessibility: "Wheelchair entrance" },
      services: { sedation: "Nitrous" },
      holidays: [{ label: "Christmas", start: "2026-12-24", end: "2026-12-25", note: "Closed" }],
    },
  });
  assert.equal(score.ready, score.total);
});

test("every question type links to the wizard step that edits it", () => {
  const input = {
    name: "",
    phone: "",
    address: "",
    hours: "",
    services: [],
    insurance: [],
    directions: "",
    bookingNote: "",
    about: "",
    profile: emptyProfile(),
  };
  const items = coverageItems(input);
  const links = coverageLinks(input);
  assert.deepEqual(links.map((item) => item.id).sort(), items.map((item) => item.id).sort());
  assert.equal(fieldSlug("Do you treat children?"), "do-you-treat-children");
  const patients = coverageGroups(input).find((group) => group.label === "Patients");
  assert.ok(patients);
  assert.deepEqual(
    patients.items.filter((item) => !item.ready).map((item) => item.label),
    ["Services", "A named service", "New patients", "First visit", "What to bring", "Children"],
  );
  assert.equal(coverageFieldHref(3, "accepting-new-patients"), "/onboarding?step=3&focus=accepting-new-patients");
  const insurance = coverageGroups(input).find((group) => group.label === "Insurance");
  assert.deepEqual(insurance?.items.map((item) => item.label), ["Insurance list", "Insurance stance", "Medicaid", "Financing", "Membership plan", "Payment methods"]);
  assert.equal(links.filter((item) => item.step == null).every((item) => item.ready && item.fieldId === ""), true);
});

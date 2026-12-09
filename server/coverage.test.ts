import assert from "node:assert/strict";
import test from "node:test";
import { coverageItems, coverageScore } from "../src/lib/coverage.ts";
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

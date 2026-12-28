// Fixed, fictional office examples. No free text, patient data, or network requests.
export const officeDemoExamples = [
  {
    "key": "hours",
    "question": "What are your office hours?",
    "answer": "This example office is open Monday through Friday, 8 a.m. to 5 p.m. A real practice can provide its own published hours."
  },
  {
    "key": "insurance",
    "question": "Do you accept my insurance?",
    "answer": "The front desk can confirm whether your plan is accepted and what your benefits cover. Please contact the practice directly; do not share your member ID here."
  },
  {
    "key": "new-patients",
    "question": "Are you accepting new patients?",
    "answer": "The practice can publish its new-patient information. For appointment availability, contact the front desk."
  },
  {
    "key": "callback",
    "question": "Can someone call me back?",
    "answer": "In an installed assistant, a visitor can request a callback from the office. This is a scripted demo: no information is collected, and no request is sent."
  }
] as const;

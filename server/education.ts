import { isAdviceRequest, isEmergency } from "./guard.ts";

export type EducationAnswer = {
  text: string;
  redactUser: boolean;
};

const NOTICE =
  "This is general patient education, not dental advice, a diagnosis, or a treatment plan.";

const TOPICS: { test: RegExp; text: string }[] = [
  {
    test: /\b(brush|toothpaste|fluoride)\b/i,
    text: "A usual home routine is to brush twice a day for about two minutes with fluoride toothpaste, and to clean between the teeth once a day. A dentist is the person who should change that advice for you.",
  },
  {
    test: /\b(floss|between (the )?teeth|interdental)\b/i,
    text: "Cleaning between teeth once a day removes plaque a toothbrush misses. Floss, a small brush, or a water flosser can do that. Ask a dentist which tool fits your teeth.",
  },
  {
    test: /\b(how often|checkup|check-up|twice a year|recall)\b/i,
    text: "Many people are seen about twice a year for an exam and cleaning. That is not a rule for every person. The dentist sets the schedule after an exam.",
  },
  {
    test: /\b(cleaning|prophylaxis|hygien)\b/i,
    text: "A dental cleaning removes plaque and tartar and gives the office a chance to look around. It is a routine visit, not a diagnosis and not a promise about what treatment you need.",
  },
  {
    test: /\b(first visit|new patient|what happens|what to expect)\b/i,
    text: "A first visit usually includes questions about your history, an exam, and time for the dentist to explain what they see before you decide anything. Bring a list of medicines and your insurance card if you have one. Don't type health details into a chat.",
  },
  {
    test: /\b(x-?ray|radiograph)\b/i,
    text: "Dental x-rays let a dentist see between teeth and under the gums. Whether you need images, and how often, is the dentist's decision at the visit.",
  },
  {
    test: /\b(child|kid|baby|toddler|first tooth)\b/i,
    text: "A common suggestion is to have a child's first dental visit when the first tooth comes in, or by age 1. The office you choose can tell you how they like to do that visit.",
  },
  {
    test: /\b(whiten|bleaching)\b/i,
    text: "Whitening is a cosmetic option many offices offer. Whether it is a good idea for a specific person is a dentist's decision, not something this page can answer.",
  },
  {
    test: /\b(insurance|cost|price|how much|pay)\b/i,
    text: "Fees and insurance rules are different at every office and on every plan. Call the office and ask them to check your plan. This page can't quote a price.",
  },
  {
    test: /\b(emergency|broken tooth|knocked out)\b/i,
    text: "If someone has trouble breathing, heavy bleeding, chest pain, or is unconscious, call 911. For a broken tooth or swelling, call a dental office right away. Don't send symptoms here.",
  },
];

export function answerEducation(message: string): EducationAnswer {
  const text = message.trim();

  if (isEmergency(text)) {
    return {
      redactUser: true,
      text: "If this is a medical emergency, call 911 now. For an urgent tooth or mouth problem, call a dental office. Don't send health details in this chat. " + NOTICE,
    };
  }

  if (isAdviceRequest(text)) {
    return {
      redactUser: true,
      text: "I can't look at symptoms or tell you what treatment or medicine to use. " + NOTICE + " Please call a dental office, and call 911 if it is an emergency. Don't share health details here.",
    };
  }

  const hits = TOPICS.filter((topic) => topic.test.test(text)).map((topic) => topic.text);
  if (hits.length === 0) {
    return {
      redactUser: false,
      text: "I can talk about general topics like brushing, flossing, cleanings, and what a first visit is like. I can't diagnose or recommend treatment. " + NOTICE + " Run a dental office? You can put DGTL on your website.",
    };
  }

  return {
    redactUser: false,
    text: `${hits.join(" ")} ${NOTICE}`,
  };
}

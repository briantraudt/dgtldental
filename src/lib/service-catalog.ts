export const SERVICE_CATALOG = [
  { key: "cleaning", label: "Cleanings", test: /clean/i },
  { key: "exam", label: "Exams", test: /exam|check-?up/i },
  { key: "filling", label: "Fillings", test: /filling/i },
  { key: "crown", label: "Crowns", test: /crown/i },
  { key: "implant", label: "Implants", test: /implant/i },
  { key: "whitening", label: "Teeth whitening", test: /whiten/i },
  { key: "invisalign", label: "Invisalign", test: /invisalign|aligner/i },
  { key: "braces", label: "Braces", test: /braces|orthodont/i },
  { key: "extraction", label: "Extractions", test: /extraction|wisdom/i },
  { key: "root_canal", label: "Root canals", test: /root canal/i },
  { key: "denture", label: "Dentures", test: /denture/i },
  { key: "veneer", label: "Veneers", test: /veneer/i },
  { key: "kids", label: "Children's dentistry", test: /pediatric|children'?s dentistry/i },
  { key: "emergency_visit", label: "Same-day emergency visits", test: /same-day emergency/i },
] as const;

export type ServiceState = "" | "offered" | "referred" | "no";

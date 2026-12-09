export const FIELD_LIMITS = {
  name: 120,
  phone: 40,
  address: 200,
  website: 300,
  email: 160,
  password: 72,
  hours: 500,
  services: 500,
  insurance: 500,
  directions: 500,
  booking: 400,
  about: 500,
  emergency: 500,
  bio: 800,
  note: 400,
  shortText: 200,
  age: 20,
  credentials: 80,
  holiday: 80,
  url: 400,
  question: 240,
  answer: 800,
  message: 1000,
  preview: 240,
  languages: 120,
} as const;

export function minRowsFor(maxLength: number): number {
  return Math.min(6, Math.max(3, Math.round(maxLength / 90)));
}

export function nearLimit(length: number, maxLength: number): boolean {
  return length >= maxLength - 40 || length >= Math.ceil(maxLength * 0.8);
}

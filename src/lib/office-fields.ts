export function fieldSlug(label: string): string {
  return label.toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-+|-+$/g, "");
}

export type OfficeField = "name" | "phone" | "address" | "hours" | "services";

export type OfficeIssue = { field: OfficeField; message: string };

export function officeIssues(office: {
  name: string;
  phone: string;
  address: string;
  hours: string;
  services: string[];
}): OfficeIssue[] {
  const issues: OfficeIssue[] = [];
  if (office.name.trim().length < 2) issues.push({ field: "name", message: "Please add your practice name." });

  const digits = office.phone.replace(/\D/g, "");
  const ten = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  if (!office.phone.trim()) issues.push({ field: "phone", message: "We couldn't find your phone — please add it." });
  else if (ten.length !== 10) issues.push({ field: "phone", message: "Enter a 10-digit phone number." });

  if (!office.address.trim()) issues.push({ field: "address", message: "We couldn't find your address — please add it." });
  else if (!/\b\d{5}(?:-\d{4})?\b/.test(office.address)) {
    issues.push({ field: "address", message: "Add a ZIP code to the address." });
  }

  if (office.hours.trim().length < 2) issues.push({ field: "hours", message: "We couldn't find your hours — please add them." });
  if (office.services.length === 0) issues.push({ field: "services", message: "Add at least one service." });
  return issues;
}

export function issueSummary(count: number): string {
  return `Please fix ${count} field${count === 1 ? "" : "s"} before going live.`;
}

export function issueFor(issues: OfficeIssue[], field: OfficeField): string {
  return issues.find((issue) => issue.field === field)?.message || "";
}

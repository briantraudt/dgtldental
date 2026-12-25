// Pure response routing. No network, billing state mutations, or customer data.
export type CheckoutResponse = { url?: string; alreadyActive?: boolean; comingSoon?: boolean; needsBilling?: boolean };
export type CheckoutOutcome = { kind: "unavailable" | "active" | "billing" | "missing" } | { kind: "redirect"; url: string };

export function checkoutOutcome(response: CheckoutResponse): CheckoutOutcome {
  if (response.comingSoon === true) return { kind: "unavailable" };
  if (response.alreadyActive === true) return { kind: "active" };
  if (response.needsBilling === true) return { kind: "billing" };
  if (typeof response.url === "string" && response.url.trim().length > 0) return { kind: "redirect", url: response.url };
  return { kind: "missing" };
}

export function checkoutResumeRequested(value: string | null): boolean {
  return value === "cancelled" || value === "resume";
}

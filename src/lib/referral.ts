// Referral pilot attribution only. A candidate is not a verified partner or commission entitlement.
const STORAGE_KEY = "dgtl_partner_pilot";
const TTL_MS = 24 * 60 * 60 * 1000;
type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export function normalizeReferralCandidate(value: unknown): string | undefined {
  return typeof value === "string" && /^p-[a-f0-9]{16}$/.test(value) ? value : undefined;
}
export function referralFromQuery(search: string): string | undefined {
  const params = new URLSearchParams(search);
  if (params.get("utm_medium") !== "referral" || params.get("utm_campaign") !== "partner-pilot") return;
  return normalizeReferralCandidate(params.get("utm_source"));
}
export function captureReferral(search: string, storage: StorageLike, now = Date.now()): string | undefined {
  try {
    const existing = storage.getItem(STORAGE_KEY);
    if (existing) {
      try {
        const value = JSON.parse(existing);
        const code = normalizeReferralCandidate(value?.code);
        if (code && Number.isFinite(value?.capturedAt) && now >= value.capturedAt && now - value.capturedAt < TTL_MS) return code;
      } catch { /* Remove an invalid stored value. */ }
      storage.removeItem(STORAGE_KEY);
    }
    const code = referralFromQuery(search);
    if (code) storage.setItem(STORAGE_KEY, JSON.stringify({ code, capturedAt: now }));
    return code;
  } catch {
    // Storage can be unavailable in privacy mode. Do not interrupt registration or checkout.
    return referralFromQuery(search);
  }
}
export function browserReferralCandidate(): string | undefined {
  if (typeof window === "undefined") return;
  try { return captureReferral(window.location.search, window.sessionStorage); }
  catch { return referralFromQuery(window.location.search); }
}
export function clearBrowserReferralCandidate(): void {
  try { window.sessionStorage.removeItem(STORAGE_KEY); } catch { /* Storage unavailable. */ }
}
export function referralMetadata(value: unknown): Record<string,string> {
  const code = normalizeReferralCandidate(value);
  return code ? { referral_candidate: code, referral_campaign: "partner-pilot" } : {};
}

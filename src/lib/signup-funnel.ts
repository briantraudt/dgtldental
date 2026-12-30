// Fixed, nonclinical signup stages only. Never accept form values, URLs, or error text.
const EVENT_PATH = {
  signup_view: "/signup",
  signup_submit: "/signup",
  signup_registration_created: "/signup",
  signup_registration_failed: "/signup",
  signup_signin_failed: "/signup",
  signup_checkout_started: "/signup",
  signup_checkout_failed: "/signup",
  signup_checkout_unavailable: "/signup",
  signup_checkout_redirect: "/signup",
  signup_already_active: "/signup",
  signup_checkout_billing_required: "/signup",
  signup_checkout_missing_url: "/signup",
  checkout_retry_started: "/dashboard",
  checkout_retry_redirect: "/dashboard",
  checkout_retry_failed: "/dashboard",
  checkout_retry_unavailable: "/dashboard",
  checkout_confirm_missing: "/billing/success",
  checkout_confirmed: "/billing/success",
  checkout_confirm_unready: "/billing/success",
  checkout_confirm_failed: "/billing/success",
} as const;

export type SignupFunnelEvent = keyof typeof EVENT_PATH;
type VisitorIds = { sessionId: string; visitorId: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function buildSignupFunnelEvent(event: SignupFunnelEvent, ids: VisitorIds) {
  if (!Object.prototype.hasOwnProperty.call(EVENT_PATH, event)) return null;
  if (!UUID.test(ids.sessionId) || !UUID.test(ids.visitorId)) return null;
  return {
    event_type: event,
    event_data: {},
    page_path: EVENT_PATH[event],
    visitor_id: ids.visitorId,
    session_id: ids.sessionId,
  };
}

type FunnelRow = NonNullable<ReturnType<typeof buildSignupFunnelEvent>>;

// A navigation may await this best-effort write, but telemetry can never block checkout.
export async function recordSignupFunnelEvent(
  event: SignupFunnelEvent,
  ids: VisitorIds,
  insert: (row: FunnelRow) => PromiseLike<unknown>,
  maxWaitMs = 250,
): Promise<void> {
  const row = buildSignupFunnelEvent(event, ids);
  if (!row) return;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      Promise.resolve(insert(row)),
      new Promise<void>((resolve) => { timeout = setTimeout(resolve, maxWaitMs); }),
    ]);
  } catch {
    // Analytics is not required to register, sign in, or start a trial.
  } finally {
    if (timeout !== undefined) clearTimeout(timeout);
  }
}

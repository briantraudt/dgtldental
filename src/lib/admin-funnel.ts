// Directional, bounded client telemetry; never treat these counts as billing evidence.
type FunnelRow = { event_type: string; visitor_id: string | null; session_id: string | null; page_path: string | null };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STAGES = [
  { key: 'view', label: 'Signup viewed', events: ['signup_view'] },
  { key: 'submit', label: 'Signup submitted', events: ['signup_submit'] },
  { key: 'register', label: 'Account created', events: ['signup_registration_created'] },
  { key: 'redirect', label: 'Checkout opened', events: ['signup_checkout_redirect', 'checkout_retry_redirect'] },
  { key: 'confirm', label: 'Trial or subscription confirmed', events: ['checkout_confirmed'] },
  { key: 'recovery', label: 'Checkout or signup needs attention', events: ['signup_registration_failed', 'signup_signin_failed', 'signup_checkout_failed', 'signup_checkout_unavailable', 'signup_checkout_billing_required', 'signup_checkout_missing_url', 'checkout_retry_failed', 'checkout_retry_unavailable', 'checkout_confirm_missing', 'checkout_confirm_unready', 'checkout_confirm_failed'] },
] as const;

function eventPath(type: string) {
  if (type.startsWith('signup_')) return '/signup';
  if (type.startsWith('checkout_retry_')) return '/dashboard';
  if (type.startsWith('checkout_confirm')) return '/billing/success';
  return null;
}

export function summarizeSignupFunnel(rows: readonly FunnelRow[]) {
  return STAGES.map(stage => {
    const found = new Set<string>();
    let events = 0;
    for (const row of rows) {
      if (!(stage.events as readonly string[]).includes(row.event_type) || row.page_path !== eventPath(row.event_type)) continue;
      // Prefer the persistent visitor UUID; session is a fallback, not a person identifier.
      const id = [row.visitor_id, row.session_id].find(value => typeof value === 'string' && uuid.test(value));
      if (!id) continue;
      events++;
      found.add(id.toLowerCase());
    }
    return { key: stage.key, label: stage.label, trackedIds: found.size, events };
  });
}

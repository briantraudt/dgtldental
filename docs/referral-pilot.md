# DGTL partner referral pilot (draft)

Use this zero-fixed-cost attribution experiment for consultants referring dental offices to DGTL software (not patients or clinical services). No compensation offer, payments, discounts, automatically enrolled partners, or patient data.

1. Prepare a private list of up to three partner organizations with unique randomly generated opaque codes (16 lowercase hex characters after `p-`). Example for illustration only: `p-0123456789abcdef`.
2. After agreement to participate, provide each partner with a URL: `https://www.dgtldental.com/?utm_source=p-0123456789abcdef&utm_medium=referral&utm_campaign=partner-pilot`.
3. Existing page-view UTM tracking captures the landing visit. On the same browser tab, the first valid code is retained for up to 24 hours and passed into authenticated checkout. Direct signup links may also carry the same UTM fields. Checkout and subscription Stripe metadata store a **candidate**, not verified credit.
4. Use existing referral analytics to count landing visits; use Stripe test-mode checkout to verify metadata before sending links to real partners. For paid conversion, inspect successful paid invoices (excluding trials, failed invoices, refunds, test data, and existing customers); reconcile subscription metadata against the private partner list. Do not infer the partner is entitled to payment from user-editable metadata.
5. Run 30 days; target three participating partners and one net-new paying practice. Report unique referral visitors, trial starts, verified paid conversions, and net collected revenue. Same-tab-only scope means attribution can be lost across browsers or new tabs; scanner traffic and self-referral are not qualified conversions.

The suggested 20% of the first six months is a proposal, not an activated contract. Obtain owner approval and appropriate legal/compliance review of the partner structure and disclosures before offering compensation; never pay for clinical or patient referrals. No changes to Stripe prices, subscriptions, trial period, access control, or payment settings are required by this pilot.

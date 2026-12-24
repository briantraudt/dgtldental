import { AppShell, DraftBanner } from "@/components/AppShell";

export default function Terms() {
  return (
    <AppShell document>
      <DraftBanner />
      <h1 className="text-3xl font-light tracking-tight">Terms of Use</h1>
      <p className="mt-2 text-sm text-muted-foreground">Draft · Good Business HQ LLC · DGTL Dental · Last updated December 7, 2026</p>
      <div className="mt-8 space-y-6 text-sm leading-relaxed text-foreground/90">
        <section>
          <h2 className="text-lg font-medium">The service</h2>
          <p className="mt-2">Good Business HQ LLC offers DGTL, a chat widget a dental office can put on its website. The widget answers from the information that office provides, takes a name and contact when a visitor asks for a call, and does not book appointments or connect to a practice management system.</p>
        </section>
        <section>
          <h2 className="text-lg font-medium">Not dental or medical advice</h2>
          <p className="mt-2">DGTL is not a dentist, not a medical device, and not a substitute for a clinician. It must not be used to diagnose, treat, or ask patients for symptoms. Practices are responsible for the accuracy of the hours, services, insurance, and other facts they publish. Visitors with an emergency should call 911 or the office.</p>
        </section>
        <section>
          <h2 className="text-lg font-medium">Price and trial</h2>
          <p className="mt-2">The self-serve plan is $99 per month for one location, with a 14-day free trial and no setup fee. A payment method is collected at checkout. After the trial, Stripe bills monthly until the practice cancels. Cancel in the billing portal. Cancellation stops future charges; the current period follows the portal rules shown at cancellation. Taxes are not collected in this version and may be added later.</p>
        </section>
        <section>
          <h2 className="text-lg font-medium">Accounts</h2>
          <p className="mt-2">You must give accurate practice information and keep your login private. You may install the snippet only for a location with an active trial or subscription. You will not use DGTL to collect health histories, insurance member ids, or other records you would keep in a chart.</p>
        </section>
        <section>
          <h2 className="text-lg font-medium">Acceptable use</h2>
          <p className="mt-2">Do not use the service to break the law, to mislead patients, or to send the assistant information you are not allowed to share. We may suspend a location that is using the widget to give treatment advice or to store health details.</p>
        </section>
        <section>
          <h2 className="text-lg font-medium">Liability</h2>
          <p className="mt-2">The service is provided as-is. To the extent the law allows, Good Business HQ LLC is not liable for lost profits, patient decisions, or website downtime, and its total liability related to a location is limited to the fees paid for that location in the three months before the claim. Some states do not allow these limits. This draft needs a lawyer before it is treated as the contract.</p>
        </section>
        <section>
          <h2 className="text-lg font-medium">Contact</h2>
          <p className="mt-2">Good Business HQ LLC · hello@dgtldental.com</p>
        </section>
      </div>
    </AppShell>
  );
}


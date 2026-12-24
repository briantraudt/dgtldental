import { AppShell, DraftBanner } from "@/components/AppShell";

export default function Privacy() {
  return (
    <AppShell document>
      <DraftBanner />
      <h1 className="text-3xl font-light tracking-tight">Privacy Policy</h1>
      <p className="mt-2 text-sm text-muted-foreground">Draft · Good Business HQ LLC · DGTL Dental · Last updated December 7, 2026</p>
      <div className="mt-8 space-y-6 text-sm leading-relaxed text-foreground/90">
        <section>
          <h2 className="text-lg font-medium">Who we are</h2>
          <p className="mt-2">DGTL is operated by Good Business HQ LLC ("we"). The product is a website chat assistant for dental offices. Contact hello@dgtldental.com.</p>
        </section>
        <section>
          <h2 className="text-lg font-medium">What we collect</h2>
          <p className="mt-2">From a practice: the account holder's name, email, password (stored by our auth provider), office phone, and the practice details they enter or that we read from the public website they give us. That public website content can include hours, services, address, phone, insurance plans, and directions.</p>
          <p className="mt-2">From a website visitor using a practice's chat: the message they type, a random session id, and, if they ask for a call, their name, a phone or email, and a short reason. We design the chat not to collect protected health information. If a message looks like symptoms, diagnosis, or treatment details, we replace that text with a note that the details were not saved.</p>
          <p className="mt-2">Payments are handled by Stripe. We store Stripe customer and subscription ids and the subscription status. We do not store full card numbers.</p>
        </section>
        <section>
          <h2 className="text-lg font-medium">How we use it</h2>
          <p className="mt-2">We use practice information to answer visitor questions about that office only, to show the practice its transcripts, leads, and monthly message count, and to email the practice when a visitor asks for a call. We use account data to run billing and sign-in. The public education chat on our own site is not stored.</p>
        </section>
        <section>
          <h2 className="text-lg font-medium">Sharing</h2>
          <p className="mt-2">We use Supabase to store data, Stripe to bill, and an email provider to notify the practice of a new lead. We do not sell personal information. A practice can see the leads and transcripts for its own location.</p>
        </section>
        <section>
          <h2 className="text-lg font-medium">How long we keep it</h2>
          <p className="mt-2">We keep account, transcript, and lead records while the subscription is active and for a limited period after, unless a practice asks us to delete them and we are not required to keep them for billing or legal reasons. Health-detail text that we refused is not stored.</p>
        </section>
        <section>
          <h2 className="text-lg font-medium">Your choices</h2>
          <p className="mt-2">Practices can edit their knowledge base, cancel in the Stripe customer portal, and email hello@dgtldental.com to ask about access or deletion. Visitors who do not want to share a name should call the office instead of using the call-back form.</p>
        </section>
      </div>
    </AppShell>
  );
}


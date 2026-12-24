import { AppShell } from "@/components/AppShell";
import { ConversationDemo } from "@/components/landing/ProductExperience";

export default function Screenshot() {
  return (
    <AppShell>
      <h1>DGTL patient front desk.</h1>
      <p className="mt-3 text-muted-foreground">Interact with a sample practice, without sharing personal information.</p>
      <div className="dgtl-home mt-6" style={{ minHeight: 0 }}>
        <ConversationDemo />
      </div>
    </AppShell>
  );
}

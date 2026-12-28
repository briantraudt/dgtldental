import { Link, useNavigate } from "react-router-dom";
import { AppShell } from "@/components/AppShell";
import DemoChat from "@/components/landing/chat/DemoChat";

export default function Ask() {
  const navigate = useNavigate();

  return (
    <AppShell>
      <h1>Try the website assistant.</h1>
      <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
        See how DGTL can help a dental office answer routine questions and offer a callback request.
        This is a fictional example, not dental advice or a live practice service.
      </p>
      <div className="dgtl-qa-transcript mt-6">
        <DemoChat onComplete={() => navigate("/signup")} />
      </div>
      <div className="dgtl-qa-footer mt-8">
        <h2 className="text-lg font-medium">Run a dental office?</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          $99 per location per month after a 14-day trial. No setup fee. Card required.
        </p>
        <Link to="/signup" className="mt-4 inline-flex rounded-xl bg-primary px-4 py-2 text-sm text-primary-foreground">
          Start your trial
        </Link>
      </div>
    </AppShell>
  );
}

import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { AppShell } from "@/components/AppShell";

export default function WidgetTest() {
  const [params] = useSearchParams();
  const clinicId = params.get("clinic") || "";

  useEffect(() => {
    if (!clinicId) return;
    const existing = document.querySelector("script[data-dgtl-test]");
    existing?.remove();
    document.getElementById("dgtl-widget")?.remove();
    const script = document.createElement("script");
    script.src = `/widget.js?clinic=${encodeURIComponent(clinicId)}`;
    script.async = true;
    script.dataset.clinicId = clinicId;
    script.dataset.dgtlTest = "true";
    document.body.appendChild(script);
    return () => {
      script.remove();
      document.getElementById("dgtl-widget")?.remove();
    };
  }, [clinicId]);

  return (
    <AppShell>
      <h1 className="text-3xl font-light tracking-tight">Test your assistant</h1>
      <p className="mt-3 text-muted-foreground leading-relaxed">
        {clinicId ? "This is the same chat that will appear on your practice’s website." : "Open this test from your dashboard to preview your practice chat."}
      </p>
      <p className="mt-6 text-sm">Try asking about office hours, accepted insurance, or how to book. Use only sample contact details if testing a callback request.</p>
    </AppShell>
  );
}

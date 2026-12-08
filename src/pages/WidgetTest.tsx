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
      <h1 className="text-3xl font-light tracking-tight">Test page for your widget</h1>
      <p className="mt-3 text-muted-foreground leading-relaxed">
        This stands in for a practice website. The chat button uses the same one-line snippet you paste on your own site.
        {clinicId ? ` Clinic ${clinicId}.` : " Add ?clinic= to the address."}
      </p>
      <p className="mt-6 text-sm">Try asking for the hours, whether you take Delta Dental, and where the office is. Then leave a name and phone.</p>
    </AppShell>
  );
}

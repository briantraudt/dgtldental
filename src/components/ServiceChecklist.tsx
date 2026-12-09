import { SERVICE_CATALOG, type ServiceState } from "@/lib/service-catalog";

export function ServiceChecklist({
  choices,
  onChange,
}: {
  choices: Record<string, ServiceState | "">;
  onChange: (next: Record<string, ServiceState | "">) => void;
}) {
  return (
    <div id="service-checklist" className="space-y-2">
      <p className="text-sm font-medium">Services</p>
      {SERVICE_CATALOG.map((item) => (
        <label key={item.key} className="grid grid-cols-[1fr_auto] items-center gap-3 text-sm">
          <span>{item.label}</span>
          <select
            aria-label={item.label}
            className="h-9 rounded-md border border-input bg-background px-2"
            value={choices[item.key] || ""}
            onChange={(event) => onChange({ ...choices, [item.key]: event.target.value as ServiceState })}
          >
            <option value="">Not set</option>
            <option value="offered">We offer it</option>
            <option value="referred">We refer it out</option>
            <option value="no">We don't</option>
          </select>
        </label>
      ))}
    </div>
  );
}

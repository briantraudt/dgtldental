import type { HourDay } from "../../server/practice-hours.ts";

const LABELS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function HoursGrid({ week, onChange }: { week: HourDay[]; onChange: (week: HourDay[]) => void }) {
  function update(index: number, patch: Partial<HourDay>) {
    onChange(week.map((row, rowIndex) => (rowIndex === index ? { ...row, ...patch } : row)));
  }

  return (
    <div id="weekly-hours" className="space-y-2">
      <p className="text-sm font-medium">Hours <span className="text-destructive">*</span></p>
      {week.map((row, index) => (
        <div key={row.day} className="grid grid-cols-1 gap-2 sm:grid-cols-[8rem_10rem_1fr] sm:items-center">
          <span className="text-sm">{LABELS[index]}</span>
          <select
            aria-label={`${LABELS[index]} status`}
            className="h-10 rounded-md border border-input bg-background px-2 text-sm"
            value={row.status}
            onChange={(event) => update(index, { status: event.target.value as HourDay["status"] })}
          >
            <option value="unset">Not set</option>
            <option value="open">Open</option>
            <option value="appointment">By appointment</option>
            <option value="closed">Closed</option>
          </select>
          {row.status === "open" ? (
            <div className="flex items-center gap-2">
              <input aria-label={`${LABELS[index]} opens`} type="time" className="h-10 rounded-md border border-input bg-background px-2 text-sm" value={row.open} onChange={(event) => update(index, { open: event.target.value })} />
              <span className="text-sm text-muted-foreground">to</span>
              <input aria-label={`${LABELS[index]} closes`} type="time" className="h-10 rounded-md border border-input bg-background px-2 text-sm" value={row.close} onChange={(event) => update(index, { close: event.target.value })} />
            </div>
          ) : (
            <span className="text-sm text-muted-foreground">{row.status === "unset" ? "Choose a status" : row.status === "closed" ? "Closed" : "By appointment"}</span>
          )}
        </div>
      ))}
    </div>
  );
}

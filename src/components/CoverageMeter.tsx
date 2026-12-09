import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, ChevronRight } from "lucide-react";
import { coverageFieldHref, coverageGroups, coverageScore, type CoverageInput } from "@/lib/coverage";

export function CoverageMeter({ input }: { input: CoverageInput }) {
  const [open, setOpen] = useState(false);
  const { ready, total } = coverageScore(input);
  const missing = total - ready;
  const percent = total ? Math.round((ready / total) * 100) : 0;
  const groups = coverageGroups(input);
  const affordance = missing > 0 ? "See what's missing" : "See what's covered";

  return (
    <div className={`rounded-xl border border-border transition-colors ${open ? "bg-secondary/40" : "hover:border-primary/40 hover:bg-secondary/60"}`}>
      <button
        type="button"
        aria-expanded={open}
        aria-label={`How complete is your chat, ${ready} of ${total}. ${affordance}.`}
        onClick={() => setOpen((value) => !value)}
        className="w-full cursor-pointer rounded-xl px-4 py-3 text-left"
      >
        <span className="flex items-baseline justify-between gap-3">
          <span className="text-sm font-medium">How complete is your chat</span>
          <span className="text-sm text-muted-foreground">{ready} of {total} question types</span>
        </span>
        <span className="mt-2 block h-2 rounded-full bg-secondary">
          <span className="block h-2 rounded-full bg-primary" style={{ width: `${percent}%` }} />
        </span>
        <span className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-primary">
          {affordance}
          <ChevronRight className={`h-4 w-4 transition-transform ${open ? "rotate-90" : ""}`} aria-hidden="true" />
        </span>
      </button>
      {open && (
        <div className="space-y-4 px-4 pb-4">
          {groups.map((group) => (
            <div key={group.label}>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{group.label}</p>
              <ul className="mt-1 space-y-1">
                {group.items.map((item) => (
                  <li key={item.id}>
                    {item.ready || item.step == null || !item.fieldId ? (
                      <span className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Check className="h-4 w-4 text-primary" aria-hidden="true" />
                        {item.label}
                      </span>
                    ) : (
                      <Link
                        to={coverageFieldHref(item.step, item.fieldId)}
                        className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-0.5 text-sm hover:bg-secondary"
                      >
                        <span className="h-4 w-4 shrink-0 rounded-full border border-border" aria-hidden="true" />
                        <span className="flex-1">{item.label}</span>
                        <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

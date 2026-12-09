import { coverageScore, type CoverageInput } from "@/lib/coverage";

export function CoverageMeter({ input }: { input: CoverageInput }) {
  const { ready, total } = coverageScore(input);
  const percent = Math.round((ready / total) * 100);
  return (
    <div className="rounded-xl border border-border px-4 py-3">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-medium">How complete is your chat</p>
        <p className="text-sm text-muted-foreground">{ready} of {total} question types</p>
      </div>
      <div className="mt-2 h-2 rounded-full bg-secondary">
        <div className="h-2 rounded-full bg-primary" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

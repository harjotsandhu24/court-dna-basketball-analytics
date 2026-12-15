import type { ShootingDnaSummary, ShootingProfile, GroupKey } from "@/lib/shootingDna";

/**
 * Shooting DNA's visual identity (owner, Dec 15), shared by the Shot Profiles page and the homepage preview. It only
 * presents what the summary and the shot counts already say: the headline with its key figure set large, where his
 * shots came from as one bar (shot attempts), and the summary's own rows (points from made field goals, accuracy).
 * Nothing is recalculated differently here.
 */

const BAR: { key: GroupKey; label: string; bar: string; text: string }[] = [
  { key: "three", label: "Three-pointers", bar: "bg-court-orange", text: "text-court-orange-bright" },
  { key: "close", label: "Within 10 ft", bar: "bg-[#5b8db8]", text: "text-[#8fb6d9]" },
  { key: "mid", label: "Mid-range", bar: "bg-stone", text: "text-stone-light" },
];

/** The first percentage in a sentence, so it can be set large; the sentence itself is shown unchanged. */
function leadFigure(text: string): string | null {
  const m = text.match(/\d+(?:\.\d+)?%/);
  return m ? m[0] : null;
}

const ROW_TAG: Record<string, string> = {
  scoring: "Points from made field goals",
  accuracy: "Accuracy",
  threes: "Threes",
  selection: "Shot attempts",
};

export default function ShootingDnaVisual({ summary, profile, compact = false }: { summary: ShootingDnaSummary; profile: ShootingProfile | null; compact?: boolean }) {
  const figure = leadFigure(summary.headline);
  // Same rounding as the summary's own shot-mix row (Math.round of attempts / located shots).
  const mix = profile && profile.n > 0 ? BAR.map((b) => ({ ...b, share: profile.groups[b.key].attempts / profile.n })) : null;
  // The bar shows the shot mix, so the summary's "Shot mix" row isn't repeated under it.
  // A share the summary marks as unusually high or low is carried onto the bar's own label instead.
  const unusual = new Map<GroupKey, string>();
  for (const o of summary.observations) {
    if (o.kind !== "selection") continue;
    for (const part of o.text.split(" · ")) {
      const u = part.match(/unusually (high|low)/);
      if (!u) continue;
      const g: GroupKey = /threes/.test(part) ? "three" : /within 10 ft/.test(part) ? "close" : "mid";
      unusual.set(g, `Unusually ${u[1]}`);
    }
  }
  const rows = summary.observations.filter((o) => !(mix && o.kind === "selection")).slice(0, compact ? 1 : 3);
  return (
    <div className="min-w-0" data-shooting-visual>
      {summary.kicker && <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-court-orange-bright" data-shooting-kicker>{summary.kicker}</p>}
      <div className="mt-1 flex items-start gap-3" data-shooting-insight>
        {figure && <span aria-hidden="true" className={`shrink-0 font-display uppercase italic leading-[0.85] text-court-orange-bright tabular ${figure.length > 3 ? (compact ? "text-[2rem]" : "text-[2.35rem]") : compact ? "text-[2.6rem]" : "text-5xl"}`} data-shooting-figure>{figure}</span>}
        <p className={`font-semibold leading-snug text-ink ${compact ? "text-[15px]" : "text-[1.05rem]"}`} data-shooting-headline>{summary.headline}</p>
      </div>

      {mix && (
        <div className="mt-4 border-t border-white/10 pt-3" data-shooting-mix>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-light">Where he shoots <span className="font-normal normal-case tracking-normal text-stone">· share of his shot attempts</span></p>
          <div className="mt-2 flex h-2.5 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={`Shot attempts: ${mix.map((m) => `${Math.round(m.share * 100)}% ${m.label.toLowerCase()}`).join(", ")}`}>
            {mix.map((m) => m.share > 0 && <span key={m.key} className={`${m.bar} h-full first:rounded-l-full last:rounded-r-full`} style={{ width: `${m.share * 100}%` }} />)}
          </div>
          <dl className="mt-2 grid grid-cols-3 gap-2" aria-hidden="true">
            {mix.map((m) => (
              <div key={m.key} className="min-w-0">
                <dt className={`font-display text-xl italic leading-none tabular ${m.text}`}>{Math.round(m.share * 100)}%</dt>
                <dd className="mt-0.5 text-[11.5px] leading-tight text-stone-light">{m.label}{unusual.get(m.key) && <span className="block font-semibold text-court-orange-bright" data-shooting-unusual={m.key}>{unusual.get(m.key)}</span>}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      {rows.length > 0 && (
        <ul className="mt-3 space-y-2 border-t border-white/10 pt-3" data-shooting-observations>
          {rows.map((o) => {
            const f = leadFigure(o.text);
            return (
              <li key={o.tag + o.text} className="flex items-baseline gap-2.5 text-[13px] leading-snug text-ink-light" data-shooting-observation={o.kind}>
                {f && <span aria-hidden="true" className="w-12 shrink-0 font-display text-xl italic leading-none text-court-orange-bright tabular">{f}</span>}
                <span className="min-w-0"><span className="block text-[10.5px] font-semibold uppercase tracking-[0.08em] text-stone">{ROW_TAG[o.kind] ?? o.tag}</span>{o.text}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

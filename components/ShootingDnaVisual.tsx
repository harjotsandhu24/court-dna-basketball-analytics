import type { GroupKey, ShootingDnaSummary, ShootingProfile } from "@/lib/shootingDna";

/**
 * Shooting DNA's visual identity, shared by the Shot Profiles page and the homepage preview (owner, Dec 15). It only
 * presents what the summary and the shot counts already say, laid out by the kind of insight:
 *  - accuracy: his rate and the league's side by side, on bars with the same 0-100% scale;
 *  - a shot-area or corner share: the share large, with what it is a share of under it;
 * then where his shots came from (one bar, share of attempts) and the remaining rows. Numbers use an upright, bold,
 * tabular face (the condensed display face stays for headings), and no figure is repeated in the words beside it.
 */

const BAR: { key: GroupKey; label: string; bar: string; text: string }[] = [
  { key: "three", label: "Three-pointers", bar: "bg-court-orange", text: "text-court-orange-bright" },
  { key: "close", label: "Within 10 ft", bar: "bg-[#5b8db8]", text: "text-[#8fb6d9]" },
  { key: "mid", label: "Mid-range", bar: "bg-stone", text: "text-stone-light" },
];

/** Statistical figures: upright sans, bold, tabular digits. */
const NUM = "font-sans font-bold tabular-nums tracking-tight";

const ROW_TAG: Record<string, string> = {
  scoring: "Points from made field goals",
  accuracy: "Accuracy",
  threes: "Three-point attempts",
};

export default function ShootingDnaVisual({ summary, profile, playerName, compact = false }: { summary: ShootingDnaSummary; profile: ShootingProfile | null; playerName?: string; compact?: boolean }) {
  const lead = summary.lead;
  // Same rounding as the summary (Math.round of attempts / located shots); each share is rounded on its own.
  const mix = profile && profile.n > 0 ? BAR.map((b) => ({ ...b, share: profile.groups[b.key].attempts / profile.n, pct: Math.round((profile.groups[b.key].attempts / profile.n) * 100) })) : null;
  const mixTotal = mix ? mix.reduce((s, m) => s + m.pct, 0) : 100;
  // A share the summary marks as unusually high or low is carried onto the bar's label (the bar replaces the mix row).
  const unusual = new Map<GroupKey, string>();
  for (const o of summary.observations) {
    if (o.kind !== "selection") continue;
    for (const part of o.text.split(" · ")) {
      const u = part.match(/unusually (high|low)/);
      if (u) unusual.set(/threes/.test(part) ? "three" : /within 10 ft/.test(part) ? "close" : "mid", `Unusually ${u[1]}`);
    }
  }
  const rows = summary.observations.filter((o) => o.kind !== "selection" && o.figure).slice(0, compact ? 1 : 2);
  const who = playerName ? playerName.split(" ").slice(-1)[0] : "Him";
  const gap = lead?.type === "accuracy" ? Math.round(lead.player * 1000) / 10 - Math.round(lead.league * 1000) / 10 : 0;

  return (
    <div className="min-w-0" data-shooting-visual data-shooting-lead={lead?.type ?? "none"}>
      {summary.kicker && <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-court-orange-bright" data-shooting-kicker>{summary.kicker}</p>}

      {/* The headline sentence stays for screen readers; the layout below shows the same facts. */}
      <p className="sr-only" data-shooting-headline>{summary.headline}</p>

      {lead?.type === "accuracy" ? (
        <div className="mt-2" data-shooting-insight="accuracy" aria-hidden="true">
          <p className="text-sm font-semibold text-ink">Shooting accuracy {lead.zoneLabel}</p>
          <div className="mt-2 grid grid-cols-2 gap-x-5">
            {[
              { label: who, v: lead.player, fill: "bg-court-orange", tone: "text-court-orange-bright" },
              { label: "League average", v: lead.league, fill: "bg-[#8fa3bf]", tone: "text-ink-light" },
            ].map((x) => (
              <div key={x.label} className="min-w-0">
                <p className={`${NUM} ${compact ? "text-2xl" : "text-[1.75rem]"} leading-none ${x.tone}`}>{(x.v * 100).toFixed(1)}%</p>
                <p className="mt-1 truncate text-xs text-stone-light">{x.label}</p>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/10"><div className={`h-full rounded-full ${x.fill}`} style={{ width: `${x.v * 100}%` }} /></div>
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs font-semibold text-court-orange-bright" data-shooting-gap>About {Math.round(gap)} more makes per 100 attempts than the league <span className="font-normal text-stone-light">({gap.toFixed(1)} percentage points)</span></p>
        </div>
      ) : lead?.type === "share" ? (
        <div className="mt-2" data-shooting-insight="share" aria-hidden="true">
          <p className={`${NUM} ${compact ? "text-[2.5rem]" : "text-5xl"} leading-none text-court-orange-bright`} data-shooting-figure>{lead.figure}</p>
          <p className={`mt-1.5 font-semibold leading-snug text-ink ${compact ? "text-sm" : "text-[15px]"}`}>{lead.caption.charAt(0).toUpperCase() + lead.caption.slice(1)}.</p>
        </div>
      ) : (
        <p className="mt-1 text-[15px] font-semibold leading-snug text-ink" aria-hidden="true">{summary.headline}</p>
      )}

      {mix && (
        <div className="mt-4 border-t border-white/10 pt-3" data-shooting-mix>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-light">Where he shoots <span className="font-normal normal-case tracking-normal text-stone">· share of shot attempts</span></p>
          <div className="mt-2 flex h-2.5 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={`Shot attempts: ${mix.map((m) => `${m.pct}% ${m.label.toLowerCase()}`).join(", ")}`}>
            {mix.map((m) => m.share > 0 && <span key={m.key} className={`${m.bar} h-full first:rounded-l-full last:rounded-r-full`} style={{ width: `${m.share * 100}%` }} />)}
          </div>
          <dl className="mt-2 grid grid-cols-3 gap-2" aria-hidden="true">
            {mix.map((m) => (
              <div key={m.key} className="min-w-0">
                <dt className={`${NUM} text-lg leading-none ${m.text}`}>{m.pct}%</dt>
                <dd className="mt-0.5 text-[11.5px] leading-tight text-stone-light">{m.label}{unusual.get(m.key) && <span className="block font-semibold text-court-orange-bright" data-shooting-unusual={m.key}>{unusual.get(m.key)}</span>}</dd>
              </div>
            ))}
          </dl>
          {mixTotal !== 100 && <p className="mt-1.5 text-[11px] text-stone" data-shooting-rounding>Each share is rounded on its own, so they add up to {mixTotal}%.</p>}
        </div>
      )}

      {rows.length > 0 && (
        <ul className="mt-3 space-y-2.5 border-t border-white/10 pt-3" data-shooting-observations>
          {rows.map((o) => (
            <li key={o.tag + o.text} className="grid grid-cols-[4rem_minmax(0,1fr)] items-baseline gap-x-2" data-shooting-observation={o.kind}>
              <span className={`${NUM} text-lg leading-none text-court-orange-bright`} aria-hidden="true">{o.figure}</span>
              <span className="min-w-0 text-[13px] leading-snug text-ink-light"><span className="block text-[10.5px] font-semibold uppercase tracking-[0.08em] text-stone">{ROW_TAG[o.kind] ?? o.tag}</span><span className="sr-only">{o.figure} </span>{o.caption}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

import PlayerPhoto from "@/components/PlayerPhoto";
import { bandStyle } from "@/components/live/PlayedLike";
import type { IdentityLead } from "@/lib/shotPatterns";
import { sharePct, type GroupKey, type ShootingDnaSummary, type ShootingProfile } from "@/lib/shootingDna";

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


export default function ShootingDnaVisual({ summary, profile, playerName, compact = false, playerId, team, seasonLead }: { summary: ShootingDnaSummary; profile: ShootingProfile | null; playerName?: string; compact?: boolean; playerId?: string; team?: string | null; seasonLead?: IdentityLead | null }) {
  const lead = summary.lead;
  // A season extreme leads instead (owner, Dec 29); the summary's own lead stays on the page as supporting evidence.
  const over = !compact && seasonLead ? seasonLead : null;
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
  if (over && lead?.type === "share" && lead.group && lead.context) unusual.set(lead.group, /higher share/.test(lead.context) ? "Unusually high" : "Unusually low");
  const displaced = over && lead?.type === "share" && !lead.group ? [{ kind: "selection" as const, tag: "lead", text: lead.caption, figure: lead.figure, caption: lead.caption }] : [];
  const rows = [...displaced, ...summary.observations.filter((o) => o.kind !== "selection" && o.figure)].slice(0, compact ? 1 : displaced.length ? 3 : 2);
  const who = playerName ? playerName.split(" ").slice(-1)[0] : "Him";
  const gap = lead?.type === "accuracy" ? Math.round(lead.player * 1000) / 10 - Math.round(lead.league * 1000) / 10 : 0;

  return (
    <div className="min-w-0" data-shooting-visual data-shooting-lead={lead?.type ?? "none"}>
      <div className={compact ? "" : "grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-stretch lg:gap-8"}>
      <div className="min-w-0">
      {compact ? (
        <>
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
        </>
      ) : (
        <LeadCard summary={summary} who={who} gap={gap} playerId={playerId} playerName={playerName} team={team} over={over} />
      )}
      </div>
      <div className="min-w-0">
      {mix && (
        <div className={compact ? "mt-4 border-t border-white/10 pt-3" : "pt-1"} data-shooting-mix>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-light">Where he shoots <span className="font-normal normal-case tracking-normal text-stone">· share of shot attempts</span></p>
          <div className="mt-2 flex h-2.5 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={`Shot attempts: ${mix.map((m) => `${sharePct(m.share)} ${m.label.toLowerCase()}`).join(", ")}`}>
            {mix.map((m) => m.share > 0 && <span key={m.key} className={`${m.bar} h-full first:rounded-l-full last:rounded-r-full`} style={{ width: `${m.share * 100}%` }} />)}
          </div>
          <dl className="mt-2 grid grid-cols-3 gap-2" aria-hidden="true">
            {mix.map((m) => (
              <div key={m.key} className="min-w-0">
                <dt className={`${NUM} text-lg leading-none ${m.text}`}>{sharePct(m.share)}</dt>
                <dd className="mt-0.5 text-[11.5px] leading-tight text-stone-light">{m.label}{unusual.get(m.key) && <span className="block font-semibold text-court-orange-bright" data-shooting-unusual={m.key}>{unusual.get(m.key)}</span>}</dd>
              </div>
            ))}
          </dl>
          {mixTotal !== 100 && <p className="mt-1.5 text-[11px] text-stone" data-shooting-rounding>Each share is rounded on its own, so they add up to {mixTotal}%.</p>}
        </div>
      )}

      {rows.length > 0 && (
        <ul className={`mt-3 space-y-3 border-t border-white/10 pt-3 ${compact ? "" : "lg:space-y-0 lg:divide-y lg:divide-white/10 lg:pt-0"}`} data-shooting-observations>
          {rows.map((o) => (
            <li key={o.tag + o.text} className={`grid grid-cols-[4.5rem_minmax(0,1fr)] items-baseline gap-x-3 ${compact ? "" : "sm:grid-cols-[6rem_minmax(0,1fr)] lg:py-3"}`} data-shooting-observation={o.kind}>
              <span className={`${NUM} ${compact ? "text-lg" : "text-2xl sm:text-3xl"} leading-none text-court-orange-bright`} aria-hidden="true">{o.figure}</span>
              <span className="min-w-0 text-[13.5px] leading-snug">
                <span className="sr-only">{o.figure} </span>
                <span className="block font-semibold text-ink">{o.caption ? o.caption.charAt(0).toUpperCase() + o.caption.slice(1) : o.text}</span>
                {o.kind === "scoring" && <span className="mt-0.5 block text-[12px] text-stone-light" data-shooting-ft>Made twos and threes only; free throws aren&rsquo;t counted</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      </div>
      </div>
      {over && lead?.type === "accuracy" && (
        <div className="mt-5 rounded-2xl bg-arena-bg/45 p-4 ring-1 ring-white/10 sm:p-5" data-shooting-support="accuracy">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-court-orange-bright">Shooting accuracy · {lead.zoneLabel.replace(/^(from|at) /, "")}</p>
          <AccuracyBars lead={lead} who={who} gap={gap} />
        </div>
      )}
    </div>
  );
}

function AccuracyBars({ lead, who, gap }: { lead: Extract<ShootingDnaSummary["lead"], { type: "accuracy" }>; who: string; gap: number }) {
  return (
    <>
      <div className="mt-3 grid grid-cols-2 gap-x-5 sm:gap-x-8">
        {[
          { label: who, v: lead.player, fill: "bg-court-orange", tone: "text-court-orange-bright" },
          { label: "League average", v: lead.league, fill: "bg-[#8fa3bf]", tone: "text-[#9fb3d9]" },
        ].map((x) => (
          <div key={x.label} className="min-w-0">
            <p className={`${NUM} text-4xl leading-none sm:text-5xl ${x.tone}`}>{(x.v * 100).toFixed(1)}%</p>
            <p className="mt-1 truncate text-xs text-stone-light">{x.label}</p>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/10"><div className={`h-full rounded-full ${x.fill}`} style={{ width: `${x.v * 100}%` }} /></div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[13px] text-ink-light" data-shooting-gap>About {Math.round(gap)} more makes per 100 attempts than the league <span className="text-stone-light">({gap.toFixed(1)} percentage points)</span>.</p>
    </>
  );
}

const LEAD_TONE: Record<GroupKey, string> = { three: "text-court-orange-bright", close: "text-[#9cc3e6]", mid: "text-stone-light" };

/**
 * The discovery (owner, Dec 28): the season's most interesting supported fact as a card, in plain words first ("He does
 * his damage inside"), the number large and upright, what it is a share of, and who he is compared with. The title only
 * appears when the share is unusual for the season; otherwise the kicker says nothing stood out and nothing is invented.
 */
function LeadCard({ summary, who, gap, playerId, playerName, team, over }: { summary: ShootingDnaSummary; who: string; gap: number; playerId?: string; playerName?: string; team?: string | null; over: IdentityLead | null }) {
  const lead = summary.lead;
  const portrait = !!playerId && (!!over || lead?.type === "share");
  if (over) {
    return (
      <div className="relative flex h-full min-h-[11rem] flex-col overflow-hidden rounded-2xl bg-arena-bg/50 p-4 ring-1 ring-white/10 sm:p-5" style={team ? bandStyle(team, 22) : undefined} data-shooting-hero data-shooting-season-lead={over.key}>
        {portrait && <HeroPortrait playerId={playerId!} name={playerName ?? who} team={team} />}
        <div className={`relative ${portrait ? "pr-[6.5rem] min-[400px]:pr-[7.5rem] sm:pr-40" : ""}`}>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-court-orange-bright" data-shooting-kicker>{over.kicker}</p>
          <p className="sr-only" data-shooting-headline>{`${over.title}: ${over.figure} ${over.caption}. ${over.context}`}</p>
          <p className="mt-1 font-display text-2xl uppercase italic leading-[1.05] tracking-wide text-ink sm:text-[2rem]" data-shooting-title aria-hidden="true">{over.title}</p>
          <div className="mt-2" aria-hidden="true">
            <p className={`${NUM} text-6xl leading-none text-court-orange-bright sm:text-7xl`} data-shooting-figure>{over.figure}</p>
            <p className="mt-2 text-[15px] font-semibold leading-snug text-ink sm:text-lg">{over.caption.charAt(0).toUpperCase() + over.caption.slice(1)}</p>
            <p className="mt-1.5 text-[12.5px] leading-snug text-ink-light" data-shooting-context>{keepSeason(over.context)}</p>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="relative flex h-full min-h-[11rem] flex-col overflow-hidden rounded-2xl bg-arena-bg/50 p-4 ring-1 ring-white/10 sm:p-5" style={team && lead?.type === "share" ? bandStyle(team, 22) : undefined} data-shooting-hero>
      {portrait && <HeroPortrait playerId={playerId!} name={playerName ?? who} team={team} />}
      <div className={`relative ${portrait ? "pr-[6.5rem] min-[400px]:pr-[7.5rem] sm:pr-40" : ""}`}>
        {summary.kicker && <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-court-orange-bright" data-shooting-kicker>{summary.kicker}</p>}
        <p className="sr-only" data-shooting-headline>{summary.headline}</p>
        {lead?.type === "share" && lead.title && <p className="mt-1 font-display text-2xl uppercase italic leading-[1.05] tracking-wide text-ink sm:text-[2rem]" data-shooting-title>{lead.title}</p>}
        {lead?.type === "accuracy" ? (
          <div className="mt-2" data-shooting-insight="accuracy" aria-hidden="true">
            <p className="text-[15px] font-semibold text-ink">Shooting accuracy {lead.zoneLabel}</p>
            <div className="mt-3 grid grid-cols-2 gap-x-5">
              {[
                { label: who, v: lead.player, fill: "bg-court-orange", tone: "text-court-orange-bright" },
                { label: "League average", v: lead.league, fill: "bg-[#8fa3bf]", tone: "text-ink-light" },
              ].map((x) => (
                <div key={x.label} className="min-w-0">
                  <p className={`${NUM} text-4xl leading-none sm:text-5xl ${x.tone}`}>{(x.v * 100).toFixed(1)}%</p>
                  <p className="mt-1 truncate text-xs text-stone-light">{x.label}</p>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/10"><div className={`h-full rounded-full ${x.fill}`} style={{ width: `${x.v * 100}%` }} /></div>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[13px] font-semibold text-court-orange-bright" data-shooting-gap>About {Math.round(gap)} more makes per 100 attempts than the league <span className="font-normal text-stone-light">({gap.toFixed(1)} percentage points)</span></p>
          </div>
        ) : lead?.type === "share" ? (
          <div className="mt-2" data-shooting-insight="share" aria-hidden="true">
            <p className={`${NUM} text-6xl leading-none sm:text-7xl ${lead.group ? LEAD_TONE[lead.group] : "text-court-orange-bright"}`} data-shooting-figure>{lead.figure}</p>
            <p className="mt-2 text-[15px] font-semibold leading-snug text-ink sm:text-lg">{lead.caption.charAt(0).toUpperCase() + lead.caption.slice(1)}.</p>
            {lead.context && <p className="mt-1.5 text-[12.5px] leading-snug text-ink-light" data-shooting-context>{keepSeason(lead.context)}</p>}
          </div>
        ) : (
          <p className="mt-1 text-[15px] font-semibold leading-snug text-ink" aria-hidden="true">{summary.headline}</p>
        )}
      </div>
    </div>
  );
}

function HeroPortrait({ playerId, name, team }: { playerId: string; name: string; team?: string | null }) {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 w-[7.5rem] min-[400px]:w-[8.5rem] sm:w-44 [mask-image:linear-gradient(to_left,#000_65%,transparent)]" data-shooting-portrait>
      <PlayerPhoto playerId={playerId} name={name} team={team ?? null} size={260} shape="wide" decorative fluid bare preferCutout />
    </span>
  );
}

/** Seasons ("1999-00") never break at the hyphen. */
const keepSeason = (t: string) => t.replace(/(\d{4})-(\d{2})/g, "$1\u2011$2");

import Link from "next/link";
import { SEASON_COUNT, SEASON_RANGE } from "@/lib/config";

/**
 * DNA Daily's bridge from tonight to 30 seasons (owner, Dec 14): one compact band with the five historical tools and,
 * when tonight's featured players have a linked COURT DNA profile, a direct way into their careers. Replaces the large
 * feature previews on DNA Daily only; the historical home page (current-season data off) keeps HistoricalShowcases.
 */
const TOOLS: Array<{ href: string; title: string; text: string; icon: React.ReactNode }> = [
  { href: "/compare", title: "Compare players", text: "Any two seasons, side by side", icon: <path d="M4 7h7M4 12h7M4 17h7M15 7h5M15 12h5M15 17h5" /> },
  { href: "/shots", title: "Shot Profiles", text: "Where a player shoots and scores", icon: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M8 4v6a4 4 0 0 0 8 0V4M3 20h18" /></> },
  { href: "/galaxy", title: "Player Map", text: "Every season placed by style", icon: <><circle cx="7" cy="8" r="1.6" /><circle cx="16" cy="6" r="1.6" /><circle cx="12" cy="14" r="1.6" /><circle cx="18" cy="17" r="1.6" /><circle cx="6" cy="18" r="1.6" /></> },
  { href: "/career", title: "Career Explorer", text: "How a career changed, season by season", icon: <path d="M3 18l5-6 4 3 6-8 3 3" /> },
  { href: "/build-a-five", title: "Build a Five", text: "Assemble a lineup from any era", icon: <><circle cx="12" cy="7" r="3" /><path d="M5 20a7 7 0 0 1 14 0" /></> },
];

export default function ExploreBand({ players = [] }: { players?: Array<{ id: string; name: string }> }) {
  return (
    <section aria-labelledby="explore-h" className="relative mt-10 overflow-hidden rounded-3xl border border-white/5 bg-arena-panel/50 p-4 sm:p-6" data-explore-band>
      <span aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(60rem 18rem at 0% 0%, color-mix(in srgb, var(--court-orange) 14%, transparent), transparent 70%)" }} />
      <div className="relative flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-court-orange-bright">Go deeper</p>
          <h2 id="explore-h" className="masthead mt-1 font-display text-3xl leading-none text-ink sm:text-4xl">{SEASON_COUNT} seasons of player DNA<span aria-hidden="true" className="ml-2 text-court-orange">/</span></h2>
          <p className="mt-1.5 max-w-xl text-sm text-stone-light">Every completed NBA season, {SEASON_RANGE}. See how tonight&rsquo;s players compare with anyone since then.</p>
        </div>
        {players.length > 0 && (
          <div className="min-w-0" data-explore-players>
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-stone">From tonight</p>
            <p className="mt-1 flex flex-wrap gap-2">
              {players.map((p) => (
                <Link key={p.id} href={`/career/${p.id}`} className="inline-flex min-h-11 items-center rounded-full border border-court-orange/40 bg-court-orange/10 px-3.5 text-sm font-semibold text-ink hover:bg-court-orange/20">
                  {p.name}&rsquo;s career<span aria-hidden="true" className="ml-1.5 text-court-orange-bright">→</span>
                </Link>
              ))}
            </p>
          </div>
        )}
      </div>
      <ul className="relative mt-4 grid grid-cols-2 gap-2 sm:mt-5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
        {TOOLS.map((t, i) => (
          <li key={t.href} className={i === 0 ? "col-span-2 sm:col-span-1" : undefined}>
            <Link href={t.href} className="ix-card group flex h-full items-center gap-3 rounded-2xl border border-white/5 bg-arena-bg/60 p-2.5 transition-colors hover:border-court-orange/40 sm:flex-col sm:items-stretch sm:gap-2 sm:p-4" data-explore-tool>
              <span className="flex shrink-0 items-center justify-between">
                <span className="grid h-9 w-9 sm:h-10 sm:w-10 place-items-center rounded-xl bg-gradient-to-br from-court-orange/30 to-court-orange/5 text-court-orange-bright">
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{t.icon}</svg>
                </span>
                <span aria-hidden="true" className="hidden sm:inline"><span className="ix-arrow text-stone transition-colors group-hover:text-court-orange-bright">→</span></span>
              </span>
              <span className="min-w-0">
                <span className="ix-title block text-[15px] font-semibold leading-tight text-ink">{t.title}</span>
                <span className="mt-0.5 hidden text-[13px] leading-snug text-stone-light sm:block">{t.text}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

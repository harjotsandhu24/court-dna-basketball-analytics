import Link from "next/link";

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
    <section aria-labelledby="explore-h" className="mt-12 rounded-3xl border border-white/5 bg-arena-panel/40 p-4 sm:p-6" data-explore-band>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <h2 id="explore-h" className="masthead font-display text-3xl leading-none text-ink sm:text-4xl">30 seasons of player DNA<span aria-hidden="true" className="ml-2 text-court-orange">/</span></h2>
          <p className="mt-1.5 text-sm text-stone-light">Every NBA season from 1996-97 to 2025-26: compare players, study shot profiles and follow careers.</p>
        </div>
        {players.length > 0 && (
          <p className="flex flex-wrap items-center gap-x-1 gap-y-1 text-sm text-stone" data-explore-players>
            <span className="mr-1">Tonight&rsquo;s featured players through history:</span>
            {players.map((p) => (
              <Link key={p.id} href={`/career/${p.id}`} className="inline-flex min-h-11 items-center rounded-full bg-white/5 px-3 font-semibold text-ink hover:bg-white/10">
                {p.name}<span aria-hidden="true" className="ml-1.5 text-court-orange-bright">→</span>
              </Link>
            ))}
          </p>
        )}
      </div>
      <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5 lg:gap-3">
        {TOOLS.map((t) => (
          <li key={t.href}>
            <Link href={t.href} className="ix-card group flex h-full items-center gap-3 rounded-2xl bg-arena-panel/80 p-3 sm:p-4" data-explore-tool>
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-7 w-7 shrink-0 text-court-orange-bright" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{t.icon}</svg>
              <span className="min-w-0">
                <span className="ix-title block text-[15px] font-semibold leading-tight text-ink">{t.title}</span>
                <span className="mt-0.5 block text-[13px] leading-snug text-stone-light">{t.text}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

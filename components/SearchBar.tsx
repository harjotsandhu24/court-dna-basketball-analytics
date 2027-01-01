"use client";

import { usePathname, useRouter } from "next/navigation";
import Link from "@/components/AppLink";
import { useEffect, useState } from "react";
import { SEASON_MAX, SEASON_MIN, seasonLabel } from "@/lib/config";
import { loadPlayersIndex } from "@/lib/dataLoader";
import { VIEW_LABEL, VIEW_ORDER, viewForPath, viewTarget, type PlayerView } from "@/lib/playerViews";
import { pageContext } from "@/lib/searchContext";
import PlayerAutocomplete, { type PlayerAutocompleteSelection } from "./PlayerAutocomplete";

const LIVE = process.env.NEXT_PUBLIC_LIVE_ENABLED === "1";

/**
 * The site's player search (header panel and homepage). A pick opens that player in the section you're in -- Career
 * Explorer stays Career Explorer, Shot Chart stays Shot Chart, Compare keeps the other player -- and "Open in" lets you
 * choose another view before picking (Phase 2 navigation review). Pages that aren't one player view default to Player
 * DNA. If the chosen view doesn't exist for that player, it says why and offers the views he does have instead of
 * sending him somewhere else. All search, keyboard and reliability behaviour lives in PlayerAutocomplete.
 */
export default function SearchBar({ size = "md", autoFocus = false, listMode = "dropdown", onNavigate }: {
  size?: "md" | "lg";
  autoFocus?: boolean;
  listMode?: "dropdown" | "inline";
  /** Called when a pick navigates (the header closes its panel: a pick on Compare may change only the query). */
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const pathname = usePathname() ?? "/";
  const here = viewForPath(pathname) ?? "dna";
  const [view, setView] = useState<PlayerView>(here);
  // a new page (search reopened elsewhere) starts from that page's section again
  // eslint-disable-next-line react-hooks/set-state-in-effect -- reset tied to the route changing
  useEffect(() => setView(here), [here]);
  const [blocked, setBlocked] = useState<{ name: string; reason: string; others: { label: string; href: string }[] } | null>(null);
  const views = VIEW_ORDER.filter((v) => v !== "games" || LIVE);

  async function handleSelect(sel: PlayerAutocompleteSelection) {
    const idx = await loadPlayersIndex().catch(() => null);
    const entry = idx?.[sel.id] ?? null;
    const ctx = { live: LIVE, pathname, search: typeof window !== "undefined" ? window.location.search : "", ...pageContext() };
    const t = viewTarget(view, sel.id, sel.name, entry, sel.season, ctx);
    if (t.ok) {
      setBlocked(null);
      router.push(t.href);
      onNavigate?.();
      return;
    }
    const others = VIEW_ORDER.filter((v) => v !== view)
      .map((v) => ({ v, t: viewTarget(v, sel.id, sel.name, entry, sel.season, ctx) }))
      .filter((x): x is { v: PlayerView; t: { ok: true; href: string } } => x.t.ok)
      .map(({ v, t: tt }) => ({ label: VIEW_LABEL[v], href: tt.href }));
    // On this season's Compare, a player without games this season can still be compared across history: offered,
    // never switched to silently.
    if (view === "compare" && pathname === "/compare/current") {
      const hist = viewTarget("compare", sel.id, sel.name, entry, sel.season, { ...ctx, pathname: "/", currentCompare: null, current: null });
      if (hist.ok) others.unshift({ label: "Historical Compare", href: hist.href });
    }
    setBlocked({ name: sel.name, reason: t.reason, others });
  }

  return (
    <div className="flex min-h-0 flex-col" data-player-search>
      <fieldset className="mb-2 min-w-0 shrink-0" data-search-views>
        <legend className="mb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-stone">Open in</legend>
        <div className="flex flex-wrap gap-1.5">
          {views.map((v) => (
            <label key={v} className="relative shrink-0">
              <input type="radio" name="search-view" value={v} checked={view === v} onChange={() => { setView(v); setBlocked(null); }} className="peer absolute inset-0 cursor-pointer opacity-0" data-search-view={v} />
              <span className="inline-flex min-h-9 items-center whitespace-nowrap rounded-full border border-white/10 bg-arena-panel/80 px-3 text-[13px] font-medium text-ink-light peer-checked:border-court-orange/60 peer-checked:bg-court-orange/15 peer-checked:text-court-orange-bright peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--focus-ring)]">
                {VIEW_LABEL[v]}{v === here && pathname !== "/" ? <span className="sr-only"> (this section)</span> : null}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <PlayerAutocomplete
        onSelect={handleSelect}
        seasonPool="all"
        label="Search players"
        placeholder={`Search any player, ${seasonLabel(SEASON_MIN)} to ${seasonLabel(SEASON_MAX)}…`}
        size={size === "lg" ? "lg" : "sm"}
        autoFocus={autoFocus}
        listMode={listMode}
      />
      <div role="status" aria-live="polite" className="shrink-0">
        {blocked && (
          <div className="mt-2 rounded-xl border border-white/10 bg-arena-panel/80 px-3 py-2 text-sm text-ink-light" data-search-unavailable>
            <p>{blocked.reason}</p>
            {blocked.others.length > 0 && (
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="text-stone">Open {blocked.name} in:</span>
                {blocked.others.map((o) => <Link key={o.label} href={o.href} className="link-accent inline-flex min-h-11 items-center sm:min-h-0">{o.label}</Link>)}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

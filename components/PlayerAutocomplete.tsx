"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "@/components/AppLink";
import { loadPlayersIndex, searchPlayers, nearestQualifiedSeason, nearestSeasonIn, type PlayerSearchResult } from "@/lib/dataLoader";
import { SMALL_SAMPLE_LABEL, SMALL_SAMPLE_NOTE, isSmallSampleSeason } from "@/lib/lineup";
import { seasonLabel } from "@/lib/config";
import { defaultHighlight, teamLabel } from "@/lib/format";
import type { PlayersIndex } from "@/lib/types";

export interface PlayerAutocompleteSelection {
  id: string;
  name: string;
  /** The season this selection actually resolves to -- equal to
   * `preferredSeason` when the player qualified there, otherwise the
   * nearest season they did qualify in (see `nearestQualifiedSeason`). */
  season: number;
  /** True when `season` differs from the season the user was viewing when
   * they searched, i.e. a season switch is about to happen. */
  seasonChanged: boolean;
  latestTeam: string;
}

interface PlayerAutocompleteProps {
  onSelect: (selection: PlayerAutocompleteSelection) => void;
  /** The season currently being viewed, if any -- used to decide whether
   * a found player needs a different (nearest qualified) season. Omit for
   * contexts with no "current season" concept. */
  preferredSeason?: number;
  placeholder?: string;
  size?: "sm" | "lg";
  autoFocus?: boolean;
  className?: string;
  /** Clears the input back to empty immediately after a selection is
   * made. Most call sites want this (search-to-navigate); Build a Lineup
   * wants it too since each slot gets its own fresh search. */
  clearOnSelect?: boolean;
  /**
   * Which seasons a pick may resolve to. Every call site states this explicitly (there is no default), so changing
   * one search can never change the others:
   *   "all"       every display-eligible season, small samples included (Discover, Compare, Build a Lineup, opponents).
   *   "qualified" only seasons in the stricter comparison pool (the Player Map).
   * The default season for a pick is the player's latest one in the pool unless `preferredSeason` is given.
   */
  seasonPool: "qualified" | "all";
  /** Ignore picks and lock the input (e.g. while a lineup add is loading). */
  disabled?: boolean;
  /** Called when a picked player has no season to resolve to, in addition to the message this search always shows. */
  onUnavailable?: (name: string) => void;
  /** Accessible name for the search box (the placeholder alone isn't a label). */
  label?: string;
  /** "inline": the results list sits in the flow under the input and is the only part that scrolls (the header
   * search panel, which sizes it to the visible viewport). Default "dropdown" floats it over the page. */
  listMode?: "dropdown" | "inline";
}

/** How many matches are listed; past that the list says how many more there are and asks for more of the name. */
const LIST_LIMIT = 50;

type Status = "idle" | "loading" | "ready" | "error";

export default function PlayerAutocomplete({
  onSelect,
  preferredSeason,
  placeholder = "Search any player…",
  size = "sm",
  autoFocus = false,
  className = "",
  clearOnSelect = true,
  seasonPool,
  disabled = false,
  onUnavailable,
  label = "Search players",
  listMode = "dropdown",
}: PlayerAutocompleteProps) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [results, setResults] = useState<PlayerSearchResult[]>([]);
  const [totalMatches, setTotalMatches] = useState(0);
  const [index, setIndex] = useState<PlayersIndex | null>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [announcement, setAnnouncement] = useState("");
  // Why a pick did nothing (a player with no season in this search's pool): shown, never silent.
  const [unavailable, setUnavailable] = useState<{ id: string; name: string; latest: number | null } | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  // Guards against an older debounce/fetch resolving after a newer one
  // (stale-response protection for rapid typing).
  const requestIdRef = useRef(0);

  const baseId = useId().replace(/:/g, "");
  const listboxId = `${baseId}-listbox`;
  const optionId = (i: number) => `${baseId}-option-${i}`;

  // Load the index once, lazily, on first real keystroke -- not on mount,
  // so an autocomplete that's never used costs nothing.
  const indexPromiseRef = useRef<ReturnType<typeof loadPlayersIndex> | null>(null);

  useEffect(() => {
    const q = query.trim();
    if (q.length === 0) {
      // Legitimate synchronous reset: the query was cleared, so any
      // in-flight/previous results are immediately stale -- not a
      // response to async data, just mirroring the cleared input.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setResults([]);
      setStatus("idle");
      setOpen(false);
      return;
    }

    const myRequestId = ++requestIdRef.current;
    setStatus("loading");

    const timer = setTimeout(() => {
      if (!indexPromiseRef.current) indexPromiseRef.current = loadPlayersIndex();
      indexPromiseRef.current
        .then((idx) => {
          if (myRequestId !== requestIdRef.current) return; // superseded by a newer keystroke
          setIndex(idx);
          const all = searchPlayers(idx, q, Infinity);
          const matches = all.slice(0, LIST_LIMIT);
          setResults(matches);
          setTotalMatches(all.length);
          setStatus("ready");
          setOpen(true);
          setActiveIndex(defaultHighlight(matches));
          setAnnouncement(
            matches.length === 0
              ? `No players found for "${q}"`
              : matches.length === 1 || defaultHighlight(matches) === 0
                ? `${all.length} player${all.length === 1 ? "" : "s"} found. Press Enter to choose ${matches[0].name}.`
                : `${all.length} players found. Use the arrow keys to choose one.`,
          );
        })
        .catch(() => {
          if (myRequestId !== requestIdRef.current) return;
          indexPromiseRef.current = null; // allow retry to actually re-fetch
          setStatus("error");
          setOpen(true);
          setAnnouncement("Search failed. Press retry.");
        });
    }, 150); // debounce

    return () => clearTimeout(timer);
  }, [query]);

  // Outside click/tap dismissal.
  useEffect(() => {
    function handlePointerDown(e: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, []);

  // Default pool: the player's nearest qualified season (unchanged).
  // "all" pool: nearest display-eligible season, latest when none is given.
  function resolveSeason(entry: PlayersIndex[string] | undefined): number | null {
    if (!entry) return null;
    if (seasonPool === "all") {
      const latest = entry.seasons[entry.seasons.length - 1];
      return nearestSeasonIn(entry.seasons, preferredSeason ?? latest);
    }
    return nearestQualifiedSeason(entry, preferredSeason ?? entry.qualified_seasons[entry.qualified_seasons.length - 1]);
  }

  function commitSelection(r: PlayerSearchResult) {
    if (disabled) return;
    const entry = index?.[r.id];
    const resolvedSeason = resolveSeason(entry);
    if (resolvedSeason == null) {
      const latest = entry && entry.seasons.length ? entry.seasons[entry.seasons.length - 1] : null;
      setUnavailable({ id: r.id, name: r.name, latest });
      setAnnouncement(
        seasonPool === "qualified"
          ? `${r.name} has no qualified season, so they can't be used here.`
          : `${r.name} has no season data.`,
      );
      onUnavailable?.(r.name);
    } else {
      setUnavailable(null);
    }
    if (resolvedSeason != null) {
      onSelect({
        id: r.id,
        name: r.name,
        season: resolvedSeason,
        seasonChanged: preferredSeason != null && resolvedSeason !== preferredSeason,
        latestTeam: r.latest_team,
      });
    }
    setOpen(false);
    setActiveIndex(-1);
    if (clearOnSelect) {
      setQuery("");
      setResults([]);
    } else {
      setQuery(r.name);
    }
    // Dismiss the mobile keyboard -- selection is complete, nothing more
    // to type.
    inputRef.current?.blur();
  }

  function retry() {
    indexPromiseRef.current = null;
    // re-trigger the effect by touching query through a no-op state set
    setQuery((q) => q);
    setStatus("loading");
    const q = query.trim();
    if (!q) return;
    loadPlayersIndex()
      .then((idx) => {
        setIndex(idx);
        const all = searchPlayers(idx, q, Infinity);
        const matches = all.slice(0, LIST_LIMIT);
        setResults(matches);
        setTotalMatches(all.length);
        setStatus("ready");
        setActiveIndex(defaultHighlight(matches));
      })
      .catch(() => {
        indexPromiseRef.current = null;
        setStatus("error");
      });
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open && results.length > 0) {
        setOpen(true);
        setActiveIndex(0);
        return;
      }
      setActiveIndex((i) => (results.length === 0 ? -1 : Math.min(i + 1, results.length - 1)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => (results.length === 0 ? -1 : Math.max(i - 1, 0)));
    } else if (e.key === "Enter") {
      // Enter commits only a row the user highlighted, or an unambiguous match (one result, or one exact
      // name). With several matches and nothing highlighted it asks the user to choose instead of guessing.
      if (open && activeIndex >= 0 && results[activeIndex]) {
        e.preventDefault();
        commitSelection(results[activeIndex]);
      } else if (open && results.length > 0) {
        e.preventDefault();
        const only = defaultHighlight(results);
        if (only >= 0) commitSelection(results[only]);
        else {
          setActiveIndex(0);
          setAnnouncement(`${results.length} players match. Use the arrow keys to choose one, then press Enter.`);
        }
      }
    } else if (e.key === "Escape") {
      if (open) {
        e.preventDefault();
        setOpen(false);
        setActiveIndex(-1);
      } else if (query) {
        setQuery("");
      }
    }
  }

  // A floating list never runs under the phone keyboard: its height is the visible space below the input (the visual
  // viewport shrinks when the keyboard opens), at most 18rem, refitted when the keyboard or the page moves.
  const listShown = !disabled && open && status !== "idle";
  useEffect(() => {
    if (!listShown || listMode !== "dropdown") return;
    const vv = window.visualViewport;
    const fit = () => {
      const list = listRef.current, input = inputRef.current;
      if (!list || !input) return;
      const bottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
      list.style.maxHeight = `${Math.round(Math.max(132, Math.min(288, bottom - input.getBoundingClientRect().bottom - 12)))}px`;
    };
    fit();
    vv?.addEventListener("resize", fit);
    vv?.addEventListener("scroll", fit);
    window.addEventListener("scroll", fit, { passive: true });
    return () => {
      vv?.removeEventListener("resize", fit);
      vv?.removeEventListener("scroll", fit);
      window.removeEventListener("scroll", fit);
    };
  }, [listShown, listMode, results.length]);

  // Focus on mount without scrolling the page (the autoFocus attribute may scroll it, notably on iOS).
  useEffect(() => {
    if (autoFocus) inputRef.current?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the active option scrolled into view as Arrow keys move it.
  useEffect(() => {
    if (activeIndex < 0 || !listRef.current) return;
    const el = document.getElementById(optionId(activeIndex));
    // Scroll only the list, never the page (scrollIntoView would also move the page and the input with it).
    const list = listRef.current;
    if (el && list) {
      const top = el.offsetTop, bottom = top + el.offsetHeight;
      if (top < list.scrollTop) list.scrollTop = top;
      else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndex]);

  const sizeClasses = size === "lg" ? "px-4 py-3 text-base" : "min-h-11 px-3 py-2 text-base sm:text-sm";

  // Players who share a display name (e.g. father/son pairs) are told apart by
  // their career span; identity stays the player id, never the name.
  const nameCounts = new Map<string, number>();
  for (const r of results) nameCounts.set(r.name, (nameCounts.get(r.name) ?? 0) + 1);

  const showDropdown = !disabled && open && (status === "loading" || status === "error" || results.length > 0 || (status === "ready" && results.length === 0));

  return (
    <div ref={rootRef} className={`relative ${listMode === "inline" ? "flex min-h-0 flex-col" : ""} ${className}`}>
      <div className="relative">
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded={showDropdown}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-label={label}
          aria-activedescendant={activeIndex >= 0 ? optionId(activeIndex) : undefined}
          enterKeyHint="search"
          disabled={disabled}
          placeholder={placeholder}
          value={query}
          onChange={(e) => { setQuery(e.target.value); setUnavailable(null); }}
          onFocus={() => {
            if (results.length > 0 || status === "error") setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          className={`w-full rounded-md border border-line-strong bg-arena-panel text-ink placeholder:text-stone-light outline-none focus:border-court-orange disabled:opacity-60 ${sizeClasses}`}
        />
      </div>

      {/* Live region: announces result counts / errors to screen readers
          without moving focus. */}
      <span className="sr-only" role="status" aria-live="polite">{announcement}</span>

      {unavailable && (
        <p role="status" data-testid="search-unavailable" className="mt-2 rounded-md border border-line-strong bg-arena-panel px-3 py-2 text-sm text-stone">
          {seasonPool === "qualified"
            ? `${unavailable.name} has no qualified season (500+ minutes and 20+ games), so they aren't on the Player Map.`
            : `No season data was found for ${unavailable.name}.`}{" "}
          {unavailable.latest != null && (
            <Link href={`/player/${unavailable.id}/${unavailable.latest}`} className="font-medium text-court-orange-bright hover:underline">
              Open {seasonLabel(unavailable.latest)} profile
            </Link>
          )}
        </p>
      )}

      {showDropdown && (
        <ul
          ref={listRef}
          id={listboxId}
          role="listbox"
          aria-label="Player search results"
          className={`overflow-y-auto overscroll-contain rounded-md border border-line-strong bg-arena-panel-strong shadow-xl ${
            listMode === "inline" ? "relative mt-2 min-h-0 flex-1" : "absolute left-0 right-0 top-full z-30 mt-1 max-h-72"
          }`}
        >
          {status === "loading" && (
            <li className="px-4 py-3 text-sm text-stone-light">Searching…</li>
          )}
          {status === "error" && (
            <li className="flex items-center justify-between gap-3 px-4 py-3 text-sm text-stone-light">
              <span>Search failed.</span>
              <button type="button" onClick={retry} className="shrink-0 rounded-md border border-line-strong px-3 py-2 text-xs font-medium text-ink-light hover:border-court-orange">
                Retry
              </button>
            </li>
          )}
          {status === "ready" && results.length === 0 && (
            <li className="px-4 py-3 text-sm text-stone-light">No players found for &ldquo;{query}&rdquo;.</li>
          )}
          {status === "ready" && results.map((r, i) => {
            const isActive = i === activeIndex;
            const entry = index?.[r.id];
            const resolvedSeason = resolveSeason(entry);
            const smallSample = seasonPool === "all" && entry != null && resolvedSeason != null && isSmallSampleSeason(entry, resolvedSeason);
            const careerSpan =
              entry && (nameCounts.get(r.name) ?? 0) > 1
                ? `${seasonLabel(entry.seasons[0])} to ${seasonLabel(entry.seasons[entry.seasons.length - 1])}`
                : null;
            const willSwitchSeason = preferredSeason != null && resolvedSeason != null && resolvedSeason !== preferredSeason;
            return (
              <li
                key={r.id}
                id={optionId(i)}
                role="option"
                aria-selected={isActive}
                // A pick happens on click: the browser fires it only for a tap or press, never at the end of a swipe
                // that scrolls the list (choosing on pointerdown opened a player whenever a swipe began on a row).
                // mousedown's default is cancelled so the input keeps focus while the mouse button is down.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => commitSelection(r)}
                onMouseEnter={() => setActiveIndex(i)}
                className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 border-l-2 px-4 py-2.5 text-sm transition-colors duration-150 active:bg-court-orange/25 ${
                  isActive ? "border-court-orange bg-court-orange/15 text-ink" : "border-transparent text-ink-light"
                }`}
              >
                <span className="min-w-0">
                  <span className="block truncate">{r.name}</span>
                  {careerSpan && <span className="block truncate text-xs text-stone-light">Career {careerSpan}</span>}
                </span>
                <span className="flex shrink-0 items-center gap-1.5 text-xs">
                  {resolvedSeason != null && (
                    <span className={willSwitchSeason ? "font-medium text-court-orange-bright" : "text-stone-light"}>
                      {seasonLabel(resolvedSeason)}
                    </span>
                  )}
                  {resolvedSeason == null && (
                    <span className="rounded-full border border-line-strong px-1.5 py-0.5 text-[10px] font-medium text-stone-light">
                      {seasonPool === "qualified" ? "Not on this map" : "No data"}
                    </span>
                  )}
                  {smallSample && (
                    <span title={SMALL_SAMPLE_NOTE} className="rounded-full border border-court-orange/50 bg-court-orange/10 px-1.5 py-0.5 text-[10px] font-medium text-court-orange-bright">
                      {SMALL_SAMPLE_LABEL}
                    </span>
                  )}
                  <span className="text-stone-light">{teamLabel(r.latest_team)}</span>
                </span>
              </li>
            );
          })}
          {status === "ready" && totalMatches > results.length && (
            <li role="presentation" data-search-more className="px-4 py-3 text-xs text-stone-light">
              {totalMatches - results.length} more match{totalMatches - results.length === 1 ? "" : "es"}. Type more of the name to narrow the list.
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

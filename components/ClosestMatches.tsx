"use client";

import { useMemo, useState } from "react";
import Link from "@/components/AppLink";
import { loadSimilarityPool } from "@/lib/dataLoader";
import { findClosestMatches, type SimilarityPoolEntry, type CandidateFilters } from "@/lib/similarity";
import { explainMatch } from "@/lib/explain";
import SeasonTeamBadge from "@/components/SeasonTeamBadge";
import SeasonPlayerPhoto from "@/components/SeasonPlayerPhoto";
import StatusPanel from "./StatusPanel";
import { useLoad } from "@/lib/useLoad";
import { ERA_WINDOW_SEASONS } from "@/lib/config";
import { styleMatchContext } from "@/lib/styleMatchScale";

interface Props {
  query: SimilarityPoolEntry;
  queryName: string;
}

export default function ClosestMatches({ query, queryName }: Props) {
  const [poolState, retry] = useLoad<SimilarityPoolEntry[]>("similarity-pool", loadSimilarityPool);
  const pool = useMemo(() => (poolState.status === "ready" ? poolState.data : []), [poolState]);
  const [includeOtherSeasons, setIncludeOtherSeasons] = useState(false);
  const [seasonMode, setSeasonMode] = useState<CandidateFilters["seasonMode"]>("all");
  const [positionFilter, setPositionFilter] = useState<string | null>(null);

  const matches = useMemo(() => {
    if (pool.length === 0) return [];
    return findClosestMatches(
      query,
      pool,
      {
        includeOtherSeasonsOfSamePlayer: includeOtherSeasons,
        seasonMode,
        eraWindow: ERA_WINDOW_SEASONS,
        positionGroup: positionFilter,
      },
      8,
    );
  }, [pool, query, includeOtherSeasons, seasonMode, positionFilter]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <FilterSelect
          label="Seasons"
          value={seasonMode ?? "all"}
          onChange={(v) => setSeasonMode(v as CandidateFilters["seasonMode"])}
          options={[
            { value: "all", label: "All seasons" },
            { value: "same_season", label: "Same season" },
            { value: "same_era", label: `Same era (±${ERA_WINDOW_SEASONS})` },
          ]}
        />
        <FilterSelect
          label="Position"
          value={positionFilter ?? "any"}
          onChange={(v) => setPositionFilter(v === "any" ? null : v)}
          options={[
            { value: "any", label: "Any position" },
            { value: "Guard", label: "Guards" },
            { value: "Wing", label: "Wings" },
            { value: "Big", label: "Bigs" },
          ]}
        />
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-stone">
          <input
            type="checkbox"
            checked={includeOtherSeasons}
            onChange={(e) => setIncludeOtherSeasons(e.target.checked)}
            className="h-4 w-4 accent-court-orange"
          />
          Include other seasons of {queryName}
        </label>
      </div>

      {poolState.status === "error" || poolState.status === "notfound" ? (
        <StatusPanel inline tone="error" testId="similar-error" title="Couldn't load similar players." message="The rest of this page still works." onRetry={retry} />
      ) : poolState.status !== "ready" ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" role="status" aria-label="Loading similar players" data-testid="similar-loading">
          {Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-24 animate-pulse rounded-xl bg-arena-panel" />)}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {matches.map((m) => {
            const { similarities, differences } = explainMatch(queryName, query.vector, m.player, m.vector);
            const reasons = [...similarities.slice(0, 2), differences[0]].filter(Boolean);
            return (
              <Link
                key={`${m.player_id}-${m.season}`}
                data-testid="similar-card"
                href={`/compare?a=${query.player_id}_${query.season}&b=${m.player_id}_${m.season}`}
                className="ix-card flex gap-3 rounded-xl bg-arena-panel p-3.5"
              >
                <SeasonPlayerPhoto playerId={m.player_id} name={m.player} posGroup={m.pos_group} season={m.season} size={52} rounded="lg" decorative />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="ix-title truncate text-sm font-semibold text-ink-light">{m.player}</p>
                    <span className="shrink-0 text-right leading-none" title={styleMatchContext(m.similarity)} data-style-match-score>
                      <span className="block font-display text-lg text-court-orange-bright tabular">{Math.round(m.similarity)}</span>
                      <span className="block text-[9.5px] font-semibold uppercase tracking-[0.06em] text-stone">Style Match</span>
                    </span>
                  </div>
                  <p className="flex min-w-0 items-center gap-1 text-xs text-stone-light"><SeasonTeamBadge playerId={m.player_id} season={m.season} size={14} /><span className="truncate">{m.season_label} · {m.archetype}</span></p>
                  <ul className="mt-1 text-[11px] text-stone">
                    {reasons.map((r, i) => <li key={i} className="truncate">• {r}</li>)}
                  </ul>
                </div>
              </Link>
            );
          })}
          {matches.length === 0 && (
            <p className="col-span-2 text-sm text-stone-light">No candidates match these filters.</p>
          )}
        </div>
      )}
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <label className="flex items-center gap-2 text-sm text-stone">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-11 rounded-md border border-line-strong bg-arena-panel px-2.5 py-1.5 text-ink-light outline-none focus:border-court-orange"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  );
}

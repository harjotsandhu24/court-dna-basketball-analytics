"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, useTransition, type KeyboardEvent } from "react";
import type { CalendarRange, DayStatus, SeasonCalendar } from "@/lib/live/calendar";
import { formatLeagueDate } from "@/lib/live/dates";

/**
 * The DNA Daily date picker (owner, Dec 29, 2026): the edition's date becomes a button that opens a calendar, so any
 * day can be reached directly instead of stepping with Previous / Next (which stay beside it).
 *
 * - Range from the data source (see /api/daily/calendar): dates outside it are disabled.
 * - Each game day is marked: results, still coming in, upcoming, or results unavailable; a day with no mark has no games.
 * - Day, month and year views, so a date in 1997 is three taps away.
 * - Phones: a bottom sheet with 44px targets, operated with one thumb; wider screens: a popover under the date.
 * - Choosing a date loads that edition (every date-dependent section is the page itself); the button shows progress.
 */

type View = "days" | "months" | "years";
type Loaded = { cal: SeasonCalendar; range: CalendarRange } | "loading" | "error";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];
const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const seasonOf = (y: number, m: number) => (m >= 7 ? y + 1 : y); // August (7) onward belongs to the season ending next year
const ymOf = (d: string) => ({ y: Number(d.slice(0, 4)), m: Number(d.slice(5, 7)) - 1 });
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
const STATUS_LABEL: Record<DayStatus, string> = { final: "results", incomplete: "results still coming in", scheduled: "upcoming games", unavailable: "results unavailable" };

const SHEET_QUERY = "(max-width: 639px)";
function subscribeSheet(cb: () => void) {
  const m = window.matchMedia(SHEET_QUERY);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
}

export default function DateCalendar({ date, today }: { date: string; today: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("days");
  const [cursor, setCursor] = useState(() => ymOf(date));
  const [data, setData] = useState<Record<number, Loaded>>({});
  const [pending, startTransition] = useTransition();
  const [target, setTarget] = useState<string | null>(null);
  const sheet = useSyncExternalStore(subscribeSheet, () => window.matchMedia(SHEET_QUERY).matches, () => false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();

  const season = seasonOf(cursor.y, cursor.m);
  const loaded = data[season];
  const range = Object.values(data).find((v): v is Exclude<Loaded, "loading" | "error"> => typeof v === "object")?.range ?? null;

  const load = useCallback((s: number) => {
    setData((d) => (d[s] && d[s] !== "error" ? d : { ...d, [s]: "loading" }));
    fetch(`/api/daily/calendar/${s}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j) => setData((d) => ({ ...d, [s]: { cal: { season: j.season, first: j.first, last: j.last, days: j.days }, range: j.range } })))
      .catch(() => setData((d) => ({ ...d, [s]: "error" })));
  }, []);

  // Open: focus the chosen day; on phones lock the page behind the sheet. Escape or a tap outside closes.
  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => panel.current?.querySelector<HTMLElement>("[data-cal-selected], [data-cal-focus]")?.focus(), 30);
    const html = document.documentElement;
    const prev = html.style.overflow;
    if (sheet) html.style.overflow = "hidden";
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); close(); }
    };
    const onDown = (e: PointerEvent) => {
      if (!panel.current?.contains(e.target as Node) && !trigger.current?.contains(e.target as Node)) close();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      window.clearTimeout(t);
      html.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open, sheet]);

  /** Show a month, loading its season's game days if they aren't here yet. */
  function goTo(y: number, m: number) {
    setCursor({ y, m });
    const s = seasonOf(y, m);
    if (!data[s] || data[s] === "error") load(s);
  }

  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  function openPicker() {
    const c = ymOf(date);
    goTo(c.y, c.m);
    setView("days");
    setOpen(true);
  }

  function choose(d: string) {
    setOpen(false);
    if (d === date) return;
    setTarget(d);
    startTransition(() => router.push(d === today ? "/" : `/daily/${d}`));
  }

  const inRange = (d: string) => !!range && d >= range.earliest && d <= range.latest;
  const monthInRange = (y: number, m: number) => !!range && iso(y, m, daysIn(y, m)) >= range.earliest && iso(y, m, 1) <= range.latest;
  const step = (n: number) => {
    const t = new Date(Date.UTC(cursor.y, cursor.m + n, 1));
    goTo(t.getUTCFullYear(), t.getUTCMonth());
  };
  const canStep = (n: number) => {
    const t = new Date(Date.UTC(cursor.y, cursor.m + n, 1));
    return monthInRange(t.getUTCFullYear(), t.getUTCMonth());
  };

  // Arrow keys move between days (PageUp/PageDown between months), like a native date picker.
  const onGridKey = (e: KeyboardEvent) => {
    const el = document.activeElement as HTMLElement | null;
    const d = el?.dataset.date;
    if (!d) return;
    const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    const monthStep = e.key === "PageUp" ? -1 : e.key === "PageDown" ? 1 : 0;
    if (!delta && !monthStep) return;
    e.preventDefault();
    const [y, m, dd] = d.split("-").map(Number);
    const next = new Date(Date.UTC(y, m - 1 + monthStep, dd + (delta ?? 0)));
    const nd = next.toISOString().slice(0, 10);
    if (!inRange(nd)) return;
    const ny = next.getUTCFullYear(), nm = next.getUTCMonth();
    if (ny !== cursor.y || nm !== cursor.m) goTo(ny, nm);
    window.setTimeout(() => panel.current?.querySelector<HTMLElement>(`[data-date="${nd}"]`)?.focus(), 0);
  };

  const shown = pending && target ? target : date;

  return (
    <div className="relative mr-2" data-date-picker>
      <button
        ref={trigger}
        type="button"
        onClick={() => (open ? close() : openPicker())}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-busy={pending || undefined}
        aria-label={`${formatLeagueDate(shown, { year: true })}. Choose another date`}
        className="group -mx-2 inline-flex min-h-11 items-center gap-2.5 rounded-lg px-2 text-left transition-colors hover:bg-arena-panel focus-visible:outline focus-visible:outline-2 focus-visible:outline-court-orange"
        data-date-trigger
      >
        <span className={`font-display text-[22px] leading-none text-ink tabular min-[300px]:text-2xl sm:text-3xl ${pending ? "opacity-60" : ""}`}>{formatLeagueDate(shown, { year: true })}</span>
        <span aria-hidden="true" className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/15 text-ink-light transition-colors group-hover:border-court-orange/60 group-hover:text-court-orange-bright">
          {pending ? (
            <svg width="16" height="16" viewBox="0 0 16 16" className="animate-spin"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="28" strokeDashoffset="10" /></svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="2" y="3" width="12" height="11" rx="2" /><path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3" /></svg>
          )}
        </span>
      </button>
      {pending && <span className="sr-only" role="status">Loading {formatLeagueDate(shown, { year: true })}</span>}

      {open && sheet && <div aria-hidden="true" className="fixed inset-0 z-[60] bg-black/60" />}
      {open && (
        <div
          ref={panel}
          role="dialog"
          aria-modal={sheet || undefined}
          aria-labelledby={titleId}
          className={
            sheet
              ? "fixed inset-x-0 bottom-0 z-[61] max-h-[85svh] overflow-y-auto overscroll-contain rounded-t-2xl bg-arena-panel-strong px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 ring-1 ring-white/10"
              : "absolute left-0 top-full z-50 mt-2 w-[22.5rem] rounded-2xl bg-arena-panel-strong p-3 shadow-2xl ring-1 ring-white/10 xl:left-auto xl:right-0"
          }
          data-calendar={sheet ? "sheet" : "popover"}
        >
          {sheet && <div aria-hidden="true" className="mx-auto mb-2 h-1 w-10 rounded-full bg-white/20" />}
          {/* header: month and year, with arrows; the title steps up to the month and year views */}
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => (view === "years" ? setCursor((c) => ({ ...c, y: c.y - 12 })) : view === "months" ? setCursor((c) => ({ ...c, y: c.y - 1 })) : step(-1))} disabled={view === "days" ? !canStep(-1) : view === "months" ? !range || cursor.y - 1 < Number(range.earliest.slice(0, 4)) : true} aria-label={view === "days" ? "Previous month" : view === "months" ? "Previous year" : "Earlier years"} className="cal-nav">
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M11 4 6 9l5 5" /></svg>
            </button>
            <button type="button" id={titleId} onClick={() => setView(view === "days" ? "months" : view === "months" ? "years" : "days")} className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg px-2 font-display text-xl text-ink hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-court-orange" aria-label={view === "days" ? `${MONTHS[cursor.m]} ${cursor.y}. Choose a month` : view === "months" ? `${cursor.y}. Choose a year` : "Back to days"} data-cal-title>
              {view === "days" ? `${MONTHS[cursor.m]} ${cursor.y}` : view === "months" ? String(cursor.y) : "Choose a year"}
              <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" className="text-stone-light"><path d="m3 4.5 3 3 3-3" /></svg>
            </button>
            <button type="button" onClick={() => (view === "years" ? setCursor((c) => ({ ...c, y: c.y + 12 })) : view === "months" ? setCursor((c) => ({ ...c, y: c.y + 1 })) : step(1))} disabled={view === "days" ? !canStep(1) : view === "months" ? !range || cursor.y + 1 > Number(range.latest.slice(0, 4)) : true} aria-label={view === "days" ? "Next month" : view === "months" ? "Next year" : "Later years"} className="cal-nav">
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m7 4 5 5-5 5" /></svg>
            </button>
          </div>

          {view === "days" && (
            <div className="mt-1" onKeyDown={onGridKey}>
              <div className="grid grid-cols-7 text-center text-[11px] font-semibold uppercase tracking-wide text-stone" aria-hidden="true">
                {WEEKDAYS.map((w, i) => <span key={i} className="py-1">{w}</span>)}
              </div>
              <div className="grid grid-cols-7 gap-0.5" role="group" aria-label={`${MONTHS[cursor.m]} ${cursor.y}`} aria-busy={loaded === "loading" || !range || undefined}>
                {Array.from({ length: new Date(Date.UTC(cursor.y, cursor.m, 1)).getUTCDay() }, (_, i) => <span key={`b${i}`} />)}
                {Array.from({ length: daysIn(cursor.y, cursor.m) }, (_, i) => {
                  const d = iso(cursor.y, cursor.m, i + 1);
                  const ok = inRange(d);
                  const cal = typeof loaded === "object" ? loaded.cal : null;
                  const st = cal?.days[d] ?? null;
                  const sel = d === date;
                  const isToday = d === today;
                  const label = `${formatLeagueDate(d, { weekday: true, year: true })}${!ok ? ", outside the available dates" : loaded === "error" ? ", game information unavailable" : !cal ? "" : st ? `, ${STATUS_LABEL[st]}` : ", no games"}${isToday ? ", today" : ""}`;
                  return (
                    <button
                      key={d}
                      type="button"
                      disabled={!ok}
                      onClick={() => choose(d)}
                      aria-label={label}
                      aria-pressed={sel}
                      aria-current={isToday ? "date" : undefined}
                      data-date={d}
                      data-status={!ok ? "out" : st ?? (cal ? "none" : "unknown")}
                      {...(sel ? { "data-cal-selected": "" } : {})}
                      {...(!sel && i === 0 ? { "data-cal-focus": "" } : {})}
                      tabIndex={sel || (!date.startsWith(d.slice(0, 7)) && i === 0) ? 0 : -1}
                      className={`cal-day ${sel ? "cal-day-on" : ""} ${isToday && !sel ? "cal-day-today" : ""} ${st === "unavailable" ? "cal-day-na" : ""} ${ok && cal && !st ? "cal-day-empty" : ""}`}
                    >
                      <span className="tabular">{i + 1}</span>
                      <span aria-hidden="true" className={`cal-mark cal-mark-${st ?? "none"}`} />
                    </button>
                  );
                })}
              </div>
              {loaded === "error" && (
                <p className="mt-2 flex flex-wrap items-center gap-x-2 text-xs text-stone-light" role="status">
                  Game information for this season couldn&rsquo;t load.
                  <button type="button" className="min-h-9 font-semibold text-court-orange-bright underline underline-offset-2" onClick={() => load(season)}>Try again</button>
                </p>
              )}
              {(loaded === "loading" || (!loaded && open)) && <p className="mt-2 text-xs text-stone-light" role="status">Loading game days…</p>}
              {/* legend: a day with no mark has no games */}
              <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-stone-light" data-cal-legend>
                <li className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="cal-mark cal-mark-final !static" />Results</li>
                <li className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="cal-mark cal-mark-incomplete !static" />Still coming in</li>
                <li className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="cal-mark cal-mark-scheduled !static" />Upcoming</li>
                <li className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="cal-mark cal-mark-unavailable !static" />Results unavailable</li>
                <li className="inline-flex items-center gap-1.5 text-stone">No mark: no games</li>
              </ul>
            </div>
          )}

          {view === "months" && (
            <div className="mt-2 grid grid-cols-3 gap-1.5" role="group" aria-label={`Months of ${cursor.y}`}>
              {MONTHS.map((name, m) => {
                const ok = monthInRange(cursor.y, m);
                const on = cursor.y === ymOf(date).y && m === ymOf(date).m;
                return (
                  <button key={name} type="button" disabled={!ok} onClick={() => { goTo(cursor.y, m); setView("days"); }} className={`cal-cell ${on ? "cal-day-on" : ""}`} {...(on ? { "data-cal-selected": "" } : {})}>
                    {name.slice(0, 3)}
                  </button>
                );
              })}
            </div>
          )}

          {view === "years" && range && (
            <div className="mt-2 grid max-h-64 grid-cols-4 gap-1.5 overflow-y-auto overscroll-contain" role="group" aria-label="Years">
              {Array.from({ length: Number(range.latest.slice(0, 4)) - Number(range.earliest.slice(0, 4)) + 1 }, (_, i) => Number(range.earliest.slice(0, 4)) + i).map((y) => {
                const on = y === ymOf(date).y;
                return (
                  <button key={y} type="button" onClick={() => { const months = Array.from({ length: 12 }, (_, m) => m).filter((m) => monthInRange(y, m)); setCursor({ y, m: months.includes(cursor.m) ? cursor.m : months[0] ?? 0 }); setView("months"); }} className={`cal-cell tabular ${on ? "cal-day-on" : ""}`} {...(on ? { "data-cal-selected": "" } : {})}>
                    {y}
                  </button>
                );
              })}
            </div>
          )}

          <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/10 pt-2">
            <button type="button" onClick={() => choose(today)} className="seg" disabled={!inRange(today)}>Today</button>
            {range && <p className="text-center text-[11px] leading-tight text-stone">{formatLeagueDate(range.earliest, { weekday: false, year: true })} – {formatLeagueDate(range.latest, { weekday: false, year: true })}</p>}
            <button type="button" onClick={close} className="seg">Close</button>
          </div>
        </div>
      )}
    </div>
  );
}

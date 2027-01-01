"use client";

import Link from "@/components/AppLink";
import { SEASON_RANGE } from "@/lib/config";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import SearchBar from "@/components/SearchBar";

/** One name per destination, used everywhere (nav, links, page titles). */
const linksFor = (live: boolean) => [
  { href: "/", label: live ? "Daily" : "Home", match: (p: string) => p === "/" || p.startsWith("/daily") || p.startsWith("/game") || p.startsWith("/players") },
  { href: "/compare", label: "Compare", match: (p: string) => p.startsWith("/compare") },
  { href: "/galaxy", label: "Player Map", match: (p: string) => p.startsWith("/galaxy") },
  { href: "/career", label: "Career", match: (p: string) => p.startsWith("/career") },
  { href: "/shots", label: "Shot Profiles", match: (p: string) => p.startsWith("/shots") },
  { href: "/build-a-five", label: "Build a Five", match: (p: string) => p.startsWith("/build-a-five") },
];

export default function Nav({ live = true }: { live?: boolean }) {
  const LINKS = linksFor(live);
  // The prerendered homepage can be generated under "/index" on Vercel, and hydration keeps server attributes, so the
  // active link is normalized here and re-checked once mounted (the browser's real path always wins).
  const rawPath = usePathname() ?? "/";
  const [clientPath, setClientPath] = useState<string | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time sync with the browser's actual path
    setClientPath(window.location.pathname);
  }, [rawPath]);
  const norm = (p: string) => (p === "/index" || p === "" ? "/" : p);
  const pathname = norm(clientPath ?? rawPath);
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const searchButtonRef = useRef<HTMLButtonElement>(null);

  // Search panel: Escape or a tap outside closes it and returns focus to the button that opened it. The page's scroll
  // position is remembered on open and put back on close (a phone keyboard opening and closing can move the page).
  const searchPanelRef = useRef<HTMLDivElement>(null);
  const savedScrollRef = useRef<{ y: number; url: string } | null>(null);
  useEffect(() => {
    if (!searchOpen) {
      const saved = savedScrollRef.current;
      savedScrollRef.current = null;
      // Only when closing on the same page: a pick navigates, and the new page must open at its top.
      if (saved && saved.url === location.href && Math.abs(window.scrollY - saved.y) > 1) window.scrollTo({ top: saved.y, behavior: "instant" });
      return;
    }
    savedScrollRef.current = { y: window.scrollY, url: location.href };
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setSearchOpen(false);
        searchButtonRef.current?.focus({ preventScroll: true });
      }
    }
    function onDown(e: PointerEvent) {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) setSearchOpen(false);
    }
    // Fit the panel to what is actually visible: with a phone keyboard open the visual viewport is shorter than the
    // page's, and only the results list inside the panel scrolls, so the input always stays in view.
    const vv = window.visualViewport;
    function fit() {
      const panel = searchPanelRef.current;
      if (!panel) return;
      const bottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
      panel.style.maxHeight = `${Math.max(160, Math.floor(bottom - panel.getBoundingClientRect().top - 8))}px`;
    }
    fit();
    vv?.addEventListener("resize", fit);
    vv?.addEventListener("scroll", fit);
    window.addEventListener("resize", fit);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      vv?.removeEventListener("resize", fit);
      vv?.removeEventListener("scroll", fit);
      window.removeEventListener("resize", fit);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [searchOpen]);

  // Close on outside tap/click and on Escape -- a simple inline panel
  // (not a full-screen overlay) so it never blocks the rest of the page,
  // but should still dismiss the same way any other open menu does.
  useEffect(() => {
    if (!open) return;
    function handlePointerDown(e: PointerEvent) {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) setOpen(false);
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        // focus goes back to the control that opened the menu, so keyboard users don't lose their place
        menuButtonRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  // Close whenever the route actually changes (covers Back/Forward and
  // any navigation that isn't a direct click on a link inside the menu).
  useEffect(() => {
    // Legitimate synchronous reset tied directly to the route changing,
    // not a response to async data arriving.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpen(false);
    setSearchOpen(false);
  }, [pathname]);

  return (
    <header ref={headerRef} className="sticky top-0 z-50 border-b border-line bg-arena-bg/85 backdrop-blur">
      <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-3 px-5 py-3 md:px-8">
        <Link href="/" className="group flex min-h-11 shrink-0 items-center gap-2" aria-label="COURTDNA home">
          {/* Logo and header buttons are capped/sized in px so the header row still fits a phone at 200% text. */}
          <span className="font-display text-[min(1.5rem,7.5vw)] tracking-wide text-ink group-hover:text-court-orange-bright transition-colors">
            COURT<span className="text-court-orange">DNA</span>
          </span>
        </Link>

        <nav className="hidden min-w-0 items-center gap-1 overflow-x-clip lg:flex" aria-label="Primary">
          {LINKS.map((l) => {
            const active = l.match(pathname);
            return (
              <Link
                key={l.href}
                href={l.href}
                className={`relative whitespace-nowrap px-3 py-3 text-sm font-medium transition-colors after:absolute after:inset-x-3 after:-bottom-[13px] after:h-0.5 after:rounded-full ${
                  active ? "text-court-orange-bright after:bg-court-orange" : "text-stone after:bg-transparent hover:text-ink-light"
                }`}
                aria-current={active ? "page" : undefined}
              >
                {l.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
        <button
          ref={searchButtonRef}
          type="button"
          className="btn btn-secondary min-h-[44px] min-w-[44px] px-[12px] py-[8px] text-sm xl:w-[224px] xl:justify-start xl:overflow-hidden xl:whitespace-nowrap xl:gap-2 xl:border-line xl:bg-arena-panel xl:font-normal xl:text-stone"
          onClick={() => { setSearchOpen((o) => !o); setOpen(false); }}
          aria-expanded={searchOpen}
          aria-controls="site-search"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="7" cy="7" r="5" /><path d="M11 11l3.5 3.5" strokeLinecap="round" /></svg>
          <span className="hidden sm:inline xl:hidden">Search</span>
          <span className="hidden xl:inline">Search players…</span>
          <span className="sr-only sm:hidden">Search players</span>
        </button>
        <button
          ref={menuButtonRef}
          type="button"
          className="btn btn-secondary lg:hidden! min-h-[44px] min-w-[44px] px-[12px] py-[8px]"
          onClick={() => { setOpen((o) => !o); setSearchOpen(false); }}
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label="Toggle navigation menu"
        >
          <span aria-hidden="true">{open ? "✕" : "☰"}</span>
        </button>
        </div>
      </div>

      {searchOpen && (
        // An overlay under the header (not in the page flow), so opening it never moves the page beneath.
        // The panel itself never scrolls (so the input can't slide under the header); its results list does.
        <div ref={searchPanelRef} id="site-search" className="absolute inset-x-0 top-full flex max-h-[calc(100dvh-4.5rem)] flex-col overflow-hidden border-y border-line bg-arena-bg shadow-[0_18px_40px_-20px_rgb(0_0_0/0.8)]">
          <div className="mx-auto flex min-h-0 w-full max-w-[1400px] flex-col px-4 py-4 sm:px-6 md:px-8">
            <div className="flex min-h-0 max-w-xl flex-col">
              <SearchBar autoFocus listMode="inline" onNavigate={() => setSearchOpen(false)} />
              <p className="mt-2 shrink-0 text-xs text-stone-light">Searches every player from the completed seasons, {SEASON_RANGE}. Opens in the section you&rsquo;re in; pick another view above.</p>
            </div>
          </div>
        </div>
      )}

      {open && (
        // An overlay under the header, like the search panel: opening or closing it never shifts the page (Dec 3 2026).
        <nav id="mobile-nav" className="absolute inset-x-0 top-full flex max-h-[calc(100dvh-4.5rem)] flex-col gap-1 overflow-y-auto border-y border-line bg-arena-bg px-5 py-3 shadow-[0_18px_40px_-20px_rgb(0_0_0/0.8)] lg:hidden" aria-label="Primary mobile">
          {LINKS.map((l) => {
            const active = l.match(pathname);
            return (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                aria-current={active ? "page" : undefined}
                className={`tap-target-44 rounded-md px-3 py-2.5 text-sm font-medium ${
                  active ? "bg-court-orange/10 text-court-orange-bright" : "text-stone hover:bg-arena-panel hover:text-ink-light"
                }`}
              >
                {l.label}
              </Link>
            );
          })}
        </nav>
      )}
    </header>
  );
}

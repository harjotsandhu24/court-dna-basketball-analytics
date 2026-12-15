"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type Pair = { a: string | null; b: string | null };

const same = (x: Pair, y: Pair) => x.a === y.a && x.b === y.b;

/**
 * Two-player selection kept in the URL, safe against rapid picks (owner / ChatGPT Work, Dec 8 2026: picking Player B
 * right after Player A reset A to "Not selected").
 *
 * The cause was building each new URL from the pair the page was last RENDERED with. A pick starts a navigation; until
 * it lands the page still shows the old pair, so a second pick made in that window wrote the stale (empty) side back.
 * Here every change starts from the latest REQUESTED pair instead, and the URL's pair is adopted again only when it
 * catches up with that request, or when nothing is pending (Back/Forward, reload, a link).
 *
 * `fromUrl` is the pair the page was rendered with; `navigate` writes a pair to the URL. Returns the pair to show and
 * to build on, and `set` to change one or both sides.
 */
export function usePairSelection(fromUrl: Pair, navigate: (p: Pair) => void) {
  const [wanted, setWanted] = useState<Pair>(fromUrl);
  const pending = useRef<Pair | null>(null);
  const pendingSince = useRef(0);
  const latest = useRef<Pair>(fromUrl);

  // The URL changed: adopt it unless it is an intermediate step of a request still on its way.
  useEffect(() => {
    // (a request that never lands, e.g. a redirect to a normalized URL, stops being waited for after 10 s)
    if (pending.current && !same(pending.current, fromUrl) && Date.now() - pendingSince.current < 10_000) return;
    pending.current = null;
    latest.current = fromUrl;
    setWanted(fromUrl);
  }, [fromUrl.a, fromUrl.b]); // eslint-disable-line react-hooks/exhaustive-deps

  // Back/Forward always wins over a pending request.
  useEffect(() => {
    const onPop = () => { pending.current = null; };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const set = useCallback((change: Partial<Pair> | ((p: Pair) => Pair)) => {
    const next = typeof change === "function" ? change(latest.current) : { ...latest.current, ...change };
    if (same(next, latest.current)) return;
    latest.current = next;
    pending.current = next;
    pendingSince.current = Date.now();
    setWanted(next);
    navigate(next);
  }, [navigate]);

  return { pair: wanted, set };
}

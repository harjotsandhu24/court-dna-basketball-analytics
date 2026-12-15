"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";

/**
 * Tweens an array of chart values toward a new target over `ms` with the "move" easing. Only values that
 * exist both before and after move; a value that appears or disappears is shown at its final state right
 * away (no invented in-between numbers). An interruption starts from what is currently drawn. With reduced
 * motion the target is returned immediately.
 */
export function useTweenedValues(target: ReadonlyArray<number | null>, ms = 200): ReadonlyArray<number | null> {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState<ReadonlyArray<number | null>>(target);
  const shownRef = useRef(shown);
  useEffect(() => {
    shownRef.current = shown;
  }, [shown]);

  useEffect(() => {
    if (reduce || target.length !== shownRef.current.length) {
      setShown(target);
      return;
    }
    const from = shownRef.current;
    if (from === target) return;
    let raf = 0;
    const start = performance.now();
    const ease = (t: number) => cubicBezier(0.45, 0, 0.2, 1, t);
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const k = ease(t);
      setShown(target.map((v, i) => {
        const f = from[i];
        return v == null || f == null ? v : f + (v - f) * k;
      }));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms, reduce]);

  return shown;
}

/** y for a CSS cubic-bezier at progress t (solved for x by bisection; plenty for a 200ms tween). */
function cubicBezier(x1: number, y1: number, x2: number, y2: number, t: number): number {
  const bx = (s: number) => 3 * x1 * s * (1 - s) ** 2 + 3 * x2 * s * s * (1 - s) + s ** 3;
  const by = (s: number) => 3 * y1 * s * (1 - s) ** 2 + 3 * y2 * s * s * (1 - s) + s ** 3;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2;
    if (bx(mid) < t) lo = mid;
    else hi = mid;
  }
  return by((lo + hi) / 2);
}

"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Mounts its children only when they come within ~1.5 screens of the viewport (Jan 2027, Vercel Hobby budget). The five
 * historical showcases load about 1.5 MB of season data (and ~23 requests) as soon as DNA Daily opens, even for readers
 * who never scroll that far; now they load as the reader approaches them. The reserved height matches each showcase's
 * rendered height, so the page doesn't jump. Without IntersectionObserver the children mount immediately.
 */
export default function WhenNear({ children, minHeight, className = "" }: { children: ReactNode; minHeight: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    if (typeof IntersectionObserver === "undefined") { queueMicrotask(() => setNear(true)); return; }
    const io = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) { setNear(true); io.disconnect(); } }, { rootMargin: "1200px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);
  return near ? <>{children}</> : <div ref={ref} className={`${minHeight} ${className}`} aria-hidden="true" data-when-near />;
}

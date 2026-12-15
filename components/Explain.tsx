/**
 * Progressive disclosure for definitions: a small "Details" control that opens in place, from its own trigger.
 * Native <details>, so it works without JavaScript and with the keyboard; the open animation is CSS (.explain).
 */
import type { ReactNode } from "react";

export default function Explain({ label = "Details", children, className = "" }: { label?: string; children: ReactNode; className?: string }) {
  return (
    <details className={`explain group text-sm ${className}`}>
      <summary className="explain-summary inline-flex min-h-11 cursor-pointer list-none items-center gap-1 text-stone hover:text-ink">
        <span className="underline decoration-line-strong underline-offset-4">{label}</span>
        <svg aria-hidden="true" viewBox="0 0 12 12" className="h-3 w-3 transition-transform duration-150 group-open:rotate-180"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
      </summary>
      <div className="explain-body max-w-prose pb-2 text-stone">{children}</div>
    </details>
  );
}

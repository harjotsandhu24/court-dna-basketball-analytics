import Link from "@/components/AppLink";
import type { ReactNode } from "react";
import { UNAVAILABLE_COPY } from "@/lib/live/page";
import type { LiveUnavailableReason } from "@/lib/live/types";
import type { FreshnessView } from "@/lib/live/view";
import { AlertIcon } from "./Icons";

/** Source, data-through and update times, worded so a failed refresh can never look fresher than it is. */
export function FreshnessNote({ f, className = "" }: { f: FreshnessView; className?: string }) {
  return (
    <p className={`text-xs leading-relaxed text-stone-light ${className}`}>
      {f.stale ? (
        <span className="mr-2 font-semibold text-ink-light">
          <AlertIcon className="mr-1" />The latest update failed; this is the last verified data.
        </span>
      ) : f.delayed ? (
        <span className="mr-2 font-semibold text-ink-light">
          <AlertIcon className="mr-1" />Updates are delayed.
        </span>
      ) : null}
      {f.dataThrough ? <>Final scores through {f.dataThrough}. </> : <>No final scores yet this season. </>}
      Source last published {f.updated}; data checked {f.checked}.{" "}
      <Link href="/methodology#current-season" className="underline decoration-line-strong underline-offset-2 hover:text-ink">Data &amp; rules</Link>
    </p>
  );
}

export function LiveUnavailable({ reason, children }: { reason: LiveUnavailableReason; children?: ReactNode }) {
  const c = UNAVAILABLE_COPY[reason];
  return (
    <div role="status" className="border-y border-line py-8">
      <h2 className="text-lg font-semibold text-ink">{c.title}</h2>
      <p className="mt-1 max-w-prose text-stone">{c.body}</p>
      {children}
    </div>
  );
}

export function SectionHeading({ id, children, aside }: { id: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 id={id} className="section-label">
        <span aria-hidden="true" className="mr-2 text-court-orange">/</span>
        {children}
      </h2>
      {aside}
    </div>
  );
}

/** Small "How this is chosen" disclosure, so ranking rules are always one tap away and never hidden. */
export function RuleNote({ children }: { children: ReactNode }) {
  return (
    <details className="group mt-2 text-xs text-stone-light">
      <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1 hover:text-ink-light">
        <span aria-hidden="true" className="transition-transform group-open:rotate-90">›</span> How this is chosen
      </summary>
      <p className="mt-1 max-w-prose leading-relaxed">{children}</p>
    </details>
  );
}


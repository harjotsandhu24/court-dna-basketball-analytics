"use client";

import Link from "@/components/AppLink";

/**
 * Route error boundary for unexpected errors. Data-source problems don't reach it: live pages render their own
 * "temporarily unavailable" state. The historical tools never depend on the live source.
 */
export default function RouteError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="mx-auto max-w-[1400px] px-4 py-16 sm:px-6 md:px-8">
      <h1 className="font-display text-4xl text-ink">This page couldn&rsquo;t load</h1>
      <p className="mt-2 max-w-prose text-stone">Something went wrong while loading it. Nothing incorrect is shown in its place; try again in a moment, or open one of the historical tools.</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" onClick={reset} className="btn btn-primary min-h-11 px-4 py-2 text-sm">Try again</button>
        <Link href="/compare" className="btn btn-secondary min-h-11 px-4 py-2 text-sm">Compare players</Link>
        <Link href="/galaxy" className="btn btn-secondary min-h-11 px-4 py-2 text-sm">Player Map</Link>
      </div>
    </div>
  );
}

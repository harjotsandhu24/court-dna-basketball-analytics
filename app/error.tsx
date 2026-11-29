"use client";

import Link from "next/link";

/**
 * Route error boundary. Reached when a live page fails on its first-ever render (later refresh failures keep
 * serving the last good page). The historical tools never depend on the live source.
 */
export default function RouteError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="mx-auto max-w-[1400px] px-4 py-16 sm:px-6 md:px-8">
      <h1 className="font-display text-4xl text-ink">Scores are temporarily unavailable</h1>
      <p className="mt-2 max-w-prose text-stone">COURT DNA couldn&rsquo;t load current-season data just now. Nothing incorrect is shown in its place; try again in a moment.</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" onClick={reset} className="btn btn-primary min-h-11 px-4 py-2 text-sm">Try again</button>
        <Link href="/compare" className="btn btn-secondary min-h-11 px-4 py-2 text-sm">Compare players</Link>
        <Link href="/galaxy" className="btn btn-secondary min-h-11 px-4 py-2 text-sm">Player Map</Link>
      </div>
    </div>
  );
}

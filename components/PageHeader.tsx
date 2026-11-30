import type { ReactNode } from "react";

/**
 * The page masthead shared by every main page: one Anton title with an orange slash, a short line of context beside
 * it, and an optional aside (date, actions) on the right. Same rhythm everywhere; each page's own main visual follows.
 */
export default function PageHeader({ title, sub, aside, eyebrow, id }: { title: ReactNode; sub?: ReactNode; aside?: ReactNode; eyebrow?: ReactNode; id?: string }) {
  return (
    <header className="flex flex-col gap-3 pb-5 sm:pb-6 xl:flex-row xl:items-end xl:justify-between xl:gap-6">
      <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-end sm:gap-4">
        <div className="min-w-0">
          {eyebrow && <p className="mb-1 text-sm font-medium text-court-orange-bright">{eyebrow}</p>}
          <h1 id={id} className="masthead font-display sm:whitespace-nowrap text-[2.6rem] leading-[0.9] text-ink sm:text-6xl">
            {title}
            <span aria-hidden="true" className="ml-3 text-court-orange">/</span>
          </h1>
        </div>
        {sub && <p className="max-w-[17rem] pb-1 text-sm leading-snug text-stone-light">{sub}</p>}
      </div>
      {aside && <div className="flex shrink-0 flex-wrap items-center gap-2 xl:pb-1">{aside}</div>}
    </header>
  );
}

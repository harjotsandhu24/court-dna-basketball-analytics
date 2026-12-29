"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Phones (owner, Dec 16 audit approval): side-by-side courts stay side by side, and tapping one opens it at full screen
 * width so a fan can inspect it. The enlarged view is the same court component, drawn only while open. From 640px the
 * courts are already large enough and the control is not rendered (display: none, so it is also out of the tab order).
 */
export default function CourtZoom({ label, title, sub, children }: { label: string; title: string; sub?: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <>
      <span className="ix-above block">
        {children}
        <button type="button" onClick={() => setOpen(true)} aria-label={`Enlarge ${label}`} className="absolute inset-0 rounded-2xl sm:hidden" data-court-zoom>
          <span aria-hidden="true" className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full border border-[var(--line)] bg-arena-bg/85 text-ink-light">
            <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="M8.5 1.5h4v4M5.5 12.5h-4v-4M12.5 1.5 8 6M1.5 12.5 6 8" /></svg>
          </span>
        </button>
      </span>
      <dialog
        ref={ref}
        onClose={() => setOpen(false)}
        onClick={(e) => { if (e.target === ref.current) setOpen(false); }}
        className="m-auto w-[calc(100vw-1rem)] max-w-xl rounded-3xl border border-[var(--line)] bg-arena-panel p-3 text-ink backdrop:bg-black/75"
        aria-label={label}
        data-court-zoom-dialog
      >
        {open && (
          <div>
            <div className="mb-2 flex items-start justify-between gap-3">
              <p className="min-w-0 text-sm font-semibold leading-tight">{title}{sub && <span className="mt-0.5 block text-xs font-normal text-stone">{sub}</span>}</p>
              <button type="button" onClick={() => setOpen(false)} className="btn btn-secondary min-h-10 shrink-0 px-3 text-xs">Close</button>
            </div>
            {children}
          </div>
        )}
      </dialog>
    </>
  );
}

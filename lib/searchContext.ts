/**
 * What the page on screen is about, for the global player search (lib/playerViews.ts): the player a page shows, or the
 * game and its players. Set by <SearchContext> on the page, read by the search when a player is picked. Not state that
 * renders anything, so a plain module value is enough; it is cleared when the page unmounts.
 */
import type { ViewContext } from "./playerViews";

type PageContext = Pick<ViewContext, "current" | "game" | "currentCompare">;
let ctx: PageContext = {};

export function setPageContext(next: PageContext): () => void {
  ctx = next;
  return () => {
    if (ctx === next) ctx = {};
  };
}

export function pageContext(): PageContext {
  return ctx;
}

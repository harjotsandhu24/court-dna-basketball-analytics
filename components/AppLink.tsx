import NextLink from "next/link";
import type { ComponentProps } from "react";

/**
 * Next.js Link without automatic prefetching (Jan 2027, Vercel Hobby budget). By default every Link that scrolls into view
 * fetches its route ahead of time; on a DNA Daily page that was ~55 background requests per visit, about 28 of them
 * server renders of career pages and others regenerations of game and player pages, whether or not anyone clicked.
 * Navigation is unchanged (still client-side, no full reload); the next page just loads when it is clicked.
 * Pass prefetch explicitly to opt a link back in.
 */
export default function Link({ prefetch = false, ...props }: ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={prefetch} {...props} />;
}

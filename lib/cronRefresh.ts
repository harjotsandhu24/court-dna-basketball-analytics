/** Tags the refresh job marks stale (app/api/cron/refresh): current-season data and what is computed from it. */
export const REFRESH_TAGS = ["live-source", "season-shooting", "style-match"] as const;

/** Vercel cron sends `Authorization: Bearer $CRON_SECRET` when the variable is set; otherwise accept its user agent. */
export function cronAuthorized(headers: Headers, secret = process.env.CRON_SECRET): boolean {
  if (secret) return headers.get("authorization") === `Bearer ${secret}`;
  return (headers.get("user-agent") ?? "").startsWith("vercel-cron/");
}

export { publicationStamp } from "@/lib/live/sources/llimllib";

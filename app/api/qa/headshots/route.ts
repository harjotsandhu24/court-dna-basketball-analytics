import { createHash } from "crypto";

/**
 * QA only (404 in production): checks NBA headshot URLs server-side, where the CDN's bytes are readable (browsers
 * can't read them cross-origin). The CDN answers unknown ids with a generic silhouette at 200, so availability is
 * decided by comparing each image's hash with the silhouette's. Used to build public/photos/nba_headshots.json.
 */
export const dynamic = "force-dynamic";

async function probe(id: string) {
  try {
    const r = await fetch(`https://cdn.nba.com/headshots/nba/latest/260x190/${id}.png`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    const b = Buffer.from(await r.arrayBuffer());
    return { id, status: r.status, bytes: b.length, sha1: createHash("sha1").update(b).digest("hex").slice(0, 12) };
  } catch (e) {
    return { id, status: 0, bytes: 0, sha1: String((e as Error).message).slice(0, 40) };
  }
}

export async function GET(req: Request) {
  if (process.env.VERCEL_ENV === "production") return new Response("Not found", { status: 404 });
  const ids = (new URL(req.url).searchParams.get("ids") ?? "").split(",").filter((x) => /^\d{1,10}$/.test(x)).slice(0, 400);
  const out: Awaited<ReturnType<typeof probe>>[] = [];
  for (let i = 0; i < ids.length; i += 20) out.push(...(await Promise.all(ids.slice(i, i + 20).map(probe))));
  return Response.json(out);
}

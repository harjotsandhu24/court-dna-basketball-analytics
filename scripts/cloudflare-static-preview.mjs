/**
 * Cloudflare FREE compatibility prototype. Does not touch production.
 * The first stage proves hosting of the completed-season tools with no Workers.
 * LIVE features are deliberately unavailable on this prototype; do not attach
 * the production domain until all live features have a verified equivalent.
 *
 * Usage: node scripts/cloudflare-static-preview.mjs --pack-only <destination>
 *        node scripts/cloudflare-static-preview.mjs
 * Build and packing run in a throwaway copy of the checkout. Every original
 * JSON payload is preserved byte for byte. No source data is rewritten.
 */
import { cp, mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const buckets = 64;
const maxFile = 25 * 1024 * 1024;
// Keep data in small independently cached static files; no Worker, DB, or per-request CPU.
const groups = /^(?:shots\/\d{4}|shot_patterns\/(?:\d{4}|players)|career|career_basic|career_explain)$/;
const excluded = new Set(["index.json", "meta.json"]);
function bucket(name) {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  return (h >>> 0) % buckets;
}
async function files(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, e.name);
    if (e.isDirectory()) out.push(...await files(path));
    else if (e.isFile()) out.push(path);
  }
  return out.sort();
}
async function pack(publicDir) {
  const data = join(publicDir, "data");
  const originals = await files(publicDir);
  const packed = new Map();
  const remove = [];
  for (const path of originals) {
    const name = relative(data, path).split(sep).join("/");
    const slash = name.lastIndexOf("/");
    const group = name.slice(0, slash);
    const key = name.slice(slash + 1);
    if (!groups.test(group) || !key.endsWith(".json") || excluded.has(key)) continue;
    const target = join(data, "_packed_v1", group, bucket(key) + ".json");
    if (!packed.has(target)) packed.set(target, Object.create(null));
    const raw = await readFile(path, "utf8");
    JSON.parse(raw); // reject invalid input
    packed.get(target)[key] = raw;
    remove.push({ path, target, key });
  }
  let largest = 0;
  for (const [path, values] of packed) {
    await mkdir(dirname(path), { recursive: true });
    const bytes = Buffer.from(JSON.stringify(values));
    largest = Math.max(largest, bytes.length);
    assert.ok(bytes.length < maxFile, "Cloudflare file limit: " + path);
    await writeFile(path, bytes);
    const roundtrip = JSON.parse(await readFile(path, "utf8"));
    for (const key of Object.keys(values)) assert.equal(roundtrip[key], values[key]);
  }
  // Verify all originals, not merely sample players or parsed approximations.
  let verified = 0;
  for (const { path, target, key } of remove) {
    assert.equal(packed.get(target)[key], await readFile(path, "utf8"));
    verified++;
  }
  assert.equal(verified, remove.length);
  for (const { path } of remove) await rm(path);
  const after = await files(publicDir);
  console.log(JSON.stringify({ originalFiles: originals.length, preservedPayloads: verified,
    packedFiles: packed.size, finalPublicFiles: after.length, largestPackedBytes: largest }, null, 2));
  return after.length;
}

// A fetch-compatible adapter. Non-packed requests are unchanged, including
// the original HTTP/network error path and per-player caches.
const adapter = `export async function fetchPackedData(path: string, init?: RequestInit): Promise<Response> {
  const m = /^\\/data\\/(shots\\/\\d{4}|shot_patterns\\/(?:\\d{4}|players)|career|career_basic|career_explain)\\/([^/]+\\.json)$/.exec(path);
  if (!m || m[2] === "index.json" || m[2] === "meta.json") return fetch(path, init);
  const [, group, name] = m;
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  const res = await fetch("/data/_packed_v1/" + group + "/" + ((h >>> 0) % 64) + ".json", init);
  if (!res.ok) return res;
  const payload: Record<string, string> = await res.json();
  return Object.hasOwn(payload, name)
    ? new Response(payload[name], { status: 200, headers: { "Content-Type": "application/json" } })
    : new Response(null, { status: 404 });
}
`;

async function replace(dir, path, from, to) {
  const file = join(dir, path);
  const old = await readFile(file, "utf8");
  assert.equal(old.split(from).length, 2, "Expected exactly one match in " + path);
  await writeFile(file, old.replace(from, () => to));
}
async function addImport(dir, path, text) {
  const file = join(dir, path);
  const old = await readFile(file, "utf8");
  // Keep "use client" as the first statement when present.
  const mark = old.startsWith('"use client";') ? '"use client";' : "";
  await writeFile(file, mark + "\n" + text + "\n" + old.slice(mark.length));
}
async function checkBudget(dir) {
  const entries = await files(dir);
  assert.ok(entries.length <= 20000, "Cloudflare Free file count exceeded: " + entries.length);
  for (const path of entries) assert.ok((await stat(path)).size < maxFile, "Cloudflare file limit: " + path);
  console.log("Static deployment: " + entries.length + " files; all below 25 MiB.");
}
if (process.argv[2] === "--pack-only") {
  const destination = resolve(process.argv[3] || join(root, "cloudflare-packed-preview"));
  if (destination === join(root, "public")) throw new Error("Use a separate destination");
  await cp(join(root, "public"), destination, { recursive: true, force: false, errorOnExist: true });
  await pack(destination);
  await checkBudget(destination);
} else {
  const work = await mkdtemp(join(tmpdir(), "courtdna-cloudflare-"));
  try {
    for (const dir of ["app", "components", "lib", "public", "data"]) await cp(join(root, dir), join(work, dir), { recursive: true });
    for (const file of ["package.json", "package-lock.json", "tsconfig.json", "next.config.ts", "next-env.d.ts", "postcss.config.mjs"]) {
      await cp(join(root, file), join(work, file));
    }
    // Link the already-installed dependencies. Next works in the staging
    // directory, leaving the main checkout and its build output untouched.
    const { symlink } = await import("node:fs/promises");
    await symlink(join(root, "node_modules"), join(work, "node_modules"), "dir");
    await writeFile(join(work, "lib/packedData.ts"), adapter);
    for (const [file, from, to] of [
      ["lib/dataLoader.ts", "res = await fetch(path);", "res = await fetchPackedData(path);"],
      ["lib/shotLocations.ts", "const res = await fetch(`/data/shots/", "const res = await fetchPackedData(`/data/shots/"],
      ["lib/shotPatternsData.ts", "const p = fetch(url)", "const p = fetchPackedData(url)"],
    ]) {
      await addImport(work, file, 'import { fetchPackedData } from "./packedData";');
      await replace(work, file, from, to);
    }
    // Next static route shells cannot enumerate 12k profiles with Cloudflare's
    // file cap. Keep original client pages, loading the id from the real URL.
    // Dynamic live pages are excluded at this stage (preview only).
    for (const dir of ["app/api", "app/daily", "app/game", "app/players", "app/compare/current", "app/qa"]) {
      await rm(join(work, dir), { recursive: true, force: true });
    }
    await replace(work, "next.config.ts", "const nextConfig: NextConfig = {", 'const nextConfig: NextConfig = {\n  output: "export", trailingSlash: true, images: { unoptimized: true },');
    await replace(work, "app/page.tsx", "export const revalidate = 3600;", "export const revalidate = false;");
    // Use actual pathname after hydration; useState keeps SSR and the first
    // browser render identical. Existing route validation still runs.
    await writeFile(join(work, "lib/staticRouteParams.ts"), `"use client";
import { use, useEffect, useState } from "react";
export function useStaticRouteParams<T extends {playerId: string; season?: string}>(params: Promise<T>): T {
  const initial = use(params);
  const [actual, setActual] = useState(initial);
  useEffect(() => {
    const parts = window.location.pathname.split("/").filter(Boolean);
    const playerId = parts[1] || "";
    setActual({ ...initial, playerId, ...(initial.season !== undefined ? { season: parts[2] || "" } : {}) });
  }, [initial]);
  return actual;
}
`);
    for (const [folder, params] of [
      ["career/[playerId]", '{ playerId: "static-shell" }'],
      ["player/[playerId]/[season]", '{ playerId: "static-shell", season: "2000" }'],
    ]) {
      await rm(join(work, "app", folder, "opengraph-image.tsx"));
      await replace(work, "app/" + folder + "/layout.tsx", "export const dynamicParams = true;", "export const dynamicParams = false;");
      await replace(work, "app/" + folder + "/layout.tsx", "return [];", "return [" + params + "];");
      const file = "app/" + folder + "/page.tsx";
      await addImport(work, file, 'import { useStaticRouteParams } from "@/lib/staticRouteParams";');
      await replace(work, file, " use(params);", " useStaticRouteParams(params);");
      // The existing use() import is not needed in this isolated preview.
      if (folder.startsWith("career")) await replace(work, file, "import { use, useEffect, useState }", "import { useEffect, useState }");
      else await replace(work, file, 'import { use } from "react";\n', "");
    }
    // Dynamic paths require document navigation, rather than an RSC fetch for
    // a concrete path that was never exported. Static paths keep Next Link.
    await replace(work, "components/AppLink.tsx",
      "return <NextLink prefetch={prefetch} {...props} />;",
      `const href = typeof props.href === "string" ? props.href : null;
  if (href && /^\\/(career|player)\\//.test(href)) {
    const { href: _href, replace: _replace, scroll: _scroll, shallow: _shallow, locale: _locale,
      passHref: _passHref, legacyBehavior: _legacyBehavior, onNavigate: _onNavigate, ...rest } = props;
    return <a href={href} {...rest} />;
  }
  return <NextLink prefetch={prefetch} {...props} />;`);
    await replace(work, "components/career/CareerIndex.tsx", "router.push(`/career/\${p.id}`)", "window.location.assign(`/career/\${p.id}`)");
    await replace(work, "app/player/[playerId]/[season]/page.tsx", "router.push(`/player/\${record.player_id}/\${e.target.value}`)", "window.location.assign(`/player/\${record.player_id}/\${e.target.value}`)");
    await replace(work, "components/SearchBar.tsx", "router.push(t.href);", 'if (/^\\/(career|player)\\//.test(t.href)) window.location.assign(t.href); else router.push(t.href);');
    // Original public data is retained throughout the Next build for server imports.
    const built = spawnSync(process.execPath, [join(root, "node_modules/next/dist/bin/next"), "build"], {
      cwd: work, env: { ...process.env, LIVE_DATA_PROVIDER: "off", NEXT_TELEMETRY_DISABLED: "1" }, stdio: "inherit",
    });
    if (built.status !== 0) throw new Error("Next export did not pass");
    const out = join(work, "out");
    await pack(out);
    await writeFile(join(out, "_redirects"), "/career/:id /career/static-shell/index.html 200\n/player/:id/:season /player/static-shell/2000/index.html 200\n");
    await writeFile(join(out, "_headers"), "/*\n  X-Robots-Tag: noindex, nofollow\n");
    await checkBudget(out);
    const destination = join(root, "cloudflare-out");
    await rm(destination, { recursive: true, force: true });
    await cp(out, destination, { recursive: true });
    console.log("Historical-only static prototype ready: " + destination);
  } finally { await rm(work, { recursive: true, force: true }); }
}

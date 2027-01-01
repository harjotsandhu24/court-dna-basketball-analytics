# Running COURT DNA within Vercel's free Hobby plan (Jan 2027)

Vercel paused the team on Dec 31, 2026 after a two-day spike that came almost entirely from scrapers. It was
unblocked on Jan 1, 2027 with Vercel's free one-time grace period. Usage limits are raised 3× for 30 days, but
monitoring always compares against the original Hobby limits. Details and regression tests: `docs/qa/ISSUES.md`
rows 165–167.

## Targets (original Hobby limits, with 20% headroom)

| Resource | Hobby limit | Target |
|---|---|---|
| CDN requests | 1M / 30 days | < 800K |
| Active CPU | 4 h | < 3 h |
| ISR writes | 200K | < 150K |
| Fast Origin Transfer | 10 GB | < 8 GB |

## What is in place

**Code** (commits `9d9783efc`, `f0e5086e9`, `cb7a377c7`):
- Links don't prefetch automatically (`components/AppLink.tsx`).
- Career and player pages are rendered once per address.
- Home-page showcases load their data only as the reader scrolls near them.
- `robots.txt` keeps AI and SEO crawlers out, and keeps all crawlers off APIs, query strings and past seasons' game and date pages.
- Live pages rebuild only when the data source publishes (`lib/live/refreshTag.ts`). Completed seasons stay cached.

**Refresh triggers:**
- GitHub Actions runs `.github/workflows/refresh-check.yml` every 15 minutes. It calls `/api/cron/refresh?check=1`, which rebuilds pages only when the source has published. The answer is cached at the CDN for 4 minutes, and any other query string gets a 400.
- Vercel cron (`vercel.json`) calls `/api/cron/refresh` daily at 13:15 UTC as an unconditional backstop.

**Vercel Firewall** (dashboard; free on Hobby; changes apply without a deployment). Rules run top to bottom:
1. **Challenge scraper fingerprints**, which matches either:
   - a user agent containing `Chrome/145.0.0.0`, or
   - JA4 `t13d1517h2_8daaf6152771_cb7bf5808d99` with a user agent containing `X11; Linux x86_64`.
2. **Rate limit exempt endpoints**: `/api/daily/featured` and `/api/cron/refresh`, 20 requests per 60 s per IP, answered with 429.
3. **Allow portfolio feed and refresh check**: bypass for the same two paths, so the portfolio thumbnail, the Cloudflare build and GitHub Actions aren't challenged.
4. **Managed rules**:
   - Bot Protection is set to Challenge (verified search engines pass).
   - AI Crawlers are set to Deny.

Requests that are denied, challenged or rate-limited don't count toward CDN requests or transfer.

## Rollback

- **Code:**
  - Vercel dashboard → Deployments → the previous production deployment → Promote (instant, no build).
  - Or revert a commit on `main`:
    - `cb7a377c7`: refresh-check caching.
    - `f0e5086e9`: refresh on publish.
    - `9d9783efc`: prefetch, caching and robots.
- **Firewall:** Firewall → Audit Log → Restore on any earlier published version (#1 is the original three rules).
- **Refresh schedule:** disable the "Refresh check" workflow in GitHub Actions. The daily Vercel cron keeps pages current each morning.

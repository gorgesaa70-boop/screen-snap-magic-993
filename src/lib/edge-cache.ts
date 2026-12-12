/**
 * Edge copy of public pages (audit 2026-12-12: real visitors waited ~1.6s for the first byte because every visit
 * rendered the page and queried the database). Public pages render the same for everyone — the visitor's session
 * lives in the browser, not in cookies — so the HTML of a public page is kept in the server's memory (MemoryPages;
 * Cloudflare's Cache API isn't available on this hosting) and served straight away; a copy older than FRESH_MS is
 * served once more while a fresh one is rendered in the background (stale-while-revalidate).
 *
 * Never kept: anything but GET HTML 200, pages that set cookies, noindex pages (a listing not approved yet must not
 * stick as «غير متاح»), dashboards / sign-in / API paths. The key includes the build id, so a new Publish never
 * serves HTML that points at the previous build's files.
 */

/** A copy younger than this is served as is. */
export const FRESH_MS = 60_000;
/** A copy older than this is not used at all. */
export const MAX_STALE_MS = 24 * 60 * 60_000;

/** Signed-in areas, sign-in pages and machine endpoints: always rendered. */
const PRIVATE_PREFIXES = [
  "/api/", "/_serverFn", "/__", "/auth", "/reset-password", "/sitemap", "/admin", "/dashboard", "/account", "/commissions",
  "/deals", "/favorites", "/inquiries", "/investments/new", "/investor", "/join", "/leads", "/messages", "/my-", "/notifications",
  "/pending", "/reports", "/tasks", "/delete-account", "/demo",
];

/** Ad / share tags that never change the page: dropped from the key so every ad click shares one copy. */
const TRACKING_PARAM = /^(utm_[a-z]+|fbclid|gclid|gbraid|wbraid|ttclid|msclkid|igshid|mc_eid|_ga)$/i;

export function isCacheablePath(pathname: string): boolean {
  if (/\.[a-z0-9]{2,5}$/i.test(pathname)) return false; // files (robots.txt, images…) are not pages
  return !PRIVATE_PREFIXES.some((p) => pathname === p.replace(/\/$/, "") || pathname.startsWith(p));
}

/** Whether a request may be answered from (and stored into) the edge copy. */
export function isCacheableRequest(request: Request): boolean {
  if (request.method !== "GET") return false;
  if (request.headers.has("authorization")) return false;
  // Server functions and data requests ask for JSON; a page load asks for HTML.
  const accept = request.headers.get("accept") ?? "";
  if (accept && !accept.includes("text/html") && !accept.includes("*/*")) return false;
  return isCacheablePath(new URL(request.url).pathname);
}

/** The copy's address: build id + path + the query without tracking tags (sorted). */
export function cacheKey(requestUrl: string, buildId: string): string {
  const url = new URL(requestUrl);
  const params = [...url.searchParams.entries()].filter(([k]) => !TRACKING_PARAM.test(k)).sort(([a], [b]) => a.localeCompare(b));
  const query = new URLSearchParams(params).toString();
  return `${url.origin}/__va-edge/${encodeURIComponent(buildId)}${url.pathname}${query ? `?${query}` : ""}`;
}

/** Why a rendered page may not be kept, or null when it may (shown in x-va-cache-why). */
export function cacheBlocker(status: number, headers: Headers, body: string): string | null {
  if (status !== 200) return `status-${status}`;
  if (!(headers.get("content-type") ?? "").includes("text/html")) return "not-html";
  if (headers.has("set-cookie")) return "set-cookie";
  if (/no-store|private/i.test(headers.get("cache-control") ?? "")) return "cache-control";
  if (/noindex/i.test(headers.get("x-robots-tag") ?? "")) return "noindex-header";
  if (/<meta[^>]+name="robots"[^>]+noindex/i.test(body)) return "noindex";
  return null;
}

/** Whether a rendered page may be kept. */
export function isCacheableResponse(status: number, headers: Headers, body: string): boolean {
  return cacheBlocker(status, headers, body) === null;
}

/** A kept page. */
export type PageCopy = { body: string; headers: [string, string][]; at: number };

/**
 * Copies kept in the server's own memory: works even where the platform's edge cache does nothing (it did on the
 * live site: every request was a MISS). Each server instance has its own; the oldest-used go first past the limits.
 */
export class MemoryPages {
  private map = new Map<string, PageCopy>();
  private bytes = 0;
  constructor(private maxEntries = 150, private maxBytes = 30 * 1024 * 1024) {}

  get(key: string): PageCopy | undefined {
    const copy = this.map.get(key);
    if (copy) { this.map.delete(key); this.map.set(key, copy); } // most recently used goes last
    return copy;
  }

  set(key: string, copy: PageCopy): void {
    this.delete(key);
    if (copy.body.length > this.maxBytes / 4) return;
    this.map.set(key, copy);
    this.bytes += copy.body.length;
    while (this.map.size > this.maxEntries || this.bytes > this.maxBytes) {
      const oldest = this.map.keys().next().value as string;
      this.delete(oldest);
    }
  }

  delete(key: string): void {
    const copy = this.map.get(key);
    if (!copy) return;
    this.bytes -= copy.body.length;
    this.map.delete(key);
  }

  get size() { return this.map.size; }
}

/** fresh | stale (serve and refresh) | expired (don't use). */
export function copyState(storedAt: number, now = Date.now()): "fresh" | "stale" | "expired" {
  const age = now - storedAt;
  if (!Number.isFinite(age) || age < 0 || age > MAX_STALE_MS) return "expired";
  return age <= FRESH_MS ? "fresh" : "stale";
}

/**
 * Who may show the site inside a frame: the site itself and the Lovable editor (its preview). Blocks clickjacking
 * (another site loading valueaqar.com invisibly under its own buttons).
 */
export const FRAME_ANCESTORS = "frame-ancestors 'self' https://lovable.dev https://*.lovable.dev https://*.lovable.app https://*.lovableproject.com";

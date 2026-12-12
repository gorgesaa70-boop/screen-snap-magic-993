import { describe, expect, it } from "vitest";
import { cacheBlocker, cacheKey, copyState, FRESH_MS, isCacheablePath, isCacheableRequest, isCacheableResponse, MAX_STALE_MS, MemoryPages, type PageCopy } from "@/lib/edge-cache";
import { isUuid } from "@/lib/utils";

const html = (extra: Record<string, string> = {}) => new Headers({ "content-type": "text/html; charset=utf-8", ...extra });
const get = (url: string, headers: Record<string, string> = { accept: "text/html,application/xhtml+xml" }) => new Request(url, { headers });

describe("edge copies of public pages", () => {
  it("keeps public pages, never dashboards, sign-in or API", () => {
    for (const p of ["/", "/properties/062b2ef2-b7a4-45eb-9af8-c7e48bfef8bd", "/malls", "/real-estate/apartments-for-sale-new-borg-el-arab", "/brokers/b-1234"]) {
      expect(isCacheablePath(p), p).toBe(true);
    }
    for (const p of ["/admin", "/dashboard", "/account", "/auth", "/api/public/feed/properties", "/_serverFn/abc", "/my-listings", "/leads/1", "/sitemap.xml", "/robots.txt", "/investments/new", "/notifications"]) {
      expect(isCacheablePath(p), p).toBe(false);
    }
  });

  it("only GET page loads without credentials", () => {
    expect(isCacheableRequest(get("https://valueaqar.com/malls"))).toBe(true);
    expect(isCacheableRequest(new Request("https://valueaqar.com/malls", { method: "POST" }))).toBe(false);
    expect(isCacheableRequest(get("https://valueaqar.com/malls", { accept: "text/html", authorization: "Bearer x" }))).toBe(false);
    expect(isCacheableRequest(get("https://valueaqar.com/malls", { accept: "application/json" }))).toBe(false);
  });

  it("one copy per build and page; ad tags don't split it", () => {
    const a = cacheKey("https://valueaqar.com/malls?utm_source=fb&fbclid=xyz", "b1");
    expect(a).toBe(cacheKey("https://valueaqar.com/malls", "b1"));
    expect(a).not.toBe(cacheKey("https://valueaqar.com/malls", "b2"));
    expect(cacheKey("https://valueaqar.com/?b=2&a=1", "b1")).toBe(cacheKey("https://valueaqar.com/?a=1&b=2&gclid=q", "b1"));
    expect(cacheKey("https://valueaqar.com/?a=1", "b1")).not.toBe(cacheKey("https://valueaqar.com/?a=2", "b1"));
  });

  it("never keeps errors, cookies or noindex pages", () => {
    expect(isCacheableResponse(200, html(), "<html>ok</html>")).toBe(true);
    expect(isCacheableResponse(503, html(), "")).toBe(false);
    expect(isCacheableResponse(200, new Headers({ "content-type": "application/json" }), "{}")).toBe(false);
    expect(isCacheableResponse(200, html({ "set-cookie": "a=1" }), "")).toBe(false);
    expect(isCacheableResponse(200, html({ "cache-control": "no-store" }), "")).toBe(false);
    expect(isCacheableResponse(200, html({ "x-robots-tag": "noindex" }), "")).toBe(false);
    expect(isCacheableResponse(200, html(), '<meta name="robots" content="noindex, follow"/>')).toBe(false);
  });

  it("fresh, then stale (served while refreshing), then unused", () => {
    const now = 10 * MAX_STALE_MS;
    expect(copyState(now - 1000, now)).toBe("fresh");
    expect(copyState(now - FRESH_MS - 1, now)).toBe("stale");
    expect(copyState(now - MAX_STALE_MS - 1, now)).toBe("expired");
    expect(copyState(Number.NaN, now)).toBe("expired");
  });
});

describe("isUuid (links with a broken id are «not found», not a server error)", () => {
  it("accepts row ids only", () => {
    expect(isUuid("062b2ef2-b7a4-45eb-9af8-c7e48bfef8bd")).toBe(true);
    expect(isUuid("062B2EF2-B7A4-45EB-9AF8-C7E48BFEF8BD")).toBe(true);
    expect(isUuid("not-a-uuid")).toBe(false);
    expect(isUuid("062b2ef2")).toBe(false);
    expect(isUuid("")).toBe(false);
  });
});

describe("copies in the server's memory", () => {
  const copy = (body: string, at = 1): PageCopy => ({ body, headers: [["content-type", "text/html"]], at });

  it("keeps, replaces and forgets copies", () => {
    const m = new MemoryPages(3, 1000);
    m.set("a", copy("x"));
    expect(m.get("a")?.body).toBe("x");
    m.set("a", copy("y"));
    expect(m.get("a")?.body).toBe("y");
    expect(m.size).toBe(1);
    m.delete("a");
    expect(m.get("a")).toBeUndefined();
  });

  it("drops the least recently used past the limits", () => {
    const m = new MemoryPages(2, 1000);
    m.set("a", copy("1"));
    m.set("b", copy("2"));
    m.get("a"); // a is now the most recent
    m.set("c", copy("3"));
    expect(m.get("b")).toBeUndefined();
    expect(m.get("a")?.body).toBe("1");
    const small = new MemoryPages(10, 100);
    small.set("big", copy("z".repeat(60))); // over a quarter of the budget: not kept
    expect(small.get("big")).toBeUndefined();
    small.set("p", copy("z".repeat(20)));
    small.set("q", copy("z".repeat(20)));
    expect(small.size).toBe(2);
  });

  it("says why a page wasn't kept", () => {
    expect(cacheBlocker(200, html(), "ok")).toBeNull();
    expect(cacheBlocker(200, html({ "set-cookie": "a=1" }), "ok")).toBe("set-cookie");
    expect(cacheBlocker(503, html(), "")).toBe("status-503");
    expect(cacheBlocker(200, html(), '<meta name="robots" content="noindex"/>')).toBe("noindex");
  });
});

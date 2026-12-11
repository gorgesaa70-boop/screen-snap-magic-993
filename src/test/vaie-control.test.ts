import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Property } from "@/components/site/data";
import { explainOne, scoreOne, type Profile } from "@/lib/vaie-rank";

const rpc = vi.fn((..._args: unknown[]) => Promise.resolve({ data: 1, error: null }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a), from: () => ({ headers: new Headers() }) } }));
const ID = "11111111-2222-4333-8444-555555555555";
const sent = () => rpc.mock.calls.filter((c) => c[0] === "track_events").flatMap((c) => (c[1] as { _events: { e: string; v?: Record<string, string> }[] })._events);

describe("strip source on a view (release 68)", () => {
  beforeEach(() => { vi.resetModules(); rpc.mockClear(); localStorage.clear(); });

  it("a unit opened from a strip carries it once; the next open is plain", async () => {
    vi.useFakeTimers();
    const m = await import("@/lib/vaie");
    m.markSource([ID, null], "for_you");
    m.trackItem("view", "property", ID);
    vi.advanceTimersByTime(31_000);
    m.trackItem("view", "property", ID);
    vi.advanceTimersByTime(5000);
    vi.useRealTimers();
    expect(sent().map((r) => r.v ?? null)).toEqual([{ src: "for_you" }, null]);
  });

  it("an old click (over 2 minutes) is not counted, and only views carry it", async () => {
    vi.useFakeTimers();
    const m = await import("@/lib/vaie");
    m.markSource([ID], "similar");
    m.trackItem("save", "property", ID);
    vi.advanceTimersByTime(130_000);
    m.trackItem("view", "property", ID);
    vi.advanceTimersByTime(5000);
    vi.useRealTimers();
    expect(sent().every((r) => !r.v)).toBe(true);
  });
});

describe("«ليه ظهر؟» breakdown", () => {
  const p: Property = { id: ID, title: "x", description: null, image: "", images: ["a", "b", "c"], price: 2_000_000, type: "شقة", city: "برج العرب الجديدة",
    area: "الحي الأول", size: 120, status: "بيع", updated: "2026-12-10T00:00:00Z", isDemo: false, featured: false, brokerId: null };
  const prof: Profile = { types: { "شقة": 100 }, areas: { "الحي الأول": 100 }, purposes: { "بيع": 100 }, finishing: {}, pay: {}, kinds: { property: 100 },
    price_low: 1_800_000, price_high: 2_600_000, stage: "interested", recent: [], events_30d: 9 };
  it("gives each part and the same score the visitor sees", () => {
    const ctx = { now: new Date("2026-12-12T10:00:00Z").getTime(), weights: { price: 40 } };
    const b = explainOne(p, prof, [p], ctx);
    expect(b.parts.area).toBe(1);
    expect(b.parts.price).toBe(1);
    expect(b.weights.price).toBe(40);
    expect(b.score).toBe(scoreOne(p, prof, [], ctx).score);
  });
});

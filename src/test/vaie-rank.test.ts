import { describe, expect, it } from "vitest";
import type { Property } from "@/components/site/data";
import { continueExploring, diversify, hasSignal, mergeWeights, popularIn, priceFit, rankForYou, rankResults, scoreOne, sectionOrder, similarTo, type Profile } from "@/lib/vaie-rank";
import { parseQuery } from "@/lib/query-parse";

const NOW = new Date("2026-12-12T10:00:00Z").getTime();
let n = 0;
const P = (o: Partial<Property>): Property => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`, title: "x", description: null, image: "", images: ["a", "b", "c", "d"],
  price: 2_000_000, type: "شقة", city: "برج العرب الجديدة", area: "الحي الأول", size: 120, status: "بيع",
  updated: "2026-12-10T00:00:00Z", isDemo: false, featured: false, brokerId: null, ...o,
});
const prof = (o: Partial<Profile> = {}): Profile => ({
  types: { "شقة": 100, "أرض": 20 }, areas: { "الحي الأول": 100, "الحي الثالث": 40 }, purposes: { "بيع": 100 },
  finishing: {}, pay: { installment: 100 }, kinds: { property: 100, compound_unit: 50 },
  price_low: 1_800_000, price_high: 2_600_000, stage: "interested", recent: [], events_30d: 12, ...o,
});

describe("scoring", () => {
  it("a matching apartment beats land in another area outside the budget", () => {
    const good = P({ installments: { method: "installment" } });
    const bad = P({ type: "أرض", area: "الحي الثامن", price: 9_000_000, updated: "2026-08-01T00:00:00Z" });
    const a = scoreOne(good, prof(), [], { now: NOW }), b = scoreOne(bad, prof(), [], { now: NOW });
    expect(a.score).toBeGreaterThan(70);
    expect(b.score).toBeLessThan(35);
    expect(a.reasons).toContain("في منطقة بتدوّر فيها");
  });
  it("budget fit is 1 inside the band and falls off outside", () => {
    expect(priceFit(2_000_000, 1_800_000, 2_600_000)).toBe(1);
    expect(priceFit(4_000_000, 1_800_000, 2_600_000)).toBeLessThan(0.5);
    expect(priceFit(2_000_000, null, null)).toBe(0.5);
  });
  it("weights from the settings are used, bad values ignored", () => {
    expect(mergeWeights({ price: 50, area: -3, type: Number.NaN })).toMatchObject({ price: 50, area: 15, type: 15 });
  });
  it("a reserved unit drops", () => {
    const a = scoreOne(P({}), prof(), [], { now: NOW }).score;
    const r = scoreOne(P({ availability: "reserved" }), prof(), [], { now: NOW }).score;
    expect(r).toBeLessThan(a);
  });
  it("needs a few events before personalising", () => {
    expect(hasSignal(prof({ events_30d: 1 }))).toBe(false);
    expect(hasSignal(prof())).toBe(true);
    expect(hasSignal(null)).toBe(false);
  });
});

describe("for you", () => {
  it("skips sold, demo and already-opened units, and keeps to good matches", () => {
    const opened = P({});
    const list = [opened, P({ availability: "sold" }), P({ isDemo: true }), P({}), P({ type: "أرض", area: "الحي الثامن", price: 9e6, updated: "2026-01-01" })];
    const out = rankForYou(list, prof({ recent: [{ k: "property", id: opened.id }] }), { now: NOW });
    expect(out.map((s) => s.p.id)).toEqual([list[3]!.id]);
  });
  it("one compound can't fill the strip", () => {
    const units = Array.from({ length: 5 }, () => P({ kind: "compound", parentId: "c1" }));
    const out = rankForYou([...units, P({})], prof(), { now: NOW });
    expect(out.filter((s) => s.p.parentId === "c1")).toHaveLength(2);
  });
  it("kinds take turns: never three of the same kind in a row when there is another", () => {
    const list = [P({}), P({}), P({}), P({ type: "أرض" })].map((p) => ({ p, score: 90, reasons: [] }));
    expect(diversify(list).map((s) => s.p.type)).toEqual(["شقة", "شقة", "أرض", "شقة"]);
  });
  it("continue exploring keeps the visitor's order and drops sold units", () => {
    const a = P({}), b = P({ availability: "sold" }), c = P({});
    expect(continueExploring([a, b, c], prof({ recent: [{ k: "property", id: c.id }, { k: "property", id: b.id }, { k: "property", id: a.id }] })).map((p) => p.id)).toEqual([c.id, a.id]);
  });
});

describe("popular, results, similar, sections", () => {
  it("popular in the visitor's area when there are enough, else everywhere", () => {
    const l = [P({}), P({}), P({}), P({ area: "الحي الخامس" })];
    const pop = Object.fromEntries(l.map((p, i) => [p.id, (i + 1) / 4]));
    expect(popularIn(l, pop, prof()).area).toBe("الحي الأول");
    expect(popularIn(l, pop, prof({ areas: { "الحي الخامس": 100 } })).area).toBeNull();
  });
  it("search results: the visitor's best fit first", () => {
    const far = P({ area: "الحي الثامن", price: 5e6 }), near = P({});
    expect(rankResults([far, near], prof(), { now: NOW })[0]!.id).toBe(near.id);
  });
  it("similar: same type and price band first, other purposes and far prices out, units included", () => {
    const base = P({});
    const unit = P({ kind: "compound", parentId: "c9", price: 2_100_000 });
    const rent = P({ status: "إيجار" });
    const pricey = P({ price: 8e6 });
    const land = P({ type: "أرض" });
    const out = similarTo(base, [base, unit, rent, pricey, land], ["شقة", "فيلا"], null);
    expect(out.map((p) => p.id)).toEqual([unit.id]);
  });
  it("home sections follow the visitor's interests", () => {
    const secs = [{ id: "malls" as const, kind: "mall" }, { id: "rent" as const, purpose: "إيجار" }, { id: "invest" as const, kind: "opportunity" }];
    expect(sectionOrder(secs, null)).toEqual(["malls", "rent", "invest"]);
    expect(sectionOrder(secs, prof({ purposes: { "إيجار": 100 }, kinds: { opportunity: 60 } }))).toEqual(["rent", "invest", "malls"]);
  });
});

describe("text search without AI", () => {
  const C = { "برج العرب الجديدة": ["الحي الأول", "الحي الثالث"], "الساحل الشمالي": ["رأس الحكمة"], "كينج مريوط": [] };
  it("apartment, district, rooms, installments, budget", () => {
    const r = parseQuery("عايز شقة في الحي التالت ٣ أوض بالتقسيط تحت 2 مليون", C);
    expect(r.filters).toMatchObject({ type: "شقة", city: "برج العرب الجديدة", area: "الحي الثالث", rooms: "3", pay: "installment", status: "بيع", max: "2000000" });
  });
  it("rent, place name, price range, finishing", () => {
    const r = parseQuery("شاليه ايجار راس الحكمة متشطب من 10 الف ل 20 الف", C);
    expect(r.filters).toMatchObject({ type: "شاليه", status: "إيجار", city: "الساحل الشمالي", area: "رأس الحكمة", finishing: "full", min: "10000", max: "20000" });
  });
  it("size, and says what it can't filter on", () => {
    const r = parseQuery("شقة 150 متر قريبة من الخدمات فيو بحر", C);
    expect(r.unknown).toEqual(["القرب من الخدمات", "الإطلالة"]);
    expect(r.filters).toMatchObject({ type: "شقة", minSize: "131", maxSize: "169" });
    expect(parseQuery("ارض فوق 300 متر", C).filters).toMatchObject({ type: "أرض", minSize: "300" });
  });
  it("a bare number is not a price; nothing understood → empty", () => {
    expect(parseQuery("2", C).filters).toEqual({});
    expect(parseQuery("مرحبا", C).understood).toEqual([]);
  });
});

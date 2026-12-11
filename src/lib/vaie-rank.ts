/**
 * Value Aqar Intelligence Engine, phase 2: scoring and ordering, all in the visitor's browser on top of the cached
 * search feed (no database work per visitor). Pure functions only — tested in src/test/vaie-rank.test.ts.
 *
 * Score (0–100) = weighted mix of: interest match, budget fit, area, type + purpose, past behaviour, listing quality
 * + popularity, freshness. Weights come from app_settings.vaie_weights (admin-editable later), defaults below.
 * Business rules: sold / demo units are never suggested, commission never counts, paid "featured" is shown as such
 * and is not boosted here, one place (compound / project / mall) can't fill the strip, kinds take turns.
 */
import type { Property } from "@/components/site/data";
import { bucketOf } from "@/components/site/mix";
import { canonicalType } from "@/components/site/search";

export type Weights = { interest: number; price: number; area: number; type: number; behavior: number; quality: number; fresh: number };
export const DEFAULT_WEIGHTS: Weights = { interest: 25, price: 20, area: 15, type: 15, behavior: 10, quality: 10, fresh: 5 };

export type Profile = {
  types: Record<string, number>; areas: Record<string, number>; purposes: Record<string, number>;
  finishing: Record<string, number>; pay: Record<string, number>; kinds: Record<string, number>;
  price_low: number | null; price_high: number | null;
  stage: "browsing" | "exploring" | "interested" | "comparing" | "ready";
  recent: { k: string; id: string }[];
  events_30d: number;
};

/** popularity: item id → 0..1 (views and contacts of the last 2 weeks, relative to the most popular). */
export type Context = { weights?: Partial<Weights> | null; popularity?: Record<string, number>; now?: number };
export type Scored = { p: Property; score: number; reasons: string[] };

const DAY = 86_400_000;
const pct = (m: Record<string, number> | undefined, k: string | undefined) => (k && m ? (m[k] ?? 0) / 100 : 0);

/** The engine's kind for a card (the database records units by their own kind). */
export function itemKindOf(p: Property): "property" | "compound_unit" | "project_unit" {
  return p.kind === "compound" ? "compound_unit" : p.kind === "project" ? "project_unit" : "property";
}

/** True when a profile has enough to personalise (a couple of views is not enough to reorder anything). */
export function hasSignal(prof: Profile | null | undefined): prof is Profile {
  if (!prof) return false;
  const any = (m: Record<string, number>) => Object.keys(m ?? {}).length > 0;
  return (prof.events_30d ?? 0) >= 3 && (any(prof.types) || any(prof.areas));
}

export function mergeWeights(w?: Partial<Weights> | null): Weights {
  const out = { ...DEFAULT_WEIGHTS };
  for (const k of Object.keys(out) as (keyof Weights)[]) {
    const v = w?.[k];
    if (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 100) out[k] = v;
  }
  return out;
}

/** 1 inside the budget band, falling to 0 at twice as far out; 0.5 when the visitor's budget is unknown. */
export function priceFit(price: number, low: number | null, high: number | null): number {
  if (!price || (!low && !high)) return 0.5;
  const lo = low ?? 0, hi = high ?? Infinity;
  if (price >= lo * 0.9 && price <= hi * 1.1) return 1;
  const off = price < lo ? (lo - price) / lo : (price - hi) / hi;
  return Math.max(0, 1 - off);
}

function quality(p: Property, pop: number): number {
  const photos = Math.min((p.images?.length ?? 0) / 4, 1);
  const extras = (p.video ? 0.3 : 0) + (p.verified ? 0.4 : 0) + (p.highlight ? 0.3 : 0);
  return 0.5 * Math.min(0.6 * photos + extras, 1) + 0.5 * pop;
}

function freshness(p: Property, now: number): number {
  const age = (now - new Date(p.updated).getTime()) / DAY;
  if (!Number.isFinite(age)) return 0;
  return age <= 7 ? 1 : Math.max(0, 1 - (age - 7) / 53);
}

/** Behaviour: the same place or the same type in the same area as something the visitor looked at. */
function behaviour(p: Property, seen: Property[]): number {
  let best = 0;
  for (const s of seen) {
    if (s.id === p.id) continue;
    if (p.parentId && s.parentId === p.parentId) best = Math.max(best, 1);
    else if (canonicalType(s.type) === canonicalType(p.type) && s.area === p.area) best = Math.max(best, 0.9);
    else if (canonicalType(s.type) === canonicalType(p.type)) best = Math.max(best, 0.5);
    else if (s.area === p.area) best = Math.max(best, 0.4);
  }
  return best;
}

export type Breakdown = { parts: Record<keyof Weights, number>; weights: Weights; score: number };

/** The score of one card for one visitor, part by part (0..1 each) — the control center's «ليه ظهر؟». */
export function explainOne(p: Property, prof: Profile, list: Property[], ctx: Context = {}): Breakdown {
  const recentIds = new Set(prof.recent.map((r) => r.id));
  const seen = list.filter((x) => recentIds.has(x.id));
  const parts = partsOf(p, prof, seen, ctx);
  return { parts, weights: mergeWeights(ctx.weights), score: scoreOne(p, prof, seen, ctx).score };
}

function partsOf(p: Property, prof: Profile, seen: Property[], ctx: Context): Record<keyof Weights, number> {
  const now = ctx.now ?? Date.now();
  const pop = ctx.popularity?.[p.id] ?? 0;
  const interestParts = [pct(prof.kinds, itemKindOf(p))];
  if (p.finishing && Object.keys(prof.finishing ?? {}).length) interestParts.push(pct(prof.finishing, p.finishing));
  if (Object.keys(prof.pay ?? {}).length) interestParts.push(p.installments ? pct(prof.pay, "installment") : pct(prof.pay, "cash"));
  return {
    interest: interestParts.reduce((a, b) => a + b, 0) / interestParts.length,
    price: priceFit(p.price, prof.price_low, prof.price_high),
    area: pct(prof.areas, p.area),
    type: 0.6 * pct(prof.types, canonicalType(p.type)) + 0.4 * pct(prof.purposes, p.status),
    behavior: behaviour(p, seen),
    quality: quality(p, pop),
    fresh: freshness(p, now),
  };
}

export function scoreOne(p: Property, prof: Profile, seen: Property[], ctx: Context = {}): Scored {
  const w = mergeWeights(ctx.weights);
  const pop = ctx.popularity?.[p.id] ?? 0;
  const parts = partsOf(p, prof, seen, ctx);
  const total = Object.values(w).reduce((a, b) => a + b, 0) || 1;
  let score = 0;
  for (const k of Object.keys(w) as (keyof Weights)[]) score += w[k] * parts[k];
  score = Math.round((100 * score) / total);
  // A reserved unit stays visible but drops down.
  if (p.availability === "reserved") score = Math.round(score * 0.6);

  const reasons: string[] = [];
  if (parts.area >= 0.5) reasons.push("في منطقة بتدوّر فيها");
  if ((prof.price_low || prof.price_high) && parts.price === 1) reasons.push("في حدود ميزانيتك");
  if (parts.type >= 0.5) reasons.push("نوع بتهتم بيه");
  if (parts.behavior >= 0.9) reasons.push("شبه اللي شفته");
  if (parts.fresh === 1) reasons.push("نزل جديد");
  if (pop >= 0.5) reasons.push("عليه طلب");
  return { p, score, reasons: reasons.slice(0, 2) };
}

const usable = (p: Property) => !p.isDemo && (p.availability ?? "available") === "available";

/** No more than `perPlace` from one compound / project / mall, and the same kind never three times in a row. */
export function diversify(list: Scored[], perPlace = 2): Scored[] {
  const placeCount = new Map<string, number>();
  const pool = list.filter((s) => {
    const key = s.p.parentId ?? (s.p.kind === "mall" ? `mall:${s.p.place ?? ""}` : "");
    if (!key) return true;
    const n = placeCount.get(key) ?? 0;
    placeCount.set(key, n + 1);
    return n < perPlace;
  });
  const out: Scored[] = [];
  while (pool.length) {
    const last2 = out.slice(-2).map((s) => bucketOf(s.p));
    const same = last2.length === 2 && last2[0] === last2[1] ? last2[0] : null;
    const i = same ? pool.findIndex((s) => bucketOf(s.p) !== same) : 0;
    out.push(pool.splice(i < 0 ? 0 : i, 1)[0]!);
  }
  return out;
}

/** «مختار ليك»: the best matches the visitor hasn't opened yet. */
export function rankForYou(list: Property[], prof: Profile, ctx: Context = {}, limit = 8): Scored[] {
  const recentIds = new Set(prof.recent.map((r) => r.id));
  const seen = list.filter((p) => recentIds.has(p.id));
  const scored = list.filter((p) => usable(p) && !recentIds.has(p.id)).map((p) => scoreOne(p, prof, seen, ctx));
  scored.sort((a, b) => b.score - a.score || a.p.id.localeCompare(b.p.id));
  return diversify(scored.filter((s) => s.score >= 35)).slice(0, limit);
}

/** «كمّل من حيث وقفت»: what the visitor opened lately, newest first, still on offer. */
export function continueExploring(list: Property[], prof: Profile, limit = 6): Property[] {
  const byId = new Map(list.map((p) => [p.id, p]));
  return prof.recent.map((r) => byId.get(r.id)).filter((p): p is Property => !!p && usable(p)).slice(0, limit);
}

/** «الأكثر طلبًا في منطقتك»: the most viewed / contacted in the visitor's top areas (or anywhere without a profile). */
export function popularIn(list: Property[], popularity: Record<string, number>, prof?: Profile | null, limit = 6): { area: string | null; items: Property[] } {
  const areas = prof ? Object.entries(prof.areas ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([a]) => a) : [];
  const pick = (inArea: (p: Property) => boolean) => list
    .filter((p) => usable(p) && (popularity[p.id] ?? 0) > 0 && inArea(p))
    .sort((a, b) => (popularity[b.id] ?? 0) - (popularity[a.id] ?? 0) || a.id.localeCompare(b.id));
  const local = areas.length ? pick((p) => areas.includes(p.area)) : [];
  if (local.length >= 3) return { area: areas[0] ?? null, items: diversify(local.map((p) => ({ p, score: 0, reasons: [] }))).map((s) => s.p).slice(0, limit) };
  return { area: null, items: diversify(pick(() => true).map((p) => ({ p, score: 0, reasons: [] }))).map((s) => s.p).slice(0, limit) };
}

/** Search results ordered by fit for this visitor (the filters already decided what matches). */
export function rankResults(list: Property[], prof: Profile, ctx: Context = {}): Property[] {
  const recentIds = new Set(prof.recent.map((r) => r.id));
  const seen = list.filter((p) => recentIds.has(p.id));
  return list.map((p) => scoreOne(p, prof, seen, ctx)).sort((a, b) => b.score - a.score || a.p.id.localeCompare(b.p.id)).map((s) => s.p);
}

/**
 * «عقارات مشابهة»: the same purpose and family of types, close in price and place — listings, mall units and
 * compound / project units alike. The visitor's own interests only break ties.
 */
export function similarTo(p: Property, list: Property[], group: string[], prof?: Profile | null, limit = 3): Property[] {
  const scored = list.filter((x) => x.id !== p.id && usable(x) && x.status === p.status && group.includes(canonicalType(x.type)))
    .map((x) => {
      const ratio = p.price && x.price ? Math.abs(x.price - p.price) / p.price : 1;
      let s = 0;
      if (canonicalType(x.type) === canonicalType(p.type)) s += 3;
      if (x.area === p.area) s += 2; else if (x.city === p.city) s += 1;
      s += ratio <= 0.15 ? 3 : ratio <= 0.3 ? 2 : ratio <= 0.5 ? 0.5 : -10; // far off the price is never "similar"
      if (p.parentId && x.parentId === p.parentId) s -= 1; // other places first; same compound is one click away
      if (prof) s += 0.5 * pct(prof.areas, x.area) + 0.5 * pct(prof.types, canonicalType(x.type));
      return { p: x, score: s, reasons: [] as string[] };
    })
    .filter((s) => s.score >= 3)
    .sort((a, b) => b.score - a.score || a.p.id.localeCompare(b.p.id));
  return diversify(scored, 1).map((s) => s.p).slice(0, limit);
}

/** Home sections in the order of the visitor's interests (stable default order without a profile). */
export function sectionOrder<T extends string>(sections: { id: T; kind?: string; purpose?: string }[], prof?: Profile | null): T[] {
  if (!hasSignal(prof)) return sections.map((s) => s.id);
  const weight = (s: { kind?: string; purpose?: string }) =>
    Math.max(s.kind ? pct(prof.kinds, s.kind) : 0, s.purpose ? pct(prof.purposes, s.purpose) : 0);
  return sections.map((s, i) => ({ id: s.id, w: weight(s), i })).sort((a, b) => b.w - a.w || a.i - b.i).map((s) => s.id);
}

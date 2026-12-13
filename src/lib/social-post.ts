// Social auto-post (release 45): the caption, hashtags and card fields for one listing. Pure, so it is unit-tested;
// the card is drawn by social-card.server.ts and sent to Buffer by /api/public/social/dispatch.
import { FINISHING_LABEL, PRICE_UNIT_LABEL, PURPOSE_LABEL, listingCode, type Property } from "@/components/site/data";
import { landingOf, landingPath, landingTitle } from "@/lib/landings";
import { SITE_URL } from "@/lib/seo";

/** The properties columns the post needs. */
export type SocialListing = {
  id: string;
  listing_no: number | null;
  title: string;
  description: string | null;
  type: string;
  status: string;
  city: string;
  area: string;
  size: number | null;
  rooms: number | null;
  baths: number | null;
  price: number | null;
  price_unit: string | null;
  finishing: string | null;
  payment_method: string | null;
  down_payment: number | null;
  installment_years: number | null;
  images: string[] | null;
  image_url: string | null;
};

const PLURAL: Record<string, string> = {
  "شقة": "شقق", "دوبلكس": "دوبلكسات", "فيلا": "فلل", "بيت": "بيوت", "عمارة": "عمارات", "استوديو": "استوديوهات",
  "شاليه": "شاليهات", "أرض": "أراضي", "محل": "محلات", "مكتب": "مكاتب", "عيادة": "عيادات",
};
const TYPE_ICON: Record<string, string> = { "أرض": "🧭", "محل": "🏬", "مكتب": "🏢", "عيادة": "🩺", "شاليه": "🏖️" };
/** One extra tag per type, used when the listing has no area of its own. */
const TYPE_TAG: Record<string, string> = {
  "شقة": "شقة_تمليك", "دوبلكس": "دوبلكس", "فيلا": "فلل", "بيت": "منزل_للبيع", "عمارة": "استثمار", "استوديو": "استوديو",
  "شاليه": "الساحل_الشمالي", "أرض": "قطعة_أرض", "محل": "محلات_تجارية", "مكتب": "مكتب_إداري", "عيادة": "عيادات_طبية",
};
/** Instagram takes at most 5 hashtags a post; the same 5 go to every channel. */
export const MAX_HASHTAGS = 5;

const tag = (s: string) => s.trim().replace(/[\s\-–—]+/g, "_").replace(/[^\p{L}\p{N}_]/gu, "").replace(/_+/g, "_").replace(/^_|_$/g, "");

/** 5 hashtags: brand, type + purpose, city, area (or the type), then installments (or the region). */
export function hashtags(l: SocialListing): string[] {
  const purpose = PURPOSE_LABEL[l.status] ?? "";
  const plural = PLURAL[l.type] ?? l.type;
  const area = l.area && l.area !== l.city ? l.area : "";
  const raw = [
    "فاليو_عقار",
    `${plural}_${purpose}`,
    l.city,
    area || TYPE_TAG[l.type] || "",
    isInstallment(l) ? "تقسيط" : "عقارات_الإسكندرية",
    // fallbacks when one of the above is empty or repeated
    `عقارات_${l.city}`, "عقارات", "عقارات_مصر",
  ];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const r of raw) {
    const t = r ? tag(r) : "";
    if (!t || seen.has(t)) continue;
    seen.add(t);
    out.push("#" + t);
    if (out.length === MAX_HASHTAGS) break;
  }
  return out;
}

const isInstallment = (l: SocialListing) => l.status === "بيع" && (l.payment_method === "installment" || l.payment_method === "both");

/** 1 سنة · 2 سنتين · 3–10 سنين · 11+ سنة */
const years = (n: number) => (n === 1 ? "سنة" : n === 2 ? "سنتين" : n <= 10 ? `${n} سنين` : `${n} سنة`);

const fmt = (n: number) => new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 0 }).format(n);
const fmtSize = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** The listing's own details, one line each (the description is free text from the broker). */
const descLines = (l: SocialListing) => (l.description ?? "").split(/\r?\n|\|/).map((s) => s.trim()).filter(Boolean);

export const listingUrl = (l: SocialListing) => `${SITE_URL}/properties/${l.id}`;

/** Down payment as a share of the price, when both are known. */
function downShare(l: SocialListing) {
  if (!l.down_payment || !l.price) return null;
  const pct = Math.round((Number(l.down_payment) / Number(l.price)) * 100);
  return pct > 0 && pct < 100 ? pct : null;
}

export function caption(l: SocialListing, opts: { appUrl?: string | null; groupName?: string | null } = {}): string {
  const purpose = PURPOSE_LABEL[l.status] ?? "";
  const unit = l.price_unit ? (PRICE_UNIT_LABEL[l.price_unit] ?? "") : l.status === "إيجار" ? PRICE_UNIT_LABEL["month"]! : "";
  const icon = TYPE_ICON[l.type] ?? "🏠";
  const where = [l.city, l.area !== l.city ? l.area : ""].filter(Boolean).join(" – ");
  const lines: string[] = ["فاليو عقار", `${icon} ${l.title}${l.title.includes(purpose) ? "" : ` ${purpose}`}`];
  if (opts.groupName && !l.title.includes(opts.groupName)) lines.push(`🏬 في ${opts.groupName}`);
  lines.push(`📍 ${where}`);
  if (l.price) {
    const perMeter = l.status === "بيع" && l.size && l.type !== "عمارة" ? ` · سعر المتر ${fmt(Number(l.price) / Number(l.size))} جنيه` : "";
    lines.push(`💰 ${fmt(Number(l.price))} جنيه${unit.replace(" / ", " ")}${perMeter}`);
  }
  if (isInstallment(l)) {
    const pct = downShare(l);
    const parts = [pct ? `مقدم ${pct}%` : l.down_payment ? `مقدم ${fmt(Number(l.down_payment))} جنيه` : "", l.installment_years ? `على ${years(l.installment_years)}` : ""].filter(Boolean);
    lines.push(`💳 تقسيط${parts.length ? `: ${parts.join(" ")}` : ""}${l.payment_method === "both" ? " أو كاش" : ""}`);
  } else if (l.status === "بيع" && l.payment_method === "cash") {
    lines.push("💳 كاش");
  }
  const facts = [`نوع الوحدة: ${l.type}`, l.size ? `📐 ${fmtSize(Number(l.size))} م²` : "", l.rooms ? `🛏️ ${l.rooms} غرف` : "", l.baths ? `🛁 ${l.baths} حمام` : ""].filter(Boolean);
  lines.push(`${icon} ${facts.join(" · ")}`);
  if (l.finishing && FINISHING_LABEL[l.finishing]) lines.push(`🧱 التشطيب: ${FINISHING_LABEL[l.finishing]}`);
  const details = descLines(l).join(" · ");
  if (details) lines.push(`📝 ${details.length > 400 ? `${details.slice(0, 399)}…` : details}`);
  if (l.listing_no != null) lines.push(`🔖 كود العقار: ${listingCode(l.listing_no)}`);
  lines.push(`👈 الصور والتفاصيل: ${listingUrl(l)}`);
  // The search page it belongs to («كل المحلات للبيع في برج العرب الجديدة»): more choices for the reader, and links Google sees.
  const landing = landingOf({ type: l.type, status: l.status, city: l.city, isDemo: false, availability: "available" } as unknown as Property);
  if (landing) lines.push(`🔎 كل ${landingTitle(landing)}: ${SITE_URL}${landingPath(landing)}`);
  if (opts.appUrl) lines.push(`📲 حمّل التطبيق: ${opts.appUrl}`);
  lines.push("", hashtags(l).join(" "));
  return lines.join("\n");
}

/** Short title for TikTok photo posts (up to 90 characters). */
export function shortTitle(l: SocialListing) {
  const purpose = PURPOSE_LABEL[l.status] ?? "";
  const t = `${l.title}${l.title.includes(purpose) ? "" : ` ${purpose}`}`;
  return t.length > 90 ? `${t.slice(0, 89)}…` : t;
}

/** What the card image shows (the brand-glass card, release 74). */
export type CardFields = {
  /** Small code capsule, top-left («VA-207»). */
  code: string;
  /** Small mint line above the headline (the city, or the mall / compound name). */
  label: string;
  headline: string;
  place: string;
  /** Up to 3 glass capsules. */
  chips: string[];
  priceLabel: string;
  price: string;
  photo: string | null;
};

/** Card numbers in Latin digits (clearer on a small image): 2,000,000 ج.م */
const fmtCard = (n: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(n);
/** «8 وحدات»، «12 وحدة» */
export const unitsWord = (n: number) => (n === 1 ? "وحدة واحدة" : n === 2 ? "وحدتين" : n <= 10 ? `${n} وحدات` : `${n} وحدة`);
/** Names on the card drop a Latin part in brackets («سولي في (SOLY VIE)» → «سولي في»): mixed directions break the line. */
const cardName = (s: string) => s.replace(/\s*\([^)]*[A-Za-z][^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim() || s;

/** Pieces of the listing a card shows: size, rooms and baths (or the payment plan / finishing). */
function listingChips(l: SocialListing): string[] {
  const out: string[] = [];
  if (l.size) out.push(`${fmtSize(Number(l.size))} م²`);
  if (l.rooms) out.push(`${l.rooms} غرف`);
  if (l.baths) out.push(`${l.baths} حمام`);
  if (isInstallment(l)) {
    const pct = downShare(l);
    out.push([pct ? `مقدم ${pct}%` : "تقسيط", l.installment_years ? years(l.installment_years) : ""].filter(Boolean).join(" · "));
  }
  if (out.length < 3 && l.finishing && FINISHING_LABEL[l.finishing]) out.push(FINISHING_LABEL[l.finishing]!);
  return out.slice(0, 3);
}

/** A listing's card. In a mall, the mall's name is the small line and its photo stands in when the unit has none. */
export function cardFields(l: SocialListing, inGroup?: { name: string; images?: string[] | null } | null): CardFields {
  const purpose = PURPOSE_LABEL[l.status] ?? "";
  const unit = l.price_unit ? (PRICE_UNIT_LABEL[l.price_unit] ?? "") : l.status === "إيجار" ? PRICE_UNIT_LABEL["month"]! : "";
  const place = [l.area !== l.city ? l.area : "", l.city].filter(Boolean).join(" - ");
  return {
    code: l.listing_no != null ? listingCode(l.listing_no) : "",
    label: inGroup?.name ? cardName(inGroup.name) : l.city,
    headline: `${l.type} ${purpose}`.trim(),
    place,
    chips: listingChips(l),
    priceLabel: l.price ? (l.status === "بيع" ? "السعر" : "الإيجار") : "",
    price: l.price ? `${fmtCard(Number(l.price))} ج.م${unit}` : "السعر عند التواصل",
    photo: l.images?.[0] || l.image_url || inGroup?.images?.[0] || null,
  };
}

// ---- Malls, compounds and developer projects (release 74) ----

export type GroupType = "mall" | "compound" | "project";
export type SocialGroup = {
  type: GroupType;
  id: string;
  name: string;
  /** Mall kind (commercial / medical / administrative / mixed); compounds and projects leave it empty. */
  kind?: string | null;
  city?: string | null;
  area?: string | null;
  location?: string | null;
  images: string[] | null;
  /** Available units right now. */
  units: number;
  downPct?: number | null;
  years?: number | null;
};
export type SocialUnit = {
  id: string;
  unit_no: number | null;
  unit_type: string;
  size: number | null;
  rooms: number | null;
  baths: number | null;
  price: number | null;
  finishing?: string | null;
  floor?: string | null;
  building?: string | null;
};

const MALL_KIND: Record<string, string> = { commercial: "مول تجاري", medical: "مجمع طبي", administrative: "مبنى إداري", mixed: "مول متعدد الاستخدامات" };
export const GROUP_WORD: Record<GroupType, string> = { mall: "مول", compound: "كمبوند", project: "مشروع" };
const GROUP_PATH: Record<GroupType, string> = { mall: "malls", compound: "compounds", project: "projects" };
const GROUP_TAG: Record<GroupType, string> = { mall: "مولات_تجارية", compound: "كمبوندات", project: "مشروعات_عقارية" };

export const groupUrl = (g: Pick<SocialGroup, "type" | "id">) => `${SITE_URL}/${GROUP_PATH[g.type]}/${g.id}`;
/** «كمبوند ملاذ»: the word is added unless the name already says it (or says مجمع / مول). */
export function groupTitle(g: Pick<SocialGroup, "type" | "name" | "kind">) {
  const word = g.type === "mall" && g.kind === "medical" ? "مجمع" : GROUP_WORD[g.type];
  return /^(مول|كمبوند|كومبوند|مجمع|مشروع|برج|سنتر)/.test(g.name.trim()) ? g.name.trim() : `${word} ${g.name.trim()}`;
}
/** Area and city (the free-text location is often a long sentence: only when short). */
const groupPlace = (g: SocialGroup) =>
  [g.location && g.location.length <= 30 ? g.location : "", g.area && g.area !== g.city ? g.area : "", g.city].filter(Boolean).join(" - ");
const unitCode = (type: GroupType, u: SocialUnit) => (u.unit_no != null ? `${type === "project" ? "VP" : "VC"}-${u.unit_no}` : "");

function groupTags(g: SocialGroup, extra: string[] = []) {
  const raw = ["فاليو_عقار", GROUP_TAG[g.type], tag(g.name), g.city ?? "", ...extra, "عقارات_الإسكندرية", "عقارات"];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const r of raw) {
    const t = r ? tag(r) : "";
    if (!t || seen.has(t)) continue;
    seen.add(t);
    out.push("#" + t);
    if (out.length === MAX_HASHTAGS) break;
  }
  return out;
}

function planText(g: SocialGroup) {
  return [g.downPct ? `مقدم ${g.downPct}%` : "", g.years ? `${g.downPct ? "على " : "تقسيط على "}${years(g.years)}` : ""].filter(Boolean).join(" ");
}

/** The announcement card: «متوفر الآن على فاليو عقار». */
export function groupCard(g: SocialGroup): CardFields {
  const chips = [g.type === "mall" ? (MALL_KIND[g.kind ?? ""] ?? "مول") : g.type === "compound" ? "كمبوند سكني" : "مشروع عقاري"];
  if (g.units > 0) chips.push(`${unitsWord(g.units)} متاحة`);
  const plan = planText(g);
  if (plan) chips.push(plan);
  return {
    code: "", label: "متوفر الآن على فاليو عقار", headline: groupTitle({ ...g, name: cardName(g.name) }), place: groupPlace(g) || "برج العرب الجديدة",
    chips, priceLabel: "", price: "الحجز والاستفسار من خلال فاليو عقار", photo: g.images?.[0] ?? null,
  };
}

export function groupCaption(g: SocialGroup): string {
  const title = groupTitle(g);
  const lines = [`✨ الآن ${title} متوفر على فاليو عقار`, `تقدر تحجز وتستفسر من خلال فاليو عقار`];
  const place = groupPlace(g);
  if (place) lines.push(`📍 ${place}`);
  if (g.units > 0) lines.push(`🏢 ${unitsWord(g.units)} متاحة دلوقتي`);
  const plan = planText(g);
  if (plan) lines.push(`💳 ${plan}`);
  lines.push(`👈 كل الوحدات والتفاصيل: ${groupUrl(g)}`, "", groupTags(g).join(" "));
  return lines.join("\n");
}

/** A compound / project unit's card: the compound's photo, the unit's details. */
export function unitCard(g: SocialGroup, u: SocialUnit): CardFields {
  const chips: string[] = [];
  if (u.size) chips.push(`${fmtSize(Number(u.size))} م²`);
  if (u.rooms) chips.push(`${u.rooms} غرف`);
  if (u.baths) chips.push(`${u.baths} حمام`);
  if (chips.length < 3 && u.floor) chips.push(`دور ${u.floor}`);
  if (chips.length < 3 && u.finishing) chips.push(FINISHING_LABEL[u.finishing] ?? u.finishing);
  return {
    code: unitCode(g.type, u), label: groupTitle({ ...g, name: cardName(g.name) }), headline: `${u.unit_type} للبيع`,
    place: [u.building ? `عمارة ${u.building}` : "", groupPlace(g)].filter(Boolean).join(" - ") || "برج العرب الجديدة",
    chips: chips.slice(0, 3), priceLabel: u.price ? "السعر" : planText(g) ? "نظام السداد" : "",
    price: u.price ? `${fmtCard(Number(u.price))} ج.م` : planText(g) || "السعر عند التواصل",
    photo: g.images?.[0] ?? null,
  };
}

export function unitCaption(g: SocialGroup, u: SocialUnit): string {
  const title = groupTitle(g);
  const lines = [`🏠 ${u.unit_type} للبيع في ${title}`];
  const place = groupPlace(g);
  if (place) lines.push(`📍 ${place}`);
  if (u.price) lines.push(`💰 ${fmt(Number(u.price))} جنيه`);
  const plan = planText(g);
  if (plan) lines.push(`💳 ${plan}`);
  const facts = [u.size ? `📐 ${fmtSize(Number(u.size))} م²` : "", u.rooms ? `🛏️ ${u.rooms} غرف` : "", u.baths ? `🛁 ${u.baths} حمام` : "",
    u.floor ? `الدور: ${u.floor}` : "", u.building ? `عمارة ${u.building}` : ""].filter(Boolean);
  if (facts.length) lines.push(facts.join(" · "));
  if (u.finishing) lines.push(`🧱 التشطيب: ${FINISHING_LABEL[u.finishing] ?? u.finishing}`);
  const code = unitCode(g.type, u);
  if (code) lines.push(`🔖 كود الوحدة: ${code}`);
  lines.push(`تقدر تحجز وتستفسر من خلال فاليو عقار`, `👈 الوحدة وكل وحدات ${title}: ${groupUrl(g)}`, "", groupTags(g, [u.unit_type]).join(" "));
  return lines.join("\n");
}

export const groupShortTitle = (s: string) => (s.length > 90 ? `${s.slice(0, 89)}…` : s);

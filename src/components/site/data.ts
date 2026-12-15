import { supabase } from "@/integrations/supabase/client";
import type { Assignment } from "@/lib/assignment";
import { parseVideo } from "@/lib/video";
import type { Tables } from "@/integrations/supabase/types";
import { useSyncExternalStore } from "react";
import { addTranslations, getLang } from "@/lib/i18n";
import { SITE_URL } from "@/lib/seo";
import { THUMB_SIDE, UploadError, extensionFor, prepareImage, uploadErrorMessage, withThumb } from "@/lib/images";
import { ARABIC_DIGITS, latinDigit } from "@/lib/digits";
import { availabilityOf } from "./availability";
import { viaFeed } from "@/lib/feed";

export const WHATSAPP_NUMBER = "201011125243"; // رقم واتساب الشركة على الـ API (البوت + صندوق المحادثات في لوحة الإدارة)

export type PropertyRow = Tables<"properties">;
export type BrokerRow = Tables<"brokers">;
export type LeadRow = Tables<"leads">;
export type PlanRow = Tables<"plans">;

export type Property = {
  id: string;
  title: string;
  description: string | null;
  image: string;
  images: string[];
  price: number;
  type: string;
  city: string;
  area: string;
  size: number;
  rooms?: number | undefined;
  baths?: number | undefined;
  lat?: number | undefined;
  /** Rent: 'month'; summer: unit of the lowest price ('night' | 'week' | 'month' | 'season'); sale: undefined. */
  priceUnit?: string | undefined;
  /** Curated "special price" pick by Value Aqar (reason in one line, optional approximate yield %). */
  highlight?: { reason: string; yield?: number | undefined } | undefined;
  /** On-site check by the Value Aqar team (admins only). */
  verified?: { at: string; note?: string | undefined } | undefined;
  confirmedAt?: string | undefined;
  video?: string | undefined;
  rent?: {
    night?: number | undefined; week?: number | undefined; month?: number | undefined; season?: number | undefined;
    furnished?: string | undefined; minMonths?: number | undefined; deposit?: number | undefined; guests?: number | undefined;
    from?: string | undefined; to?: string | undefined;
  } | undefined;
  lng?: number | undefined;
  status: "بيع" | "إيجار" | "مصيف";
  updated: string;
  isDemo: boolean;
  featured: boolean;
  /** available | reserved | sold (release 30; older rows count as available). */
  availability?: "available" | "reserved" | "sold" | undefined;
  finishing?: string | undefined;
  brokerId: string | null;
  /** Short public code (VA-1234); missing until release 25 is applied. */
  code?: string | undefined;
  /** A mall unit's own number (G5), typed by hand — release 63. */
  unitNo?: string | undefined;
  /** «تنازل»: an installment contract handed over (price = what the buyer pays the seller now). */
  assignment?: Assignment | undefined;
  /** Sale listings paid in installments (or cash or installments). */
  installments?: { method: "installment" | "both"; down?: number | undefined; years?: number | undefined; monthly?: number | undefined; note?: string | undefined } | undefined;
  /** Search results only: where the result lives (missing = a regular listing). Compound / project price-list
   * units open their compound / project page (parentId). */
  kind?: "mall" | "industrial" | "compound" | "project" | undefined;
  /** The mall / compound / project name shown on the card. */
  place?: string | undefined;
  parentId?: string | undefined;
};

export const TYPES = ["شقة", "دوبلكس", "فيلا", "بيت", "عمارة", "استوديو", "شاليه", "أرض", "محل", "مكتب", "عيادة"];
/** Listing purpose (properties.status): sale, monthly rent, or summer / holiday rent. */
export const PURPOSES = ["بيع", "إيجار", "مصيف"] as const;
export const PURPOSE_LABEL: Record<string, string> = { "بيع": "للبيع", "إيجار": "للإيجار", "مصيف": "مصيف" };
/** Types offered per purpose (no land for rent). */
export const TYPES_FOR: Record<string, string[]> = {
  "": TYPES, "بيع": TYPES,
  "إيجار": TYPES.filter((t) => t !== "أرض"),
  "مصيف": ["شاليه", "فيلا", "شقة", "دوبلكس", "استوديو"],
};
export const PRICE_UNIT_LABEL: Record<string, string> = { night: " / الليلة", week: " / الأسبوع", month: " / شهريًا", season: " / الموسم" };
export const FURNISHED_LABEL: Record<string, string> = { furnished: "مفروش", semi: "نص فرش", unfurnished: "مش مفروش" };
/** properties.finishing. Asked for every built unit (not land); older listings may have none. */
export const FINISHING_LABEL: Record<string, string> = { skeleton: "عمدان / طوب أحمر", semi: "نص تشطيب", full: "تشطيب كامل", super_lux: "سوبر لوكس" };
/** Types that are built, so finishing applies. */
export const hasFinishing = (type: string) => !!type && type !== "أرض";
export const AREAS = ["الحي الأول", "الحي الثاني", "الحي الثالث", "الحي الرابع", "الحي الخامس", "الحي السادس", "الحي السابع", "الحي الثامن", "الحي التاسع"];
export const DEFAULT_CITY = "برج العرب الجديدة";
/**
 * City -> its areas. Cities with no areas store the city name as the area.
 * Starts with the built-in places (so the first render and the server render work) and is replaced by the approved
 * places in public.locations once loadLocations() runs; components re-render through useLocations().
 */
export const CITIES: Record<string, string[]> = {
  "برج العرب الجديدة": AREAS,
  "كينج مريوط": [],
  "مدينة العلمين": ["العلمين الجديدة", "الحي اللاتيني", "داون تاون", "الأبراج الشاطئية", "الحي السكني"],
  "الساحل الشمالي": ["سيدي عبد الرحمن", "رأس الحكمة", "الضبعة", "مراسي", "الحمام", "العلمين القديمة", "مرسى مطروح"],
};
export let CITY_NAMES = Object.keys(CITIES);
export const areasOf = (city: string) => (CITIES[city]?.length ? CITIES[city]! : city ? [city] : []);
/** The main cities a list of areas falls in (e.g. a broker's areas → «برج العرب الجديدة، الساحل الشمالي»); unknown places stay as they are. */
export function citiesOf(areas: string[]) {
  const out = new Set<string>();
  for (const a of areas) out.add(CITY_NAMES.find((c) => c === a || (CITIES[c] ?? []).includes(a)) ?? a);
  return [...out];
}
/** Every selectable area across all cities (a city with no areas counts as one). */
export let ALL_AREAS = CITY_NAMES.flatMap(areasOf);

let locationsVersion = 0;
let locationsLoading: Promise<void> | null = null;
const locationListeners = new Set<() => void>();
export async function fetchLocationRows() {
  return viaFeed("locations", async () => {
    const { data, error } = await supabase.from("locations").select("city, area, city_en, area_en, sort").eq("status", "approved").order("sort").order("city").order("area");
    if (error) throw error;
    return data;
  });
}

/** Loads the approved places once per page load. */
export function loadLocations() {
  locationsLoading ??= (async () => {
    const data = await fetchLocationRows().catch(() => null);
    if (!data?.length) return;
    const next: Record<string, string[]> = {};
    const en: Record<string, string> = {};
    for (const l of data) {
      (next[l.city] ??= []);
      if (l.area && l.area !== l.city) next[l.city]!.push(l.area);
      if (l.city_en) en[l.city] = l.city_en;
      if (l.area && l.area_en) en[l.area] = l.area_en;
    }
    for (const k of Object.keys(CITIES)) delete CITIES[k];
    Object.assign(CITIES, next);
    CITY_NAMES = Object.keys(CITIES);
    ALL_AREAS = CITY_NAMES.flatMap(areasOf);
    addTranslations(en);
    locationsVersion++;
    locationListeners.forEach((fn) => fn());
  })();
  return locationsLoading;
}
/** Re-renders the component when the approved places arrive. */
export function useLocations() {
  return useSyncExternalStore(
    (fn) => { locationListeners.add(fn); void loadLocations(); return () => locationListeners.delete(fn); },
    () => locationsVersion,
    () => 0,
  );
}
/** The city an area belongs to ("" if unknown). */
export const cityOfArea = (area: string) => CITY_NAMES.find((c) => c === area || areasOf(c).includes(area)) ?? "";
export const ACCOUNT_LABEL: Record<string, string> = { individual: "وسيط عقاري", office: "مكتب عقاري", owner: "مالك العقار", company: "شركة تسويق / وساطة", developer: "شركة تطوير" };
/** Accounts that own projects / compounds / malls: a developer, or a real-estate office as their exclusive marketer (release 79). */
export const OWNER_ACCOUNTS = ["developer", "office"];
/** An office markets the place for a developer that may have no account: the page shows the developer's name and the office as marketer. */
export const isMarketer = (accountType?: string | null) => accountType === "office";
/** The owner choices in the admin: developers first, then offices marked as exclusive marketers. */
export function ownerChoices(brokers: { id: string; name: string; account_type: string; is_active: boolean; suspended_at?: string | null }[]) {
  return brokers.filter((b) => OWNER_ACCOUNTS.includes(b.account_type) && b.is_active && !b.suspended_at)
    .sort((a, b) => Number(isMarketer(a.account_type)) - Number(isMarketer(b.account_type)))
    .map((b) => ({ id: b.id, name: isMarketer(b.account_type) ? `${b.name} (مكتب — تسويق حصري)` : b.name, marketer: isMarketer(b.account_type) }));
}

const num = (v: number | null | undefined) => (v == null ? undefined : Number(v));

/**
 * A unit's photos: its own, else the photos of the mall / compound it sits in (`parentPhotos`), else the generic one.
 * Shown only — nothing is copied into the unit, so a new mall photo shows on every unit without its own.
 */
export const unitPhotos = (r: Pick<PropertyRow, "images" | "image_url">, parentPhotos?: string[] | null): string[] =>
  r.images?.length ? r.images : r.image_url ? [r.image_url] : parentPhotos?.length ? parentPhotos : ["/demo/p1.jpg"];

/** The brand image's design version. Raise it with every change to how the image looks (layout, colours, what it
 *  says): it is in the image's address, so browsers drop the copy they kept (a week) and load the new one at once,
 *  and the server draws a fresh copy instead of serving the stored one. */
export const LISTING_IMAGE_DESIGN = 3;
/** A listing with no photo at all shows its brand image, drawn from its details (/api/public/listing-image, 2026-12-14).
 *  The design version and the last edit are in the address, so a new design or an edited listing loads its new image. */
export const listingImageUrl = (id: string, updatedAt?: string | null) =>
  `/api/public/listing-image/${id}?s=site&d=${LISTING_IMAGE_DESIGN}${updatedAt ? `&v=${(Date.parse(updatedAt) || 0).toString(36)}` : ""}`;
const photosOf = (r: PropertyRow, parentPhotos?: string[] | null) => {
  const p = unitPhotos(r, parentPhotos);
  return p[0] === "/demo/p1.jpg" && r.id && !r.is_demo ? [listingImageUrl(r.id, r.updated_at)] : p;
};

/** One listing row as the site shows it. `.map(toProperty)` is safe: it takes the row only. */
export const toProperty = (r: PropertyRow): Property => toPropertyWith(r);
/** Same, with the photos of the mall / compound the unit sits in for when it has none (see unitPhotos). */
export const toPropertyWith = (r: PropertyRow, parentPhotos?: string[] | null): Property => {
  const photos = photosOf(r, parentPhotos);
  return {
  id: r.id,
  title: r.title,
  description: r.description,
  image: photos[0] ?? "/demo/p1.jpg",
  images: photos,
  price: Number(r.price),
  type: r.type,
  city: r.city,
  area: r.area,
  size: Number(r.size),
  rooms: r.rooms ?? undefined,
  baths: r.baths ?? undefined,
  lat: r.lat ?? undefined,
  lng: r.lng ?? undefined,
  status: r.status as Property["status"],
  updated: r.updated_at,
  isDemo: r.is_demo,
  availability: availabilityOf(r),
  finishing: r.finishing ?? undefined,
  featured: r.is_featured && (!r.featured_until || Date.parse(r.featured_until) > Date.now()),
  brokerId: r.broker_id,
  code: r.listing_no != null ? listingCode(r.listing_no) : undefined,
  unitNo: r.unit_no ?? undefined,
  assignment: r.is_assignment ? {
    developer: r.asg_developer ?? undefined, projectId: r.asg_project_id ?? undefined, contractPrice: num(r.asg_contract_price), paid: num(r.asg_paid),
    remaining: num(r.asg_remaining), months: r.asg_months ?? undefined, monthly: num(r.asg_monthly), delivery: r.asg_delivery ?? undefined,
    fee: num(r.asg_fee), feeKind: (r.asg_fee_kind as Assignment["feeKind"]) ?? undefined, devApproval: (r.asg_dev_approval as Assignment["devApproval"]) ?? undefined,
    checkedAt: r.asg_doc_checked_at ?? undefined,
  } : undefined,
  installments: r.status === "بيع" && !r.is_assignment && (r.payment_method === "installment" || r.payment_method === "both") ? {
    method: r.payment_method, down: num(r.down_payment), years: r.installment_years ?? undefined, monthly: num(r.monthly_installment), note: r.installment_note ?? undefined,
  } : undefined,
  priceUnit: r.price_unit ?? (r.status === "إيجار" ? "month" : undefined),
  verified: r.verified_at ? { at: r.verified_at, note: r.verified_note ?? undefined } : undefined,
  confirmedAt: r.confirmed_at ?? undefined,
  video: (r.video_urls ?? []).find((v) => parseVideo(v)),
  highlight: r.is_highlight && r.highlight_reason ? { reason: r.highlight_reason, yield: num(r.highlight_yield) } : undefined,
  rent: r.status === "بيع" ? undefined : {
    night: num(r.price_night), week: num(r.price_week), month: num(r.price_month), season: num(r.price_season),
    furnished: r.furnished ?? undefined, minMonths: r.min_months ?? undefined, deposit: num(r.deposit), guests: r.guests ?? undefined,
    from: r.available_from ?? undefined, to: r.available_to ?? undefined,
  },
  };
};

/** Columns the public may read. Phone / WhatsApp / e-mail come only from broker_contacts() (see withContacts). */
export const PUBLIC_BROKER_COLS = "id,slug,name,specialty,bio,photo_url,areas,facebook,is_demo,account_type,show_contact";
export type PublicBroker = Pick<BrokerRow, "id" | "slug" | "name" | "specialty" | "bio" | "photo_url" | "areas" | "phone" | "whatsapp" | "email" | "facebook" | "is_demo" | "account_type">;

/**
 * Adds contact details where the database allows them (account opened by an admin, or the viewer's own
 * account / admin / staff). Otherwise they stay null, and WhatsApp buttons fall back to Value Aqar's number.
 */
export async function withContacts<T extends { id: string }>(rows: T[]): Promise<(T & Pick<BrokerRow, "phone" | "whatsapp" | "email">)[]> {
  const ids = rows.map((r) => r.id);
  const { data } = ids.length ? await supabase.rpc("broker_contacts", { _ids: ids }) : { data: [] };
  const byId = new Map((data ?? []).map((c) => [c.id, c]));
  return rows.map((r) => { const c = byId.get(r.id); return { ...r, phone: c?.phone ?? null, whatsapp: c?.whatsapp ?? null, email: c?.email ?? null }; });
}

export async function fetchPublicProperties(brokerId?: string) {
  return brokerId ? queryPublicProperties(brokerId) : viaFeed("properties", () => queryPublicProperties());
}
async function queryPublicProperties(brokerId?: string) {
  let q = supabase.from("properties").select("*").eq("review_status", "approved").eq("category", "residential");
  if (brokerId) q = q.eq("broker_id", brokerId);
  const { data, error } = await q.order("is_featured", { ascending: false }).order("created_at", { ascending: false });
  if (error) throw error;
  return data.map(toProperty);
}

export async function fetchPublicBrokers() {
  return viaFeed("brokers", queryPublicBrokers);
}
async function queryPublicBrokers() {
  const { data, error } = await supabase.from("brokers").select(PUBLIC_BROKER_COLS).eq("is_active", true).order("created_at");
  if (error) throw error;
  return (await withContacts(data ?? [])) as PublicBroker[];
}

/** Lead kind -> Arabic label. listing = owner offering a property via /sell. */
export const LEAD_KINDS: Record<string, string> = { request: "طلب عقار", inquiry: "استفسار عقار", listing: "عرض مالك" };

/** Services section (separate from real-estate leads): categories, request and provider statuses. */
export const SERVICE_CATEGORIES: Record<string, string> = { engineering: "مكاتب هندسية", contracting: "مقاولات وتشطيبات", crafts: "صنايعية", media: "تصوير وميديا" };
export const SERVICE_REQUEST_STATUS: Record<string, { label: string; cls: string }> = {
  new: { label: "جديد", cls: "bg-teal-soft text-primary" },
  contacted: { label: "اتواصلنا", cls: "bg-secondary text-primary" },
  assigned: { label: "اتحوّل لمقدم خدمة", cls: "bg-[#f2b84b]/25 text-primary" },
  done: { label: "اتنفّذ", cls: "bg-primary text-primary-foreground" },
  closed: { label: "اتقفل", cls: "bg-muted text-muted-foreground" },
};
/** How far a request got. status stays the routing state; work_stage refines it while a provider has the request. */
export const SERVICE_STAGES: Record<string, { label: string; cls: string; customer: string }> = {
  new: { label: "جديد", cls: "bg-teal-soft text-primary", customer: "طلبك وصل" },
  routing: { label: "بنوزّعه", cls: "bg-secondary text-primary", customer: "بندوّر على أنسب مقدم خدمة" },
  accepted: { label: "مقدم الخدمة قبل", cls: "bg-[#f2b84b]/25 text-primary", customer: "مقدم الخدمة هيتواصل معاك" },
  inspection: { label: "معاينة", cls: "bg-[#f2b84b]/25 text-primary", customer: "مرحلة المعاينة" },
  working: { label: "شغّال", cls: "bg-[#f2b84b]/25 text-primary", customer: "الشغل ماشي" },
  done: { label: "اتنفّذ", cls: "bg-primary text-primary-foreground", customer: "اتنفّذت ✓" },
  cancelled: { label: "ملغي", cls: "bg-muted text-muted-foreground", customer: "اتقفل" },
};
export function serviceStage(r: { status: string; work_stage?: string | null; offer_provider_id?: string | null }) {
  if (r.status === "closed") return "cancelled";
  if (r.status === "done") return "done";
  if (r.status === "assigned") return r.work_stage ?? "accepted";
  return r.status === "contacted" || r.offer_provider_id ? "routing" : "new";
}
export const serviceStagePatch = (stage: string): { status: string; work_stage: string | null } =>
  stage === "cancelled" ? { status: "closed", work_stage: null }
    : stage === "done" ? { status: "done", work_stage: null }
    : stage === "inspection" || stage === "working" ? { status: "assigned", work_stage: stage }
    : stage === "accepted" ? { status: "assigned", work_stage: null }
    : stage === "routing" ? { status: "contacted", work_stage: null }
    : { status: "new", work_stage: null };
/** Shared housing labels. */
export const SHARED_KIND: Record<string, string> = { apartment: "شقة كاملة", room: "أوضة في شقة", bed: "سرير في أوضة", group: "سكن جماعي" };
export const SHARED_OWNER_STAGE: Record<string, { label: string; cls: string }> = {
  available: { label: "متاح", cls: "bg-teal-soft text-primary" },
  viewing: { label: "معاينة", cls: "bg-[#f2b84b]/25 text-primary" },
  agreed: { label: "اتفقنا", cls: "bg-primary text-primary-foreground" },
  unavailable: { label: "مش متاح", cls: "bg-destructive/10 text-destructive" },
};
export const SHARED_SHIFT: Record<string, string> = { morning: "صباحي", evening: "مسائي", night: "ليلي", rotating: "ورادي متغيرة" };
export const SHARED_STAY: Record<string, string> = { month: "شهر أو أكتر", term: "ترم دراسي", year: "سنة دراسية", open: "مفتوح" };
/** What the monthly rent of a shared housing listing covers (release 72). */
export const SHARED_INCLUDES: Record<string, string> = { electricity: "كهربا", water: "مية", gas: "غاز", internet: "نت", furniture: "فرش", appliances: "أجهزة (تلاجة وغسالة)", cleaning: "نضافة" };
export const SHARED_REVIEW: Record<string, { label: string; cls: string }> = {
  pending: { label: "بيتراجع", cls: "bg-[#f2b84b]/25 text-primary" },
  approved: { label: "منشور", cls: "bg-teal-soft text-primary" },
  rejected: { label: "محتاج تعديل", cls: "bg-destructive/10 text-destructive" },
};
export const SHARED_GENDER: Record<string, string> = { men: "رجال", women: "سيدات" };
export const SHARED_WHO: Record<string, string> = { worker: "عامل / موظف في مصنع", student: "طالب", company: "شركة عايزة سكن لعمالها", owner: "عندي سكن عايز أأجّره" };
export const SHARED_STAGES: Record<string, string> = { new: "جديد", contacted: "اتواصلنا", viewing: "معاينة", reserved: "اتحجز", moved_in: "سكن", left: "خرج", cancelled: "ملغي" };
export const PROVIDER_STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: "قيد المراجعة", cls: "bg-[#f2b84b]/25 text-primary" },
  approved: { label: "معتمد", cls: "bg-teal-soft text-primary" },
  rejected: { label: "مرفوض", cls: "bg-destructive/10 text-destructive" },
  suspended: { label: "موقوف", cls: "bg-destructive/10 text-destructive" },
};
export const PROVIDER_KIND: Record<string, string> = { company: "شركة", technician: "فني" };
export const serviceRequestNo = (n?: number | null) => (n == null ? "" : `S-${String(n).padStart(6, "0")}`);
export const SERVICE_KIND_PLURAL: Record<string, string> = { company: "شركات ومكاتب", technician: "فنيين" };

/** A listing's term on its plan: still up (with days left), ends within a week (renewable), or ended (hidden). */
export function listingTerm(listedUntil: string | null | undefined): { label: string; cls: string; renewable: boolean; ended: boolean } | null {
  if (!listedUntil) return null;
  const days = Math.ceil((new Date(listedUntil).getTime() - Date.now()) / 864e5);
  if (days <= 0) return { label: "خلص واستخبى — جدّده", cls: "bg-destructive/10 text-destructive", renewable: true, ended: true };
  if (days <= 7) return { label: days === 1 ? "بيخلص بكرة" : `فاضل ${days} أيام`, cls: "bg-[#f2b84b]/25 text-primary", renewable: true, ended: false };
  return { label: `ظاهر لحد ${formatDate(listedUntil)}`, cls: "bg-secondary text-muted-foreground", renewable: false, ended: false };
}

/** A listing plan as the plan pages show it (the perk columns come with the tiered plans). */
export type ListingPlanInfo = {
  max_properties: number; listing_days: number | null; featured_slots: number; features: string[]; audience?: string;
  support_level?: string; verified_badge?: boolean; pin_days?: number; spotlights_per_month?: number; whatsapp_broadcast?: boolean;
  posts_per_month?: number; videos_per_month?: number; excel_import?: boolean; home_banner?: boolean; stats_level?: string;
  max_staff?: number | null; max_projects?: number | null;
};
export const PLAN_AUDIENCES = [
  { id: "owner", label: "مالك — بيع" },
  { id: "owner_rent", label: "مالك — إيجار" },
  { id: "owner_summer", label: "مالك — مصيف" },
  { id: "individual", label: "مسوّق / وسيط فرد" },
  { id: "company", label: "شركة بروكر أو تسويق" },
  { id: "developer", label: "مطوّر" },
] as const;
export const PLAN_MONTHS = [1, 3, 6, 12] as const;
export const PLAN_MONTHS_LABEL: Record<number, string> = { 1: "شهر", 3: "3 شهور", 6: "6 شهور", 12: "سنة" };
const SUPPORT_LABEL: Record<string, string> = { normal: "دعم فني", priority: "دعم فني بأولوية", dedicated: "مسؤول حساب خاص بيك" };
const STATS_LABEL: Record<string, string> = { basic: "إحصائيات أساسية (الظهور والمشاهدات والطلبات)", full: "إحصائيات كاملة لكل إعلان", report: "إحصائيات كاملة + تقرير شهري على واتساب" };
const times = (n: number, one: string, two: string, many: string) => (n === 1 ? one : n === 2 ? two : `${n} ${many}`);
/** The price of a plan for a term, after the term discount (same rule as the database's plan_price). */
export const planTermPrice = (monthly: number, months: number, discounts: Record<number, number>) =>
  Math.round(monthly * months * (100 - (discounts[months] ?? 0)) / 100);

/** What a listing plan gives, in words (numbers come from the plan, extra perks from its features). */
export function listingPlanLines(p: ListingPlanInfo) {
  const dev = p.audience === "developer";
  return [
    dev ? (p.max_projects == null ? "مشروعات وكمبوندات من غير حد" : times(p.max_projects, "مشروع أو كمبوند واحد", "مشروعين أو كمبوندين", "مشروعات وكمبوندات")) + " بوحدات من غير حد"
      : p.max_properties === 1 ? "إعلان واحد ظاهر" : p.max_properties === 2 ? "إعلانين ظاهرين في نفس الوقت" : `${p.max_properties} إعلان ظاهرين في نفس الوقت`,
    ...(p.max_staff != null && p.max_staff > 0 ? [`فريق لحد ${p.max_staff} (مديرين ومبيعات)`] : []),
    p.listing_days ? `كل إعلان ظاهر ${p.listing_days} يوم وتقدر تجدّده` : "الإعلانات ظاهرة طول مدة الباقة",
    ...(p.support_level ? [SUPPORT_LABEL[p.support_level] ?? "دعم فني"] : []),
    ...(p.verified_badge ? ["علامة «متحقق ✓» على حسابك وإعلاناتك"] : []),
    ...(p.featured_slots > 0 && p.pin_days ? [`تثبيت ${times(p.featured_slots, "إعلان", "إعلانين", "إعلانات")} على الواجهة ${p.pin_days >= 28 ? "طول الشهر" : `${p.pin_days} يوم`}`]
      : p.featured_slots > 0 ? [p.featured_slots === 1 ? "إعلان مميز واحد" : `${p.featured_slots} إعلانات مميزة`] : []),
    ...(p.spotlights_per_month ? [`«عرض للكل» في شريط الموقع ${p.spotlights_per_month >= 4 ? "كل أسبوع" : times(p.spotlights_per_month, "مرة في الشهر", "مرتين في الشهر", "مرات في الشهر")}`] : []),
    ...(p.whatsapp_broadcast ? ["رسايل واتساب للعملاء المهتمين بالمنطقة"] : []),
    ...(p.videos_per_month ? [times(p.videos_per_month, "فيديو", "2 فيديو", "فيديوهات") + " على صفحات فاليو عقار كل شهر"] : []),
    ...(p.posts_per_month ? [times(p.posts_per_month, "بوست", "2 بوست", "بوستات") + " على صفحات فاليو عقار كل شهر"] : []),
    ...(p.excel_import ? ["رفع العقارات والوحدات من Excel"] : []),
    ...(p.home_banner ? ["بانر في الصفحة الرئيسية"] : []),
    ...(p.stats_level ? [STATS_LABEL[p.stats_level] ?? ""] : []),
    ...(p.features ?? []),
  ].filter(Boolean);
}

/** What a service plan gives, in words. */
export function servicePlanLines(p: { monthly_requests: number | null; max_photos: number; priority: number; features: string[] }) {
  return [
    p.monthly_requests == null ? "طلبات من غير حد في الشهر" : `لحد ${p.monthly_requests} طلب في الشهر`,
    `لحد ${p.max_photos} صورة من شغلك في ملفك`,
    ...(p.features ?? []),
  ];
}

/** Whole stars out of 5 as text, for cards. */
export const starsText = (n: number) => "★".repeat(Math.round(n)) + "☆".repeat(5 - Math.round(n));

/** Short names for the services directory groups (/services), keyed by the group's full title written in the request. */
const SERVICE_SHORT: [string, string][] = [
  ["مكاتب هندسية", "مكاتب هندسية"], ["شركات مقاولات", "مقاولات وتشطيبات"], ["صنايعية", "صنايعية"], ["شركات التصوير", "تصوير وميديا"],
];

/** What the request is about, by name: a service from the services directory, shared housing, the brokers' market,
 * a price estimate, a compound or project — otherwise the plain kind («طلب عقار» …). These forms all save kind = request,
 * so the name comes from the first part of the details they write (old requests read correctly too). */
export function leadKindLabel(l: { kind: string; details?: string | null; compound_id?: string | null; project_id?: string | null }) {
  const d = l.details ?? "";
  if (d.startsWith("دليل الخدمات")) {
    const [, role = "", group = ""] = d.split(" — ");
    const name = SERVICE_SHORT.find(([k]) => group.startsWith(k))?.[1] ?? (group || "خدمات");
    return `${role === "مقدم خدمة" ? "مقدم خدمة" : "طلب خدمة"} — ${name}`;
  }
  if (d.startsWith("سكن مشترك") || d.startsWith("سوق الوسطاء")) {
    const [head = "", who] = d.split(" — ");
    return `${head.replace(" (قريبًا)", "")}${who ? ` — ${who}` : ""}`;
  }
  if (d.startsWith("طلب تقييم")) return "طلب تقييم";
  if (l.kind === "request" && l.compound_id) return "طلب كمبوند";
  if (l.kind === "request" && l.project_id) return "طلب مشروع";
  return LEAD_KINDS[l.kind] ?? l.kind;
}

/** The 10-stage customer pipeline, in order. */
export const STAGES: Record<string, string> = {
  new: "جديد",
  contacted: "تم التواصل",
  qualified: "مؤهل",
  visit_scheduled: "تم تحديد زيارة",
  visited: "تمت الزيارة",
  reserved: "حجز",
  contracted: "عقد",
  sold: "بيع مؤكد",
  lost: "لم يكتمل",
  postponed: "مؤجل",
};
/** Stage name for a lead; the final stage reads "إيجار مؤكد" for rent / summer customers. */
export const stageLabel = (stage: string, purpose?: string | null) =>
  stage === "sold" && (purpose === "rent" || purpose === "summer") ? "إيجار مؤكد" : STAGES[stage] ?? stage;
export const DEAL_TYPE_LABEL: Record<string, string> = { sale: "بيع", rent: "إيجار شهري", summer: "مصيف" };
/** Stages that need extra data (and documents) before a lead can enter them — set from the lead's page. */
export const STAGES_WITH_DATA = ["visit_scheduled", "reserved", "contracted", "sold", "lost", "postponed"];
/** Finished leads: no follow-up reminders. */
export const CLOSED_STAGES = ["sold", "lost"];

export const REVIEW: Record<"draft" | "pending" | "approved" | "rejected", { label: string; cls: string }> = {
  draft: { label: "مسودة", cls: "bg-secondary text-primary" },
  pending: { label: "قيد المراجعة", cls: "bg-teal-soft text-primary" },
  approved: { label: "معتمد", cls: "bg-primary text-primary-foreground" },
  rejected: { label: "مرفوض", cls: "bg-destructive/10 text-destructive" },
};

export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("");
/** The public listing code shown on cards and sent in WhatsApp messages. */
export const listingCode = (n: number) => `VA-${n}`;

/** Ready WhatsApp text about one listing: code, short description, price and link. */
export function listingMessage(p: Pick<Property, "id" | "title" | "type" | "status" | "city" | "area" | "size" | "rooms" | "price" | "priceUnit" | "code" | "installments">) {
  const en = getLang() === "en";
  const place = p.area && p.area !== p.city ? `${p.area}، ${p.city}` : p.city || p.area;
  const purpose = p.status === "بيع" ? (en ? "for sale" : "للبيع") : p.status === "إيجار" ? (en ? "for rent" : "للإيجار") : (en ? "summer rental" : "مصيف");
  const bits = [`${p.type} ${purpose}`, place, p.size ? `${p.size} ${en ? "m²" : "م²"}` : "", p.rooms ? `${p.rooms} ${en ? "rooms" : "غرف"}` : ""].filter(Boolean).join(" · ");
  const price = p.price ? `${formatPrice(p.price)} ${en ? "EGP" : "ج.م"}${p.priceUnit === "night" ? (en ? " / night" : " / الليلة") : p.priceUnit === "month" ? (en ? " / month" : " / شهريًا") : ""}` : "";
  const inst = p.installments ? (en ? " (installments available)" : " (متاح تقسيط)") : "";
  // Always the public domain, even when the page is opened from a preview or editor address.
  const url = `${SITE_URL}/properties/${p.id}`;
  return [
    en ? `Hello, I am asking about listing ${p.code ?? ""}`.trim() + ":" : `مرحبًا، أستفسر عن العقار${p.code ? ` كود ${p.code}` : ""}:`,
    bits, price + inst, url,
  ].filter(Boolean).join("\n");
}

/**
 * A WhatsApp inquiry with the unit's code and page link (mall, industrial, project and compound units): the bot reads
 * the code and hands the chat to the unit's owner. Always the public domain, like listingMessage.
 */
/** A project (VP-12) or compound (VC-12) unit's public code (release 49); null before the release is applied. */
export function unitCodeOf(prefix: "VP" | "VC", u: object) {
  const n = (u as { unit_no?: number | null }).unit_no;
  return n != null ? `${prefix}-${n}` : null;
}

export function withUnitCode(message: string, code: string | null | undefined, path: string) {
  const label = getLang() === "en" ? "code" : "كود";
  return [code ? `${message} — ${label} ${code}` : message, `${SITE_URL}${path}`].join("\n");
}

/** wa.me needs the international form: Egyptian mobiles saved as 01XXXXXXXXX become 201XXXXXXXXX. */
const waDigits = (num: string) => {
  const d = num.replace(ARABIC_DIGITS, latinDigit).replace(/\D/g, "").replace(/^00/, "");
  return /^01[0125]\d{8}$/.test(d) ? "2" + d : d;
};
export const waLink = (num: string | null | undefined, text: string) =>
  `https://wa.me/${waDigits(num || WHATSAPP_NUMBER)}?text=${encodeURIComponent(text)}`;

export const formatPrice = (n: number) => new Intl.NumberFormat(getLang() === "en" ? "en-US" : "ar-EG").format(n);
export const formatDate = (d: string) =>
  new Intl.DateTimeFormat(getLang() === "en" ? "en-US" : "ar-EG", { day: "numeric", month: "long", year: "numeric" }).format(new Date(d));

/** Upload an image (plus its 640px card copy) to the user's private folder and return a long-lived signed URL. */
/** maxSide: longest side of the stored photo (default 1600). */
export async function uploadImage(file: File, maxSide?: number) {
  // Fresh session first: an expired login shows up as a confusing storage permission error.
  const { data: sess } = await supabase.auth.getSession();
  let userId = sess.session?.user.id;
  if (!userId || (sess.session!.expires_at ?? 0) * 1000 < Date.now() + 60_000) userId = (await supabase.auth.refreshSession()).data.session?.user.id;
  if (!userId) throw new UploadError("سجّل دخول الأول عشان ترفع صور");
  const body = await prepareImage(file, maxSide);
  const base = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  try {
    const url = await storeImage(`${base}.${extensionFor(body.type)}`, body);
    // The card copy is a bonus: if it fails, cards just show the full photo.
    const small = await prepareImage(file, THUMB_SIDE, 0.75).then((b) => storeImage(`${base}-sm.${extensionFor(b.type)}`, b)).catch(() => null);
    return small ? withThumb(url, small) : url;
  } catch (e) {
    throw new UploadError(uploadErrorMessage(e));
  }
}

/** Upload one prepared image to the media bucket and return a 10-year signed URL. */
export async function storeImage(path: string, body: Blob) {
  const { error } = await supabase.storage.from("media").upload(path, body, { contentType: body.type, cacheControl: "31536000" });
  if (error) throw error;
  const { data, error: e2 } = await supabase.storage.from("media").createSignedUrl(path, 60 * 60 * 24 * 365 * 10);
  if (e2) throw e2;
  return data.signedUrl;
}

/** Where a lead came from. The original source is fixed; changes are logged on the lead. */
export const LEAD_SOURCES: Record<string, string> = {
  website: "الموقع",
  whatsapp: "واتساب",
  facebook: "فيسبوك",
  instagram: "إنستجرام",
  tiktok: "تيك توك",
  google_ads: "إعلانات جوجل",
  referral: "ترشيح / إحالة",
  phone_call: "مكالمة",
  walk_in: "زيارة المكتب",
  manual: "إدخال يدوي",
  excel: "ملف Excel",
  other: "أخرى",
};

/** Customer-facing lead number, e.g. VA-000123. */
export const leadNo = (n: number | null | undefined) => (n ? `VA-${String(n).padStart(6, "0")}` : "VA-—");

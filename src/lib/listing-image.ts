// The brand image of a listing that has no photo (2026-12-14): its details on the Value Aqar navy glass design, drawn
// by listing-image.server.ts. It is the listing's photo on the site and its card on social media. Pure, so it is tested.
import { LISTING_IMAGE_DESIGN, FINISHING_LABEL, FURNISHED_LABEL, PRICE_UNIT_LABEL, PURPOSE_LABEL, hasFinishing, listingCode } from "@/components/site/data";

/** The properties columns the image needs. */
export type ListingImageRow = {
  id: string;
  listing_no: number | null;
  /** The title the owner wrote («شقة للبيع بالتقسيط»): the image's headline. */
  title?: string | null;
  type: string;
  status: string;
  city: string;
  area: string;
  size: number | null;
  rooms: number | null;
  baths: number | null;
  floor?: string | null;
  price: number | null;
  price_unit: string | null;
  finishing: string | null;
  payment_method: string | null;
  down_payment: number | null;
  installment_years: number | null;
  furnished?: string | null;
  is_assignment?: boolean | null;
};
export const LISTING_IMAGE_COLS =
  "id, listing_no, title, type, status, city, area, size, rooms, baths, floor, price, price_unit, finishing, payment_method, down_payment, installment_years, furnished, is_assignment";

export type ImageCell = { icon: "area" | "rooms" | "baths" | "floor"; value: string; label: string };
export type ListingImage = {
  /** Glowing capsule, top-left on the post («للبيع»). */
  purpose: string;
  /** Big title: the listing's title; without one, the type (plus «سوبر لوكس» when it is). */
  headline: string;
  /** City - area, or the mall's name. */
  place: string;
  code: string;
  /** Up to 4 glass boxes: area, rooms, baths, floor (only what the listing has). */
  cells: ImageCell[];
  /** Up to 3 capsules: finishing, payment, furnishing. */
  chips: string[];
  priceLabel: string;
  price: string;
  /** Under the price: the installment plan («مقدم 20% والباقي على 5 سنين»). */
  payment: string;
};

/** Latin digits read better on an image: 4,850,000 */
const fmt = (n: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(n);
const fmtSize = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const years = (n: number) => (n === 1 ? "سنة" : n === 2 ? "سنتين" : n <= 10 ? `${n} سنين` : `${n} سنة`);
const isInstallment = (l: ListingImageRow) => l.status === "بيع" && (l.payment_method === "installment" || l.payment_method === "both");

export function listingImage(l: ListingImageRow, groupName?: string | null): ListingImage {
  const superLux = l.finishing === "super_lux" && hasFinishing(l.type);
  const cells: ImageCell[] = [];
  if (l.size) cells.push({ icon: "area", value: `${fmtSize(Number(l.size))} م²`, label: "المساحة" });
  if (l.rooms) cells.push({ icon: "rooms", value: String(l.rooms), label: "غرف" });
  if (l.baths) cells.push({ icon: "baths", value: String(l.baths), label: "حمام" });
  const floor = (l.floor ?? "").trim();
  if (floor && floor.length <= 8) cells.push({ icon: "floor", value: floor, label: "الدور" });

  const chips: string[] = [];
  if (l.finishing && !superLux && hasFinishing(l.type) && FINISHING_LABEL[l.finishing]) chips.push(FINISHING_LABEL[l.finishing]!);
  if (l.status === "بيع" && !l.is_assignment) {
    if (l.payment_method === "installment") chips.push("تقسيط");
    else if (l.payment_method === "both") chips.push("كاش أو تقسيط");
    else if (l.payment_method === "cash") chips.push("كاش");
  }
  if (l.status !== "بيع" && l.furnished && l.furnished !== "unfurnished" && FURNISHED_LABEL[l.furnished]) chips.push(FURNISHED_LABEL[l.furnished]!);

  let payment = "";
  if (isInstallment(l) && !l.is_assignment) {
    const pct = l.down_payment && l.price ? Math.round((Number(l.down_payment) / Number(l.price)) * 100) : 0;
    const down = pct > 0 && pct < 100 ? `مقدم ${pct}%` : l.down_payment ? `مقدم ${fmt(Number(l.down_payment))} ج.م` : "";
    const rest = l.installment_years ? `${down ? "والباقي " : "تقسيط "}على ${years(l.installment_years)}` : "";
    payment = [down, rest].filter(Boolean).join(" ");
  }

  const unit = l.price_unit ? (PRICE_UNIT_LABEL[l.price_unit] ?? "") : l.status === "إيجار" ? PRICE_UNIT_LABEL["month"]! : "";
  const where = [l.city, l.area && l.area !== l.city ? l.area : ""].filter(Boolean).join(" - ");
  return {
    purpose: l.is_assignment ? "تنازل" : (PURPOSE_LABEL[l.status] ?? ""),
    headline: (l.title ?? "").replace(/\s+/g, " ").trim() || (superLux ? `${l.type} سوبر لوكس` : l.type),
    place: groupName ? `${groupName} - ${l.city}` : where,
    code: l.listing_no != null ? listingCode(l.listing_no) : "",
    cells: cells.slice(0, 4),
    chips: chips.slice(0, 3),
    priceLabel: l.price ? (l.status === "بيع" ? "السعر" : "الإيجار") : "",
    price: l.price ? `${fmt(Number(l.price))} ج.م${unit}` : "السعر عند التواصل",
    payment,
  };
}

/** Changes whenever anything on the image changes (and with the design version), so a stored copy is never stale. */
export const IMAGE_VERSION = LISTING_IMAGE_DESIGN;
export function imageKey(img: ListingImage): string {
  const s = `${IMAGE_VERSION}|${JSON.stringify(img)}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}


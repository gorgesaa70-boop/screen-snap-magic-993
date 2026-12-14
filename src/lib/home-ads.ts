import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

/** One row of «إعلانات الرئيسية» (release 75). */
export type HomeAd = Tables<"home_ads">;
export type HomeAdDraft = Omit<HomeAd, "id" | "created_at" | "updated_at" | "created_by">;

export const HOME_ADS_KEY = ["home-ads"] as const;

/** Only switched-on ads inside their dates come back for visitors (RLS); admins also get the rest, so filter with isLiveAd. */
export async function fetchHomeAds(): Promise<HomeAd[]> {
  const { data, error } = await supabase.from("home_ads").select("*").order("sort_order").order("created_at");
  // Before release 75 the table doesn't exist: no ads, never a broken home page.
  if (error) return [];
  return data ?? [];
}

export function isLiveAd(a: Pick<HomeAd, "is_active" | "starts_at" | "ends_at">, now = Date.now()) {
  if (!a.is_active) return false;
  if (a.starts_at && Date.parse(a.starts_at) > now) return false;
  if (a.ends_at && Date.parse(a.ends_at) <= now) return false;
  return true;
}

/** Text in the visitor's language; English falls back to Arabic when it is empty. */
export function adText(a: HomeAd | HomeAdDraft, lang: "ar" | "en") {
  const pick = (ar: string | null, en: string | null) => (lang === "en" && en?.trim() ? en.trim() : (ar ?? "").trim());
  const linesEn = a.card_lines_en.map((l) => l.trim()).filter(Boolean);
  return {
    title: pick(a.title_ar, a.title_en),
    highlight: pick(a.highlight_ar, lang === "en" && a.title_en?.trim() ? a.highlight_en : null),
    body: pick(a.body_ar, a.body_en),
    lines: (lang === "en" && linesEn.length ? linesEn : a.card_lines_ar.map((l) => l.trim()).filter(Boolean)).slice(0, 3),
  };
}

/** The title split so the highlight word (green) sits where it appears, or at the end when it isn't in the title. */
export function titleParts(title: string, highlight: string): [string, string, string] {
  const h = highlight.trim();
  if (!h) return [title, "", ""];
  const i = title.lastIndexOf(h);
  if (i < 0) return [`${title} `, h, ""];
  return [title.slice(0, i), h, title.slice(i + h.length)];
}

type Pt = readonly [number, number];
export type Quad = readonly [Pt, Pt, Pt, Pt]; // top-left, top-right, bottom-right, bottom-left

/**
 * CSS matrix3d that maps a w×h box (transform-origin 0 0) onto a quad: how a flat photo is laid into a
 * tilted glass pane of the design. Projective square→quad mapping (Heckbert).
 */
export function quadMatrix(w: number, h: number, q: Quad): string {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = den ? (dx3 * dy2 - dx2 * dy3) / den : 0;
  const k = den ? (dx1 * dy3 - dx3 * dy1) / den : 0;
  const a = x1 - x0 + g * x1, b = x3 - x0 + k * x3;
  const d = y1 - y0 + g * y1, e = y3 - y0 + k * y3;
  const m = [a / w, d / w, 0, g / w, b / h, e / h, 0, k / h, 0, 0, 1, 0, x0, y0, 0, 1];
  return `matrix3d(${m.map((n) => +n.toFixed(8)).join(",")})`;
}

/** Where things sit on the 2000×1125 design canvas (public/home-ads/*, every layer is a full canvas). */
export const STAGE = { w: 2000, h: 1125, mobileW: 1290 } as const;
export const MAIN_SLOT: Quad = [[622, 100], [972, 198], [972, 690], [622, 692]];
/**
 * Moves each corner of a quad inward by d px along both of its edges: the photo sits inside the glass pane
 * and the pane's rim and round corners stay visible around it.
 */
export function insetQuad(q: Quad, d: number): Quad {
  const unit = (p: Pt, r: Pt): Pt => { const l = Math.hypot(r[0] - p[0], r[1] - p[1]) || 1; return [(r[0] - p[0]) / l, (r[1] - p[1]) / l]; };
  return q.map((p, k) => {
    const next = q[(k + 1) % 4]!, prev = q[(k + 3) % 4]!;
    const u = unit(p, next), v = unit(p, prev);
    return [Math.round((p[0] + d * (u[0] + v[0])) * 10) / 10, Math.round((p[1] + d * (u[1] + v[1])) * 10) / 10] as Pt;
  }) as unknown as Quad;
}
/**
 * The four panes right of the big one, measured on frames.webp. The two left ones start after the big frame's
 * rim (they sit behind it) and the two right ones after the left ones' rim; then inset so the glass shows.
 */
export const SIDE_SLOTS: Quad[] = ([
  [[984, 242], [1128, 275], [1128, 455], [984, 449]],
  [[1133, 311], [1240, 332], [1240, 480], [1133, 469]],
  [[984, 455], [1128, 472], [1128, 667], [984, 665]],
  [[1133, 487], [1242, 500], [1242, 665], [1133, 665]],
] as Quad[]).map((q) => insetQuad(q, 7));
export const STRIP_SLOTS: Quad[] = [
  [[540, 745], [668, 748], [668, 935], [540, 948]],
  [[732, 762], [820, 765], [820, 905], [732, 912]],
  [[880, 765], [962, 768], [962, 925], [880, 932]],
  [[1015, 730], [1108, 732], [1108, 880], [1015, 890]],
  [[1148, 750], [1238, 750], [1238, 862], [1148, 868]],
];
/** The dark card on the panel, over its three glass bars. */
export const CARD_SLOT: Quad = [[125, 262], [500, 312], [500, 528], [125, 505]];

/** A box with the quad's own proportions, so a photo set to cover keeps its shape before it is tilted. */
export function slotBox(q: Quad) {
  const len = (p: Pt, r: Pt) => Math.hypot(r[0] - p[0], r[1] - p[1]);
  return { w: Math.round((len(q[0], q[1]) + len(q[3], q[2])) / 2), h: Math.round((len(q[0], q[3]) + len(q[1], q[2])) / 2) };
}

/** A light colour (relative luminance over 0.55) needs dark text on it. */
export function isLightColor(hex: string | null | undefined) {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex ?? "");
  if (!m) return false;
  const lin = (v: string | undefined) => { const c = parseInt(v ?? "0", 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin(m[1]) + 0.7152 * lin(m[2]) + 0.0722 * lin(m[3]) > 0.55;
}

/** The ad background (release 76): a photo wins over a colour; with neither, the default dark one from the stylesheet. */
export function adBackground(a: Pick<HomeAdDraft, "bg_color" | "bg_image">): { kind: "default" | "color" | "image"; className: string; style: Record<string, string> } {
  if (a.bg_image) return { kind: "image", className: "ha-bgimg", style: { "--ha-bg": `url("${a.bg_image.replace(/"/g, "%22")}")` } };
  if (a.bg_color && /^#[0-9a-f]{6}$/i.test(a.bg_color))
    return { kind: "color", className: isLightColor(a.bg_color) ? "ha-bgcolor ha-light" : "ha-bgcolor", style: { background: a.bg_color } };
  return { kind: "default", className: "", style: {} };
}

export const EMPTY_AD: HomeAdDraft = {
  is_active: true, sort_order: 0, starts_at: null, ends_at: null, logo_url: null,
  title_ar: "", title_en: null, highlight_ar: null, highlight_en: null, body_ar: null, body_en: null,
  card_lines_ar: [], card_lines_en: [], link_url: null, main_image: null, side_images: [], strip_images: [],
  bg_color: null, bg_image: null, replay_seconds: 10,
};

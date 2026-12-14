// Draws a listing's brand image (no photo): navy background with mint light and a skyline drawing, the 3D logo on a
// dark glass tile, the type and place, glass boxes for the details, the price panel and the code. Two sizes: «post»
// (1080×1350, social media) and «site» (1200×900, the site's 4:3 cards: boxes on the right, price on the left).
// Text is SVG rendered by resvg (Arabic shaping, right-to-left); the glass blurs the background under it.
import type { ListingImage } from "@/lib/listing-image";
import { blur, engines } from "@/lib/social-card.server";

export type ImageSize = "post" | "site";
export const IMAGE_DIM: Record<ImageSize, { w: number; h: number }> = { post: { w: 1080, h: 1350 }, site: { w: 1200, h: 900 } };

type Box = { x: number; y: number; w: number; h: number };
type Assets = { fonts: Uint8Array[]; logo: Uint8Array; logoW: number; logoH: number };
type Resvg = typeof import("@resvg/resvg-wasm").Resvg;

const MINT = "#76C7B0", GLOW = "#ACF4E5", WHITE = "#F4F7FA", SOFT_MINT = "#7FC4B6";
const RLM = "‏";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** Rough text width in Cairo (no font metrics on the server). */
const tw = (s: string, size: number) => Math.ceil(s.length * size * 0.5);
/** Splits a title into at most 2 lines of up to `max` characters, on spaces; what does not fit ends in «…». */
function wrap(s: string, max: number): string[] {
  if (s.length <= max) return [s];
  const words = s.split(" ");
  let a = "";
  while (words.length && (a ? a.length + 1 : 0) + words[0]!.length <= max) a = a ? `${a} ${words.shift()}` : words.shift()!;
  if (!a) return [fit(s, max)];
  return [a, fit(words.join(" "), max)];
}
const fit = (s: string, max: number) => (s.length <= max ? s : `${s.slice(0, max - 1).replace(/[\s\-–—·,،]+$/, "")}…`);

/** Where everything sits. */
type Layout = {
  frame: Box & { r: number };
  logo: Box & { r: number };
  chip: Box | null;
  head: { x: number; y: number; anchor: "end" | "middle"; sizes: [number, number, number] };
  place: { x: number; y: number; size: number; anchor: "end" | "middle" };
  /** The vertical band the details panel, capsules and price share. */
  band: { top: number; bottom: number };
  panel: { x: number; w: number; pad: number; gap: number; rowH: number };
  chips: { h: number; size: number };
  price: { w: number; h: number; label: number; price: [number, number]; payment: number };
  code: { y: number; size: number } | null;
  tagline: { y: number; size: number } | null;
  /** Site size: the boxes panel on the right, capsules + price + code stacked on the left around this centre. */
  side: { leftCx: number } | null;
  cell: { icon: number; value: number; label: number; valueSize: [number, number]; labelSize: number };
};

const POST: Layout = {
  frame: { x: 41, y: 41, w: 998, h: 1270, r: 34 },
  logo: { x: 643, y: 73, w: 365, h: 126, r: 22 },
  chip: { x: 91, y: 100, w: 171, h: 74 },
  head: { x: 983, y: 316, anchor: "end", sizes: [76, 66, 56] },
  place: { x: 934, y: 382, size: 33, anchor: "end" },
  band: { top: 429, bottom: 1212 },
  panel: { x: 139, w: 802, pad: 30, gap: 23, rowH: 184 },
  chips: { h: 58, size: 30 },
  price: { w: 532, h: 184, label: 46, price: [64, 52], payment: 160 },
  code: { y: 1250, size: 30 },
  tagline: { y: 1279, size: 24 },
  side: null,
  cell: { icon: 44, value: 120, label: 164, valueSize: [58, 70], labelSize: 27 },
};

const SITE: Layout = {
  frame: { x: 30, y: 30, w: 1140, h: 840, r: 30 },
  logo: { x: 430, y: 56, w: 340, h: 116, r: 22 },
  chip: null,
  head: { x: 600, y: 252, anchor: "middle", sizes: [66, 58, 50] },
  place: { x: 600, y: 302, size: 28, anchor: "middle" },
  band: { top: 340, bottom: 846 },
  panel: { x: 620, w: 480, pad: 20, gap: 16, rowH: 150 },
  chips: { h: 50, size: 26 },
  price: { w: 450, h: 170, label: 42, price: [54, 44], payment: 146 },
  code: { y: 0, size: 26 },
  tagline: null,
  side: { leftCx: 350 },
  cell: { icon: 38, value: 100, label: 134, valueSize: [44, 50], labelSize: 23 },
};
const LAYOUT: Record<ImageSize, Layout> = { post: POST, site: SITE };


/** Panel, capsules and price stacked in the band, centred vertically. The boxes go two to a row: 1 → full width,
 *  2 → side by side, 3 → two side by side and the third under them as wide as both, 4 → two above two. */
function stack(img: ListingImage, L: Layout, W: number) {
  const n = img.cells.length;
  const cols = n === 0 ? 0 : n === 1 ? 1 : 2;
  const rows = cols ? Math.ceil(n / cols) : 0;
  const panelH = rows ? 2 * L.panel.pad + rows * L.panel.rowH + (rows - 1) * L.panel.gap : 0;
  const gap1 = 34, gap2 = 32;
  const chipsH = img.chips.length ? L.chips.h : 0;
  const band = L.band.bottom - L.band.top;
  let panel: (Box & { r: number }) | null, chipsY: number, price: Box & { r: number }, cx0: number, codeY: number;
  if (L.side) {
    // Site: the boxes on the right; capsules, price and code on the left. Each column centred in the band.
    const panelX = panel0(L, panelH, (band - panelH) / 2);
    panel = panelX;
    const codeH = img.code ? 44 : 0;
    const left = chipsH + (chipsH ? 26 : 0) + L.price.h + codeH;
    let y = L.band.top + Math.max(0, (band - left) / 2);
    chipsY = chipsH ? y : 0;
    if (chipsH) y += chipsH + 26;
    cx0 = L.side.leftCx;
    price = { x: cx0 - L.price.w / 2, y, w: L.price.w, h: L.price.h, r: 24 };
    codeY = y + L.price.h + 40;
  } else {
    const total = panelH + (panelH && chipsH ? gap1 : 0) + chipsH + ((panelH || chipsH) ? gap2 : 0) + L.price.h;
    let y = L.band.top + Math.max(0, (band - total) / 2);
    panel = panel0(L, panelH, y - L.band.top);
    if (panelH) y += panelH + (chipsH ? gap1 : gap2);
    chipsY = chipsH ? y : 0;
    if (chipsH) y += chipsH + gap2;
    cx0 = W / 2;
    price = { x: (W - L.price.w) / 2, y, w: L.price.w, h: L.price.h, r: 24 };
    codeY = L.code?.y ?? 0;
  }
  const cells: Box[] = [];
  if (panel) {
    const cw = (panel.w - 2 * L.panel.pad - L.panel.gap * (cols - 1)) / cols;
    for (let i = 0; i < n; i++) {
      const col = i % cols, row = Math.floor(i / cols);
      const y = panel.y + L.panel.pad + row * (L.panel.rowH + L.panel.gap);
      // A last box alone in its row spans the whole row; otherwise the first box is on the right (Arabic order).
      if (cols === 2 && row === rows - 1 && n % 2 === 1) cells.push({ x: panel.x + L.panel.pad, y, w: panel.w - 2 * L.panel.pad, h: L.panel.rowH });
      else cells.push({ x: panel.x + panel.w - L.panel.pad - (col + 1) * cw - col * L.panel.gap, y, w: cw, h: L.panel.rowH });
    }
  }
  const chipW = img.chips.map((c) => tw(c, L.chips.size) + 78);
  const chipsTotal = chipW.reduce((a, b) => a + b, 0) + 22 * (img.chips.length - 1);
  let cx = cx0 + chipsTotal / 2;
  const chips = img.chips.map((text, i) => { cx -= chipW[i]!; const b = { x: cx, y: chipsY, w: chipW[i]!, h: L.chips.h, text }; cx -= 22; return b; });
  return { panel, cells, chips, price, cx: cx0, codeY };
}
const panel0 = (L: Layout, h: number, offset: number) => (h ? { x: L.panel.x, y: L.band.top + offset, w: L.panel.w, h, r: 28 } : null);

const ICON_BG = "#2D4261";
function icon(k: string, cx: number, cy: number, scale: number) {
  const g = (body: string) => `<g transform="translate(${cx - 28 * scale},${cy - 28 * scale}) scale(${scale})" stroke="${MINT}" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round">${body}</g>`;
  switch (k) {
    case "area": return g(`<rect x="6" y="6" width="44" height="44"/><path d="M6 20 20 6M6 34 34 6M6 48 48 6M18 50 50 18M32 50 50 32"/><rect x="1" y="1" width="9" height="9" fill="${ICON_BG}"/><rect x="46" y="1" width="9" height="9" fill="${ICON_BG}"/><rect x="1" y="46" width="9" height="9" fill="${ICON_BG}"/><rect x="46" y="46" width="9" height="9" fill="${ICON_BG}"/>`);
    case "rooms": return g(`<path d="M3 48V12M53 48V12M3 36H53M3 44H53M3 12H53M3 30H53"/><rect x="9" y="22" width="17" height="11" rx="4"/><rect x="30" y="22" width="17" height="11" rx="4"/>`);
    case "baths": return g(`<path d="M3 30H53V35A13 13 0 0 1 40 48H16A13 13 0 0 1 3 35Z"/><path d="M14 48 11 54M42 48 45 54M42 30V9A5 5 0 0 1 52 9V12"/><path d="M47 16 49 19M51 15 53 18M44 18 46 21M49 21 51 24"/>`);
    case "floor": return g(`<path d="M3 52H53V4H41V16H29V28H17V40H3Z"/>`);
    default: return "";
  }
}

/** The background: navy, mint light, curves, skyline. */
function backgroundSvg(w: number, h: number) {
  const towers: [number, number, number, number][] = [
    [61, 1203, 142, 30], [83, 1104, 64, 28], [203, 1108, 121, 28], [324, 1165, 84, 30],
    [696, 973, 135, 26], [731, 952, 70, 0], [831, 1047, 95, 28], [926, 1108, 70, 30], [996, 1160, 60, 30],
  ];
  const sky = towers.map(([x, top, tw0, step]) => {
    let s = `<rect x="${x}" y="${top}" width="${tw0}" height="${1350 - top}"/>`;
    if (step) {
      for (let y = top + 18; y < 1344; y += step) s += `<line x1="${x + 10}" y1="${y}" x2="${x + tw0 - 10}" y2="${y}"/>`;
      s += `<line x1="${x + tw0 / 2}" y1="${top + 10}" x2="${x + tw0 / 2}" y2="1350"/>`;
    } else s += `<line x1="${x + tw0 / 2}" y1="${top - 30}" x2="${x + tw0 / 2}" y2="${top}"/>`;
    return s;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <defs><filter id="b" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="90"/></filter></defs>
  <g transform="scale(${w / 1080},${h / 1350})">
  <rect width="1080" height="1350" fill="#142747"/>
  <ellipse cx="1080" cy="60" rx="300" ry="380" fill="#0B5A57" fill-opacity=".85" filter="url(#b)"/>
  <ellipse cx="1080" cy="650" rx="160" ry="320" fill="#0E5856" fill-opacity=".55" filter="url(#b)"/>
  <ellipse cx="0" cy="1000" rx="260" ry="380" fill="#0B5A57" fill-opacity=".85" filter="url(#b)"/>
  <ellipse cx="0" cy="0" rx="300" ry="420" fill="#04122A" fill-opacity=".95" filter="url(#b)"/>
  <ellipse cx="1080" cy="1350" rx="320" ry="300" fill="#04122A" fill-opacity=".9" filter="url(#b)"/>
  <ellipse cx="540" cy="1380" rx="600" ry="120" fill="#04122A" fill-opacity=".7" filter="url(#b)"/>
  <ellipse cx="380" cy="1180" rx="260" ry="160" fill="#0E4F55" fill-opacity=".55" filter="url(#b)"/>
  <path d="M-20,866 C260,960 700,930 1100,600" stroke="${MINT}" stroke-opacity=".45" stroke-width="2.2" fill="none"/>
  <path d="M1100,440 C1050,560 1000,640 941,696" stroke="${MINT}" stroke-opacity=".45" stroke-width="2.2" fill="none"/>
  <g stroke="${MINT}" stroke-opacity=".17" stroke-width="1.6" fill="none">${sky}</g>
  </g>
</svg>`;
}

function maskSvg(w: number, h: number, L: Layout, s: ReturnType<typeof stack>) {
  const r = (b: Box, rr: number) => `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="${rr}" fill="#fff"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${s.panel ? r(s.panel, s.panel.r) : ""}${r(s.price, s.price.r)}${r(L.logo, L.logo.r)}${s.chips.map((b) => r(b, b.h / 2)).join("")}</svg>`;
}

function overlaySvg(img: ListingImage, size: ImageSize, a: Assets, s: ReturnType<typeof stack>) {
  const L = LAYOUT[size];
  const { w: W, h: H } = IMAGE_DIM[size];
  const post = size === "post";
  const T = (x: number, y: number, sz: number, weight: number, fill: string, text: string, anchor = "middle", op = 1) =>
    `<text x="${x}" y="${y}" font-family="Cairo" font-size="${sz}" font-weight="${weight}" fill="${fill}" fill-opacity="${op}" text-anchor="${anchor}" direction="rtl">${RLM}${esc(text)}</text>`;
  const rect = (b: Box, r: number, fill: string, op: number, stroke = "none", sop = 1, sw = 2, extra = "") =>
    `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="${r}" fill="${fill}" fill-opacity="${op}" stroke="${stroke}" stroke-opacity="${sop}" stroke-width="${sw}" ${extra}/>`;
  const shadow = (b: Box, r: number, op: number, dy: number) => rect({ x: b.x + 8, y: b.y + dy, w: b.w - 16, h: b.h }, r, "#020C1C", op, "none", 1, 0, 'filter="url(#drop)"');
  /** Soft mint glow streaks on the edges, like light catching the glass. */
  const hGlow = (cx: number, y: number, len: number) => `<rect x="${cx - len / 2}" y="${y - 5}" width="${len}" height="10" fill="url(#hg)" filter="url(#soft)"/><rect x="${cx - len / 2}" y="${y - 1.5}" width="${len}" height="3" fill="url(#hg2)"/>`;
  const vGlow = (x: number, cy: number, len: number) => `<rect x="${x - 5}" y="${cy - len / 2}" width="10" height="${len}" fill="url(#vg)" filter="url(#soft)"/><rect x="${x - 1.5}" y="${cy - len / 2}" width="3" height="${len}" fill="url(#vg2)"/>`;

  const logoW = L.logo.w - 48, logoH = (logoW * a.logoH) / a.logoW;
  // One line while it fits big; a longer title goes on two smaller lines, the first one moved up.
  const one = img.headline.length <= (post ? 20 : 26);
  const lines = one ? [img.headline] : wrap(img.headline, post ? 30 : 36);
  const headSize = one ? (img.headline.length <= 10 ? L.head.sizes[0] : img.headline.length <= 16 ? L.head.sizes[1] : L.head.sizes[2]) : post ? 52 : 42;
  const lineH = Math.round(headSize * 1.2);
  // On the site the logo sits right above the title: two lines push the title and the place down instead of up.
  const down = !post && lines.length > 1 ? 30 : 0;
  const headTop = L.head.y + down - (lines.length - 1) * lineH;
  const placeY = L.place.y + (down ? 24 : 0);
  const place = fit(img.place, post ? 40 : 46);
  const pin = (x: number, y: number) => `<g transform="translate(${x},${y})"><path d="M0 0C-11 0-18 8-18 17C-18 30 0 44 0 44S18 30 18 17C18 8 11 0 0 0Z" fill="${MINT}"/><circle cx="0" cy="17" r="6.5" fill="#142747"/></g>`;
  const pinX = L.place.anchor === "end" ? L.place.x + 32 : L.place.x + tw(place, L.place.size) * 0.42 + 20;
  const valueSize = s.cells.length > 2 ? L.cell.valueSize[0] : L.cell.valueSize[1];
  const cellIcon = post ? 0.82 : 0.68;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <defs>
    <linearGradient id="shine" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".10"/><stop offset=".35" stop-color="#fff" stop-opacity=".03"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <linearGradient id="hg" x1="0" x2="1"><stop offset="0" stop-color="${MINT}" stop-opacity="0"/><stop offset=".5" stop-color="${GLOW}" stop-opacity=".9"/><stop offset="1" stop-color="${MINT}" stop-opacity="0"/></linearGradient>
    <linearGradient id="hg2" x1="0" x2="1"><stop offset="0" stop-color="${GLOW}" stop-opacity="0"/><stop offset=".5" stop-color="#E6FFF8"/><stop offset="1" stop-color="${GLOW}" stop-opacity="0"/></linearGradient>
    <linearGradient id="vg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${MINT}" stop-opacity="0"/><stop offset=".5" stop-color="${GLOW}" stop-opacity=".9"/><stop offset="1" stop-color="${MINT}" stop-opacity="0"/></linearGradient>
    <linearGradient id="vg2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${GLOW}" stop-opacity="0"/><stop offset=".5" stop-color="#E6FFF8"/><stop offset="1" stop-color="${GLOW}" stop-opacity="0"/></linearGradient>
    <filter id="soft" x="-20%" y="-200%" width="140%" height="500%"><feGaussianBlur stdDeviation="5"/></filter>
    <filter id="glow" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="7"/></filter>
    <filter id="drop" x="-20%" y="-20%" width="140%" height="160%"><feGaussianBlur stdDeviation="14"/></filter>
  </defs>
  ${rect(L.frame, L.frame.r, "none", 0, "#4F8C93", 0.95, 2.4)}

  ${shadow(L.logo, L.logo.r, 0.55, 12)}
  ${rect(L.logo, L.logo.r, "#0E2238", 0.82, "#5FA7AB", 0.85, 2)}
  ${rect(L.logo, L.logo.r, "url(#shine)", 1)}
  <image href="data:image/png;base64,${b64(a.logo)}" x="${L.logo.x + 24}" y="${L.logo.y + (L.logo.h - logoH) / 2}" width="${logoW}" height="${logoH}"/>

  ${L.chip && img.purpose ? `${rect(L.chip, L.chip.h / 2, "none", 0, MINT, 0.7, 9, 'filter="url(#glow)"')}
  ${rect(L.chip, L.chip.h / 2, "#12284A", 0.6, "#7FCFC2", 1, 3.2)}
  ${T(L.chip.x + L.chip.w / 2, L.chip.y + 50, img.purpose.length > 5 ? 34 : 42, 800, "#7FCFC2", img.purpose)}` : ""}

  ${lines.map((t, i) => T(L.head.x, headTop + i * lineH, headSize, 800, WHITE, t, L.head.anchor)).join("")}
  ${place ? `${pin(pinX, placeY - 32)}${T(L.place.anchor === "end" ? L.place.x : L.place.x - 16, placeY, L.place.size, 600, SOFT_MINT, place, L.place.anchor)}` : ""}

  ${s.panel ? `${shadow(s.panel, s.panel.r, 0.45, 20)}
  ${rect(s.panel, s.panel.r, "#1C3152", 0.72, "#5F8F9A", 0.75, 2)}
  ${rect(s.panel, s.panel.r, "url(#shine)", 1)}
  ${hGlow(s.panel.x + s.panel.w / 2, s.panel.y, s.panel.w * 0.42)}
  ${s.panel.h > 300 && post ? `${vGlow(s.panel.x, s.panel.y + s.panel.h * 0.62, 170)}${vGlow(s.panel.x + s.panel.w, s.panel.y + s.panel.h * 0.62, 170)}` : ""}
  ${s.cells.map((b, i) => {
    const c = img.cells[i]!;
    return `${rect({ x: b.x + 4, y: b.y + 8, w: b.w - 8, h: b.h }, 22, "#020C1C", 0.35, "none", 1, 0, 'filter="url(#drop)"')}
    ${rect(b, 22, "#2E4364", 0.93, "#4C6082", 0.95, 2.2)}
    ${rect(b, 22, "url(#shine)", 1)}
    ${icon(c.icon, b.x + b.w / 2, b.y + L.cell.icon, cellIcon)}
    ${T(b.x + b.w / 2, b.y + L.cell.value, valueSize, 800, WHITE, c.value)}
    ${T(b.x + b.w / 2, b.y + L.cell.label, L.cell.labelSize, 600, SOFT_MINT, c.label)}`;
  }).join("")}` : ""}

  ${s.chips.map((b) => `${rect(b, b.h / 2, "#1F3655", 0.85, "#6FB0B0", 0.95, 2.6)}${rect(b, b.h / 2, "url(#shine)", 1)}${T(b.x + b.w / 2, b.y + b.h * 0.69, L.chips.size, 800, WHITE, b.text)}`).join("")}

  ${shadow(s.price, s.price.r, 0.5, 18)}
  ${rect(s.price, s.price.r, "#2A4062", 0.8, "#5C9899", 0.9, 2.2)}
  ${rect(s.price, s.price.r, "url(#shine)", 1)}
  ${hGlow(s.price.x + s.price.w / 2, s.price.y, s.price.w * 0.41)}
  ${hGlow(s.price.x + s.price.w / 2, s.price.y + s.price.h, s.price.w * 0.56)}
  ${img.priceLabel
    ? `${T(s.cx, s.price.y + L.price.label, post ? 30 : 26, 800, "#71B6AB", img.priceLabel)}
  ${T(s.cx, s.price.y + (img.payment ? L.price.label + (L.price.payment - L.price.label) * 0.62 : s.price.h / 2 + L.price.price[0] * 0.55), img.price.length > 16 ? L.price.price[1] : L.price.price[0], 800, WHITE, img.price)}
  ${img.payment ? T(s.cx, s.price.y + L.price.payment, post ? 27 : 23, 600, SOFT_MINT, fit(img.payment, 34)) : ""}`
    : T(s.cx, s.price.y + s.price.h / 2 + 14, post ? 40 : 34, 800, WHITE, img.price)}

  ${L.code && img.code ? T(s.cx, s.codeY, L.code.size, 800, "#6BC2AE", img.code) : ""}
  ${L.tagline ? T(W / 2, L.tagline.y, L.tagline.size, 600, "#E8EEF4", "عقارك الصح.. بقيمته الصح", "middle", 0.82) : ""}
</svg>`;
}

const b64 = (u: Uint8Array) => {
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};

/** The image's pixels (RGBA). Shared by the server and the sample script. */
export function composeListingImage(R: Resvg, img: ListingImage, size: ImageSize, a: Assets): Uint8Array {
  const L = LAYOUT[size];
  const { w: W, h: H } = IMAGE_DIM[size];
  const s = stack(img, L, W);
  const canvas = Uint8Array.from(new R(backgroundSvg(W, H)).render().pixels);
  // Glass: the background under the panels is swapped for a blurred copy.
  const soft = blur(canvas, W, H, 16);
  const mask = new R(maskSvg(W, H, L, s)).render().pixels;
  for (let i = 0; i < canvas.length; i += 4) {
    const m = mask[i + 3]! / 255;
    if (!m) continue;
    for (let k = 0; k < 3; k++) canvas[i + k] = soft[i + k]! * m + canvas[i + k]! * (1 - m);
  }
  const o = new R(overlaySvg(img, size, a, s), { font: { fontBuffers: a.fonts, defaultFontFamily: "Cairo", loadSystemFonts: false } }).render().pixels;
  for (let i = 0; i < canvas.length; i += 4) {
    const al = o[i + 3]! / 255;
    canvas[i + 3] = 255;
    if (!al) continue;
    for (let k = 0; k < 3; k++) canvas[i + k] = o[i + k]! * al + canvas[i + k]! * (1 - al);
  }
  return canvas;
}

let assets: Promise<Assets> | null = null;
/** Cairo and the 3D logo come from the site's own public folder. */
function loadAssets(origin: string) {
  assets ??= (async () => {
    const get = async (p: string) => {
      const r = await fetch(`${origin}${p}`);
      if (!r.ok) throw new Error(`asset ${p}: ${r.status}`);
      return new Uint8Array(await r.arrayBuffer());
    };
    const [a, b, logo] = await Promise.all([get("/fonts/Cairo-SemiBold.ttf"), get("/fonts/Cairo-ExtraBold.ttf"), get("/logo-3d-clear.png")]);
    const dv = new DataView(logo.buffer, logo.byteOffset);
    return { fonts: [a, b], logo, logoW: dv.getUint32(16), logoH: dv.getUint32(20) };
  })().catch((e) => { assets = null; throw e; });
  return assets;
}

/** The finished image as JPEG bytes. */
export async function renderListingImage(img: ListingImage, size: ImageSize, origin: string): Promise<Uint8Array> {
  const [e, a] = await Promise.all([engines(), loadAssets(origin)]);
  const canvas = composeListingImage(e.Resvg, img, size, a);
  const { w, h } = IMAGE_DIM[size];
  const jpeg = await e.encodeJpeg({ data: new Uint8ClampedArray(canvas.buffer), width: w, height: h, colorSpace: "srgb" } as ImageData);
  return new Uint8Array(jpeg);
}

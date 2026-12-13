// Draws the social post card (release 74, «brand glass»): 1080×1350 (4:5). The photo fills the card; a navy glass frame
// runs around it and a navy glass panel floats over the lower part, both real glass: the photo shows through them,
// blurred, tinted brand navy, with a mint edge. A thin mint curve (the road in the logo) passes behind the panel. No
// buttons or contact icons on the image; the call to action is in the caption.
// Text is SVG rendered by resvg (Arabic shaping + right-to-left); the photo is decoded separately (WebP via jsquash,
// JPEG/PNG by resvg), blurred under the glass in plain JS, and the result is encoded as JPEG. Runs on the server only.
import type { CardFields } from "@/lib/social-post";

export const CARD_W = 1080, CARD_H = 1350;
const W = CARD_W, H = CARD_H;
/** Glass frame width, panel margin inside it, corner radii. */
const F = 34, M = 26, R = 30;
const PANEL = { x: F + M, w: W - 2 * (F + M), h: 410 };
const PANEL_Y = H - F - M - PANEL.h;
const CODE_BOX = { x: F + M, y: F + M + 10, h: 58 };
const LOGO_BOX = { w: 250, h: 100, y: F + M };

const NAVY = "#182B50", INK = "#02162E", MINT = "#76C7B0", TEAL = "#19A487";
/** Inside the panel every text sits in its own glass box, tinted brand green so it stands apart from the navy panel.
 *  The boxes span the panel's full width and share its height evenly, so no wide empty gaps are left. */
const INSET = 20, GAP = 12;
const INNER = { x: PANEL.x + INSET, w: PANEL.w - 2 * INSET };

type Row = "label" | "headline" | "place" | "chips" | "price";
/** Each row's top and height: base heights scaled up to fill the panel from top to bottom. */
function rows(f: CardFields) {
  const base: [Row, number][] = [["label", 46], ["headline", 92], ["place", 50]];
  if (f.chips.length) base.push(["chips", 56]);
  base.push(["price", 72]);
  const free = PANEL.h - 2 * INSET - GAP * (base.length - 1);
  const sum = base.reduce((t, [, h]) => t + h, 0);
  let y = PANEL_Y + INSET;
  const out = {} as Record<Row, { y: number; h: number } | undefined>;
  for (const [k, h0] of base) {
    const h = Math.round((h0 * free) / sum);
    out[k] = { y, h };
    y += h + GAP;
  }
  return out;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** Rough width check: cut long text at a word instead of letting it run off the card. */
const fit = (s: string, max: number) => {
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s\-–—·,،]+$/, "")}…`;
};
/** Rough text width in Cairo (no font metrics on the server): good enough to size the capsules. */
const textW = (s: string, size: number) => Math.ceil(s.length * size * 0.5);
/** Right-to-left mark: makes a line that starts with a number («3 غرف») keep Arabic order. */
const RLM = "‏";

type Assets = { fonts: Uint8Array[]; logo: Uint8Array };

let ready: Promise<{
  Resvg: typeof import("@resvg/resvg-wasm").Resvg;
  decodeWebp: (b: ArrayBuffer) => Promise<ImageData>;
  encodeJpeg: (img: ImageData) => Promise<ArrayBuffer>;
}> | null = null;

/** Loads the WebAssembly modules once per server instance (imported as modules, which Cloudflare Workers require). */
function engines() {
  ready ??= (async () => {
    const resvg = await import("@resvg/resvg-wasm");
    const resvgWasm = (await import("@resvg/resvg-wasm/index_bg.wasm?module")).default;
    await resvg.initWasm(resvgWasm);
    const webp = await import("@jsquash/webp/decode.js");
    const webpWasm = (await import("@jsquash/webp/codec/dec/webp_dec.wasm?module")).default;
    await webp.init(webpWasm);
    const jpeg = await import("@jsquash/jpeg/encode.js");
    const jpegWasm = (await import("@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm?module")).default;
    await jpeg.init(jpegWasm);
    return {
      Resvg: resvg.Resvg,
      decodeWebp: (b: ArrayBuffer) => webp.default(b),
      encodeJpeg: (img: ImageData) => jpeg.default(img, { quality: 86 }),
    };
  })().catch((e) => { ready = null; throw e; });
  return ready;
}

let assets: Promise<Assets> | null = null;
/** Cairo (Arabic) and the logo come from the site's own public folder. */
function loadAssets(origin: string) {
  assets ??= (async () => {
    const get = async (p: string) => {
      const r = await fetch(`${origin}${p}`);
      if (!r.ok) throw new Error(`asset ${p}: ${r.status}`);
      return new Uint8Array(await r.arrayBuffer());
    };
    const [a, b, logo] = await Promise.all([get("/fonts/Cairo-SemiBold.ttf"), get("/fonts/Cairo-ExtraBold.ttf"), get("/logo-mark.png")]);
    return { fonts: [a, b], logo };
  })().catch((e) => { assets = null; throw e; });
  return assets;
}

const b64 = (u: Uint8Array) => {
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};

/** A rounded rectangle as a path (for the frame cut-out). */
const roundRect = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r},${y}H${x + w - r}A${r},${r} 0 0 1 ${x + w},${y + r}V${y + h - r}A${r},${r} 0 0 1 ${x + w - r},${y + h}H${x + r}A${r},${r} 0 0 1 ${x},${y + h - r}V${y + r}A${r},${r} 0 0 1 ${x + r},${y}Z`;
const FRAME_PATH = `M0,0H${W}V${H}H0Z ${roundRect(F, F, W - 2 * F, H - 2 * F, R)}`;

/** The chips share the full row width in equal boxes, first chip on the right. */
function chipBoxes(chips: string[]) {
  const list = chips.slice(0, 4).map((c) => fit(c, 22));
  const n = list.length || 1;
  const w = (INNER.w - GAP * (n - 1)) / n;
  return list.map((text, i) => ({ x: INNER.x + INNER.w - (i + 1) * w - i * GAP, w, text, size: n > 3 ? 23 : 26 }));
}
const codeWidth = (code: string) => textW(code, 24) + 46;

/** Where the glass is: the photo under these shapes gets blurred. */
function maskSvg(f: CardFields) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <path d="${FRAME_PATH}" fill-rule="evenodd" fill="#fff"/>
  <rect x="${PANEL.x}" y="${PANEL_Y}" width="${PANEL.w}" height="${PANEL.h}" rx="${R}" fill="#fff"/>
  ${f.code ? `<rect x="${CODE_BOX.x}" y="${CODE_BOX.y}" width="${codeWidth(f.code)}" height="${CODE_BOX.h}" rx="${CODE_BOX.h / 2}" fill="#fff"/>` : ""}
</svg>`;
}

function overlaySvg(f: CardFields, logo: string, hasPhoto: boolean) {
  const T = (x: number, y: number, size: number, weight: number, fill: string, text: string, anchor = "end", opacity = 1) =>
    `<text x="${x}" y="${y}" font-family="Cairo" font-size="${size}" font-weight="${weight}" fill="${fill}" fill-opacity="${opacity}" text-anchor="${anchor}" direction="rtl">${RLM}${esc(text)}</text>`;
  const glass = (x: number, y: number, w: number, h: number, r: number, tint = 0.5, edge = 2, color = NAVY) => `
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${color}" fill-opacity="${tint}"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="url(#shine)"/>
    <rect x="${x + edge / 2}" y="${y + edge / 2}" width="${w - edge}" height="${h - edge}" rx="${r - edge / 2}" fill="none" stroke="${MINT}" stroke-opacity=".95" stroke-width="${edge}"/>`;
  const right = INNER.x + INNER.w - 26;
  const chips = chipBoxes(f.chips);
  const headline = fit(f.headline, 28);
  const headSize = headline.length > 18 ? 48 : 58;
  const priceSmall = f.price.length > 22;
  const label = fit(f.label, 50), place = fit(f.place, 56);
  const L = rows(f);
  /** A green glass box across the panel's full inner width. */
  const box = (r: { y: number; h: number }, tint: number) => glass(INNER.x, r.y, INNER.w, r.h, Math.min(r.h / 2, 24), tint, 1.5, TEAL);
  /** Text baseline that centres a line of the given size in a row. */
  const mid = (r: { y: number; h: number }, size: number) => r.y + r.h / 2 + size * 0.36;
  const lb = L.label!, hd = L.headline!, pl = L.place!, pr = L.price!, ch = L.chips;
  const logoX = W - F - M - LOGO_BOX.w;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <defs>
    <linearGradient id="shine" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".28" stop-color="#fff" stop-opacity=".05"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="road" x1="0" x2="1"><stop offset="0" stop-color="${MINT}" stop-opacity="0"/><stop offset=".25" stop-color="${MINT}"/><stop offset="1" stop-color="#19A487"/></linearGradient>
    <filter id="soft" x="-20%" y="-20%" width="140%" height="160%"><feGaussianBlur stdDeviation="22"/></filter>
  </defs>
  ${hasPhoto ? `<rect width="${W}" height="${H}" fill="${INK}" fill-opacity=".10"/>` : `<rect width="${W}" height="${H}" fill="#071A34"/>
  <path d="M-40,620 C260,480 560,800 1120,530" stroke="${MINT}" stroke-opacity=".10" stroke-width="90" fill="none"/>
  <circle cx="${W / 2}" cy="430" r="230" fill="${MINT}" fill-opacity=".16" filter="url(#soft)"/>
  <rect x="${W / 2 - 160}" y="270" width="320" height="320" rx="72" fill="#fff"/>
  <rect x="${W / 2 - 160}" y="270" width="320" height="320" rx="72" fill="none" stroke="${MINT}" stroke-width="3"/>
  <image href="${logo}" x="${W / 2 - 125}" y="305" width="250" height="250"/>`}
  <path d="M${F},${PANEL_Y + 70} C${W * 0.3},${PANEL_Y - 150} ${W * 0.62},${PANEL_Y + 40} ${W - F},${PANEL_Y - 110}" stroke="url(#road)" stroke-width="6" stroke-linecap="round" fill="none"/>
  <rect x="${PANEL.x + 10}" y="${PANEL_Y + 26}" width="${PANEL.w - 20}" height="${PANEL.h}" rx="${R}" fill="${INK}" fill-opacity=".38" filter="url(#soft)"/>

  <path d="${FRAME_PATH}" fill-rule="evenodd" fill="${NAVY}" fill-opacity=".52"/>
  <rect x="${F - 1}" y="${F - 1}" width="${W - 2 * F + 2}" height="${H - 2 * F + 2}" rx="${R + 1}" fill="none" stroke="${MINT}" stroke-opacity=".95" stroke-width="2.5"/>
  <rect x="1" y="1" width="${W - 2}" height="${H - 2}" fill="none" stroke="#fff" stroke-opacity=".18" stroke-width="2"/>
  <text x="${W / 2}" y="${H - F / 2 + 7}" font-family="Cairo" font-size="18" font-weight="600" fill="#fff" fill-opacity=".85" text-anchor="middle" letter-spacing="3">valueaqar.com</text>

  ${glass(PANEL.x, PANEL_Y, PANEL.w, PANEL.h, R, 0.5, 2.5)}
  ${box(lb, 0.34)}
  ${T(right, mid(lb, 26), 26, 600, "#fff", label)}
  ${box(hd, 0.3)}
  ${T(right, mid(hd, headSize), headSize, 800, "#fff", headline)}
  ${box(pl, 0.26)}
  <circle cx="${right - 6}" cy="${pl.y + pl.h / 2}" r="8" fill="${MINT}"/>
  ${T(right - 26, mid(pl, 26), 26, 600, "#fff", place, "end", 0.95)}
  ${ch ? chips.map((c) => `${glass(c.x, ch.y, c.w, ch.h, Math.min(ch.h / 2, 24), 0.3, 1.5, TEAL)}${T(c.x + c.w / 2, mid(ch, c.size), c.size, 600, "#fff", c.text, "middle")}`).join("") : ""}
  ${box(pr, 0.42)}
  ${f.priceLabel ? T(right, mid(pr, 26), 26, 600, "#fff", f.priceLabel, "end", 0.85) : ""}
  ${f.priceLabel
    ? `<text x="${INNER.x + 26}" y="${mid(pr, priceSmall ? 34 : 44)}" font-family="Cairo" font-size="${priceSmall ? 34 : 44}" font-weight="800" fill="#fff" text-anchor="start" direction="rtl">${RLM}${esc(f.price)}</text>`
    : T(right, mid(pr, 32), 32, 800, "#fff", fit(f.price, 46))}

  ${f.code ? `${glass(CODE_BOX.x, CODE_BOX.y, codeWidth(f.code), CODE_BOX.h, CODE_BOX.h / 2, 0.55, 1.5)}
  <text x="${CODE_BOX.x + codeWidth(f.code) / 2}" y="${CODE_BOX.y + 38}" font-family="Cairo" font-size="24" font-weight="800" fill="#fff" text-anchor="middle" letter-spacing="1">${esc(f.code)}</text>` : ""}

  <rect x="${logoX + 4}" y="${LOGO_BOX.y + 10}" width="${LOGO_BOX.w}" height="${LOGO_BOX.h}" rx="22" fill="${INK}" fill-opacity=".35" filter="url(#soft)"/>
  <rect x="${logoX}" y="${LOGO_BOX.y}" width="${LOGO_BOX.w}" height="${LOGO_BOX.h}" rx="22" fill="#fff"/>
  <image href="${logo}" x="${logoX + LOGO_BOX.w - 88}" y="${LOGO_BOX.y + 12}" width="76" height="76"/>
  ${T(logoX + LOGO_BOX.w - 96, LOGO_BOX.y + 54, 30, 800, NAVY, "فاليو عقار")}
  <text x="${logoX + LOGO_BOX.w - 96}" y="${LOGO_BOX.y + 80}" font-family="Cairo" font-size="14" font-weight="800" fill="#19A487" text-anchor="end" letter-spacing="1.5">VALUE AQAR</text>
</svg>`;
}

type Pixels = { width: number; height: number; data: Uint8ClampedArray | Uint8Array };

/** Fills the whole canvas with the image, cropped to cover. */
function drawCover(dst: Uint8Array, img: Pixels) {
  const scale = Math.max(W / img.width, H / img.height);
  const sx0 = (img.width - W / scale) / 2, sy0 = (img.height - H / scale) / 2;
  for (let y = 0; y < H; y++) {
    const sy = Math.min(img.height - 1, Math.floor(sy0 + (y + 0.5) / scale));
    for (let x = 0; x < W; x++) {
      const sx = Math.min(img.width - 1, Math.floor(sx0 + (x + 0.5) / scale));
      const s = (sy * img.width + sx) * 4, d = (y * W + x) * 4;
      dst[d] = img.data[s]!; dst[d + 1] = img.data[s + 1]!; dst[d + 2] = img.data[s + 2]!; dst[d + 3] = 255;
    }
  }
}

/** Box blur (3 passes ≈ Gaussian) of the RGB channels, horizontal then vertical, with running sums. */
export function blur(src: Uint8Array, w: number, h: number, r: number, passes = 3): Uint8Array {
  let a = Uint8Array.from(src), b = new Uint8Array(src.length);
  const div = 2 * r + 1;
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < h; y++) {
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let i = -r; i <= r; i++) sum += a[(y * w + Math.min(w - 1, Math.max(0, i))) * 4 + c]!;
        for (let x = 0; x < w; x++) {
          b[(y * w + x) * 4 + c] = sum / div;
          const add = Math.min(w - 1, x + r + 1), sub = Math.max(0, x - r);
          sum += a[(y * w + add) * 4 + c]! - a[(y * w + sub) * 4 + c]!;
        }
      }
    }
    [a, b] = [b, a];
    for (let x = 0; x < w; x++) {
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let i = -r; i <= r; i++) sum += a[(Math.min(h - 1, Math.max(0, i)) * w + x) * 4 + c]!;
        for (let y = 0; y < h; y++) {
          b[(y * w + x) * 4 + c] = sum / div;
          const add = Math.min(h - 1, y + r + 1), sub = Math.max(0, y - r);
          sum += a[(add * w + x) * 4 + c]! - a[(sub * w + x) * 4 + c]!;
        }
      }
    }
    [a, b] = [b, a];
  }
  for (let i = 3; i < a.length; i += 4) a[i] = 255;
  return a;
}

/** Decodes the listing photo to RGBA (WebP through jsquash; JPEG / PNG through resvg as a one-image SVG). */
async function photoPixels(url: string, e: Awaited<ReturnType<typeof engines>>): Promise<Pixels> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`photo ${r.status}`);
  const buf = await r.arrayBuffer();
  const head = new Uint8Array(buf, 0, 12);
  const isWebp = head[0] === 0x52 && head[1] === 0x49 && head[8] === 0x57 && head[9] === 0x45;
  if (isWebp) {
    const img = await e.decodeWebp(buf);
    return { width: img.width, height: img.height, data: img.data };
  }
  const mime = head[0] === 0x89 ? "image/png" : "image/jpeg";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><image href="data:${mime};base64,${b64(new Uint8Array(buf))}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice"/></svg>`;
  const out = new e.Resvg(svg).render();
  return { width: out.width, height: out.height, data: out.pixels };
}

/** The card's pixels (RGBA, W×H) from the fields and an already decoded photo. Shared by the server and the preview script. */
export function composeCard(
  Resvg: typeof import("@resvg/resvg-wasm").Resvg, f: CardFields, photo: Pixels | null, a: Assets,
): Uint8Array {
  const canvas = new Uint8Array(W * H * 4).fill(255);
  if (photo) {
    drawCover(canvas, photo);
    // The glass: the photo under the frame, the panel and the capsules is swapped for a blurred copy.
    const soft = blur(canvas, W, H, 16);
    const mask = new Resvg(maskSvg(f)).render().pixels;
    for (let i = 0; i < canvas.length; i += 4) {
      const m = mask[i + 3]! / 255;
      if (m === 0) continue;
      canvas[i] = soft[i]! * m + canvas[i]! * (1 - m);
      canvas[i + 1] = soft[i + 1]! * m + canvas[i + 1]! * (1 - m);
      canvas[i + 2] = soft[i + 2]! * m + canvas[i + 2]! * (1 - m);
    }
  }
  const overlay = new Resvg(overlaySvg(f, `data:image/png;base64,${b64(a.logo)}`, !!photo), {
    font: { fontBuffers: a.fonts, defaultFontFamily: "Cairo", loadSystemFonts: false },
  }).render();
  const o = overlay.pixels;
  for (let i = 0; i < canvas.length; i += 4) {
    const al = o[i + 3]! / 255;
    if (al === 0) continue;
    canvas[i] = o[i]! * al + canvas[i]! * (1 - al);
    canvas[i + 1] = o[i + 1]! * al + canvas[i + 1]! * (1 - al);
    canvas[i + 2] = o[i + 2]! * al + canvas[i + 2]! * (1 - al);
  }
  return canvas;
}

/** The finished card as JPEG bytes. */
export async function renderCard(f: CardFields, origin: string): Promise<Uint8Array> {
  const [e, a] = await Promise.all([engines(), loadAssets(origin)]);
  let photo: Pixels | null = null;
  if (f.photo) {
    try {
      photo = await photoPixels(f.photo, e);
    } catch (err) {
      console.error("social card photo", err instanceof Error ? err.message : err);
    }
  }
  const canvas = composeCard(e.Resvg, f, photo, a);
  // A plain object: Workers have no ImageData, and the encoder only reads data / width / height.
  const jpeg = await e.encodeJpeg({ data: new Uint8ClampedArray(canvas.buffer), width: W, height: H, colorSpace: "srgb" } as ImageData);
  return new Uint8Array(jpeg);
}

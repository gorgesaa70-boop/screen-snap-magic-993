import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { RotateCcw } from "lucide-react";
import { t, useLang } from "@/lib/i18n";
import { thumb } from "@/lib/images";
import {
  adBackground,
  adText, fetchHomeAds, isLiveAd, quadMatrix, slotBox, titleParts, HOME_ADS_KEY,
  CARD_SLOT, MAIN_SLOT, SIDE_SLOTS, STRIP_SLOTS, STAGE, type HomeAdDraft, type Quad,
} from "@/lib/home-ads";

/** How long a finished ad stays before the next one plays (several ads). */
const HOLD_MS = 6000;
const STEPS = ["play", "go1", "s2b", "s4", "s6", "done"] as const;
const CURSOR_FROM = { left: "820px", top: "940px" };
const CURSOR_TO = { left: "436px", top: "560px" };

/** The animated ads under the home search box. Nothing at all when no ad is live. */
export function HomeAds() {
  const { lang } = useLang();
  const q = useQuery({ queryKey: HOME_ADS_KEY, queryFn: fetchHomeAds, staleTime: 5 * 60_000 });
  const ads = (q.data ?? []).filter((a) => isLiveAd(a));
  const [i, setI] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  if (!ads.length) return null;
  const n = i % ads.length;
  const ad = ads[n]!;
  const go = (to: number) => { clearTimeout(timer.current); setI(to); };
  const dots = ads.length > 1 ? (
    <div className="ha-dots" role="tablist" aria-label={t("الإعلانات")}>
      {ads.map((a, k) => (
        <button key={a.id} type="button" role="tab" aria-selected={k === n} aria-label={`${k + 1}`} className={k === n ? "on" : ""}
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); go(k); }} />
      ))}
    </div>
  ) : null;
  return (
    <div className="mt-3">
      <HomeAdView key={`${ad.id}-${lang}`} ad={ad} lang={lang} extra={dots}
        onDone={() => { if (ads.length > 1) { clearTimeout(timer.current); timer.current = setTimeout(() => setI((x) => x + 1), HOLD_MS); } }} />
    </div>
  );
}

function Photo({ q, url, small }: { q: Quad; url: string | null | undefined; small?: boolean }) {
  if (!url) return null;
  const { w, h } = slotBox(q);
  return <div className="ha-ph" style={{ width: w, height: h, transform: quadMatrix(w, h, q), backgroundImage: `url("${small ? thumb(url) : url}")` }} />;
}

/**
 * One ad, drawn on the 2000×1125 design canvas and scaled to fit. The order is the approved mockup:
 * the circle lights up → the beam rises and uncovers the icons row and the button card at its own speed →
 * the mouse clicks the button → the second beam uncovers the photo card → the photos fill in.
 * Also used as the live preview in the admin form (autoplay off until the button is pressed).
 */
export function HomeAdView({ ad, lang, onDone, extra, replayable = true }: {
  ad: HomeAdDraft; lang: "ar" | "en"; onDone?: () => void; extra?: ReactNode; replayable?: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  const visual = useRef<HTMLDivElement>(null);
  const cursor = useRef<SVGSVGElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [scale, setScale] = useState(0);
  const text = adText(ad, lang);
  const [before, hl, after] = titleParts(text.title, text.highlight);

  // The stage follows the box height (desktop shows the whole canvas, phones the left 1290px).
  useLayoutEffect(() => {
    const el = visual.current;
    if (!el) return;
    const fit = () => setScale(el.clientHeight / STAGE.h);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const reset = () => {
    timers.current.forEach(clearTimeout); timers.current = [];
    const el = root.current, c = cursor.current;
    if (!el || !c) return;
    el.classList.add("ha-still");
    el.classList.remove(...STEPS, "hit");
    Object.assign(c.style, CURSOR_FROM, { opacity: "0" });
    void el.offsetWidth;
    el.classList.remove("ha-still");
  };
  const play = () => {
    reset();
    const el = root.current, c = cursor.current;
    if (!el || !c) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.classList.add("ha-still", ...STEPS);
      timers.current.push(setTimeout(() => onDone?.(), 0));
      return;
    }
    const at = (ms: number, f: () => void) => timers.current.push(setTimeout(f, ms));
    at(60, () => el.classList.add("play"));         // the circle lights up
    at(700, () => el.classList.add("go1"));         // beam 1 + the icons row + the button card, one speed
    at(3000, () => el.classList.add("s2b"));        // card text
    at(3400, () => { c.style.opacity = "1"; });     // the mouse goes to the button
    at(3550, () => Object.assign(c.style, CURSOR_TO));
    at(4580, () => { el.classList.add("done", "hit"); c.style.opacity = "0"; }); // click
    at(4830, () => { el.classList.remove("hit"); el.classList.add("s4"); });     // beam 2 + the photo card, one speed
    at(6600, () => el.classList.add("s6"));         // photos fill in
    at(7800, () => onDone?.());
  };

  // Starts when a quarter of it is on screen, once.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); play(); } }, { threshold: 0.25 });
    io.observe(el);
    return () => { io.disconnect(); timers.current.forEach(clearTimeout); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const body = (
    <>
      <div className="ha-visual" ref={visual} dir="ltr" aria-hidden="true">
        <div className="ha-stage" style={{ transform: `scale(${scale})`, visibility: scale ? "visible" : "hidden" }}>
          <div className="ha-f ha-ped" />
          <div className="ha-f ha-pedlit" />
          <div className="ha-f ha-panel" />
          <div className="ha-card" style={(() => { const b = slotBox(CARD_SLOT); return { width: b.w, height: b.h, transform: quadMatrix(b.w, b.h, CARD_SLOT) }; })()}>
            {ad.logo_url && <img src={ad.logo_url} alt="" className="ha-card-logo" draggable={false} />}
            {text.lines.map((l, k) => <p key={k} className={`ha-line ha-line${k + 1}`}>{l}</p>)}
          </div>
          <div className="ha-f ha-beama" />
          <div className="ha-f ha-row" />
          <div className="ha-f ha-beamb" />
          <div className="ha-f ha-frames" />
          <div className="ha-f ha-photos">
            <Photo q={MAIN_SLOT} url={ad.main_image} />
            {SIDE_SLOTS.map((q, k) => <Photo key={`s${k}`} q={q} url={ad.side_images[k]} small />)}
            {STRIP_SLOTS.map((q, k) => <Photo key={`b${k}`} q={q} url={ad.strip_images[k]} small />)}
          </div>
          <div className="ha-f ha-pin" />
          <svg ref={cursor} className="ha-cursor" viewBox="0 0 30 37" preserveAspectRatio="none">
            <path d="M2 2v28l7-7 5 11 5-2-5-11h10z" fill="#06120f" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
          </svg>
        </div>
      </div>
      <div className="ha-text" dir={lang === "ar" ? "rtl" : "ltr"}>
        {ad.logo_url && <img src={ad.logo_url} alt="" className="ha-logo" draggable={false} />}
        <h2 dir="auto">{before}{hl && <span>{hl}</span>}{after}</h2>
        {text.body && <p dir="auto">{text.body}</p>}
      </div>
      {extra}
      {replayable && (
        <button type="button" className="ha-replay" onClick={(e) => { e.preventDefault(); e.stopPropagation(); play(); }}>
          <RotateCcw className="size-3.5" />{t("إعادة")}
        </button>
      )}
    </>
  );
  const bg = adBackground(ad);
  const label = [text.title, text.highlight].filter(Boolean).join(" ");
  return (
    <div ref={root} className={`ha ${bg.className}`} style={bg.style as CSSProperties} role="group" aria-label={label}>
      {ad.link_url && <a href={ad.link_url} className="ha-link" aria-label={label} />}
      {body}
    </div>
  );
}

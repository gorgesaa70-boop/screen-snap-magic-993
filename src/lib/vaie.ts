import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getDeviceId } from "@/lib/track";

/**
 * Value Aqar Intelligence Engine, phase 1: what a visitor does, sent in small batches to track_events()
 * (release 64). The database refuses bots, floods and repeats and builds an interest profile every 10 minutes.
 * The visitor is the same random device id as the listing stats; the account is attached by the database when
 * signed in. «خصّص تجربتي» off (va_personal=off) sends nothing. Failures are ignored: tracking never breaks a page.
 */
export type ItemKind = "property" | "compound" | "compound_unit" | "project" | "project_unit" | "mall" | "opportunity";
type Ev = "view" | "dwell" | "photos" | "video" | "share" | "save" | "unsave" | "compare" | "contact" | "search";
type Row = { e: Ev; k: ItemKind | "search"; id?: string; v?: Record<string, string | number> };

const OFF_KEY = "va_personal";
export const ACTIVE_KEY = "va_vaie_active";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|facebookexternalhit|preview/i;

export function personalizationOn() {
  try { return localStorage.getItem(OFF_KEY) !== "off"; } catch { return true; }
}

function canSend() {
  if (typeof window === "undefined" || !personalizationOn()) return false;
  return !(navigator.webdriver || BOT.test(navigator.userAgent));
}

let queue: Row[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
const lastSent = new Map<string, number>();

function flush() {
  if (timer) { clearTimeout(timer); timer = null; }
  if (!queue.length) return;
  const rows = queue.splice(0, 40);
  // Remember that this device has activity, so the home page asks for its profile (and other visitors never do).
  try { localStorage.setItem(ACTIVE_KEY, String(Date.now())); } catch { /* private mode */ }
  void supabase.rpc("track_events", { _device: getDeviceId(), _events: rows }).then(() => {}, () => {});
  if (queue.length) flush();
}

function push(row: Row, now = false) {
  if (!canSend()) return;
  if (row.k !== "search" && (!row.id || !UUID.test(row.id))) return;
  // The same action on the same item within 30 seconds is sent once (the database checks too).
  if (row.e !== "dwell" && row.e !== "photos") {
    const key = `${row.e}|${row.k}|${row.id ?? JSON.stringify(row.v)}`;
    const t = Date.now();
    if (t - (lastSent.get(key) ?? 0) < 30_000) return;
    lastSent.set(key, t);
  }
  queue.push(row);
  if (now || queue.length >= 30) flush();
  else if (!timer) timer = setTimeout(flush, 4000);
}

const hiddenHooks = new Set<() => void>();
if (typeof window !== "undefined") {
  // Leaving or hiding the page: send what is waiting (dwell is added by the page first, see useItemView).
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") { hiddenHooks.forEach((h) => h()); flush(); } });
  window.addEventListener("pagehide", () => { hiddenHooks.forEach((h) => h()); flush(); });
}

/** Suggestion strips the control center measures (release 68): which one a unit was opened from. */
export type RecSource = "for_you" | "continue" | "popular" | "similar" | "also";
const pendingSource = new Map<string, { src: RecSource; at: number }>();
/** Called when a card in a suggestion strip is clicked; the next view of that unit (within 2 minutes) carries it. */
export function markSource(ids: (string | null | undefined)[], src: RecSource) {
  const at = Date.now();
  for (const id of ids) if (id) pendingSource.set(id, { src, at });
}

export const trackItem = (e: Exclude<Ev, "search" | "dwell" | "photos">, k: ItemKind, id: string | null | undefined) => {
  if (!id) return undefined;
  const s = e === "view" ? pendingSource.get(id) : undefined;
  if (s) pendingSource.delete(id);
  const v = s && Date.now() - s.at < 120_000 ? { src: s.src } : undefined;
  return push(v ? { e, k, id, v } : { e, k, id }, e === "contact" || e === "save" || e === "unsave");
};

/** The item the visitor is looking at: the page's, or a unit picked on it (compound / project unit). */
let pageItem: { k: ItemKind; id: string } | null = null;
let focusItem: { k: ItemKind; id: string } | null = null;
const currentItem = () => focusItem ?? pageItem;

/** An action on whatever the visitor is looking at (share, video, contact from a shared button). */
export function trackCurrent(e: "share" | "video" | "contact") {
  const c = currentItem();
  if (c) trackItem(e, c.k, c.id);
}

/** A unit picked inside a compound / project page: counts as opening it, and later actions go to it. */
export function focusUnit(k: "compound_unit" | "project_unit", id: string | null | undefined) {
  focusItem = id ? { k, id } : null;
  if (id) trackItem("view", k, id);
}

let photosSeen = new Set<number>();
/** The gallery reports each photo shown; the count is sent when the visitor leaves (first photo not counted). */
export function notePhoto(index: number) {
  if (pageItem) photosSeen.add(index);
}

/** The search the visitor ran (only the filters, never free personal text). */
export function trackSearch(f: Record<string, string | number | null | undefined>) {
  const keep = ["type", "group", "status", "area", "city", "min", "max", "pay", "finishing", "rooms", "maxDown", "minSize", "maxSize"] as const;
  const v: Record<string, string> = {};
  for (const k of keep) { const x = f[k]; if (x !== undefined && x !== null && String(x).trim()) v[k] = String(x).trim().slice(0, 60); }
  if (Object.keys(v).length) push({ e: "search", k: "search", v });
}

/** On a detail page: counts the view, the time the page was actually on screen, and the photos looked at. */
export function useItemView(k: ItemKind, id: string | null | undefined) {
  useEffect(() => {
    if (!id || !UUID.test(id)) return;
    pageItem = { k, id };
    focusItem = null;
    photosSeen = new Set([0]);
    trackItem("view", k, id);
    let shownSince = document.visibilityState === "visible" ? Date.now() : 0;
    let seconds = 0;
    const settle = () => {
      if (shownSince) { seconds += (Date.now() - shownSince) / 1000; shownSince = 0; }
      if (seconds >= 3) push({ e: "dwell", k, id, v: { s: Math.round(seconds) } });
      seconds = 0;
      if (photosSeen.size > 1) push({ e: "photos", k, id, v: { n: photosSeen.size - 1 } });
      photosSeen = new Set([0]);
    };
    const onVisible = () => { if (document.visibilityState === "visible" && !shownSince) shownSince = Date.now(); };
    document.addEventListener("visibilitychange", onVisible);
    hiddenHooks.add(settle);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      hiddenHooks.delete(settle);
      settle();
      flush();
      if (pageItem?.id === id) pageItem = null;
      focusItem = null;
    };
  }, [k, id]);
}

/** After sign-in: this device's earlier activity becomes the account's; an account that turned it off stays off. */
export async function onSignedIn() {
  if (typeof window === "undefined") return;
  try {
    const { data } = await supabase.rpc("my_personalization");
    if (data === false) { localStorage.setItem(OFF_KEY, "off"); return; }
    if (personalizationOn()) await supabase.rpc("link_my_device", { _device: getDeviceId() });
  } catch { /* never block sign-in */ }
}

/** «خصّص تجربتي». Off deletes this device's (and the signed-in account's) activity and profile. */
export async function setPersonalization(on: boolean) {
  queue = [];
  const { error } = await supabase.rpc("set_personalization", { _on: on, _device: getDeviceId() });
  if (error) throw error;
  try { if (on) localStorage.removeItem(OFF_KEY); else localStorage.setItem(OFF_KEY, "off"); } catch { /* private mode */ }
}

/**
 * The leads table for a form on the site: the request carries this device's id in a header (x-va-device) so the
 * new lead gets its buying-intent score (release 66). Nothing is sent when «خصّص تجربتي» is off. A header (not a
 * column) so an older database simply ignores it and the lead still arrives.
 */
export function leadsTable() {
  const q = supabase.from("leads");
  try { if (personalizationOn()) q.headers.set("x-va-device", getDeviceId()); } catch { /* never block a lead */ }
  return q;
}

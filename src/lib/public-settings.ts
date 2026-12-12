import { dbx } from "@/lib/dbx";

/**
 * The admin settings every public page reads (announcement, floating WhatsApp number, site closed, home pins,
 * app store links), fetched as ONE row request instead of one request per component. Concurrent callers share the
 * request in flight, and the answer is reused for two seconds, so a page load costs a single database call.
 * Each reader keeps its own fallback when the row can't be read.
 */
// One literal string (not concatenated) so the row stays typed.
const COLS = "announce_on, announce_ar, announce_en, announce_url, announce_popup, announce_starts_at, announce_ends_at, floating_whatsapp, site_closed, site_closed_message, plan_home_pins, ios_url, android_url";

// Only long enough to share one request among the components of a page load: an admin who saves a setting sees it
// on the next refetch.
const TTL_MS = 2_000;

async function load() {
  const { data, error } = await dbx.from("app_settings").select(COLS).eq("id", 1).maybeSingle();
  if (error) throw error;
  return data;
}

export type PublicSettings = Awaited<ReturnType<typeof load>>;

let cached: { at: number; value: PublicSettings } | null = null;
let inflight: Promise<PublicSettings> | null = null;

/** The settings row (null when it can't be read). Never throws. */
export async function fetchPublicSettings(): Promise<PublicSettings> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.value;
  if (!inflight) {
    inflight = load()
      .then((value) => { cached = { at: Date.now(), value }; return value; })
      .finally(() => { inflight = null; });
  }
  try {
    return await inflight;
  } catch {
    return cached?.value ?? null;
  }
}

import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/** One post per run: drawing a card is heavy, and a run that is cut off after two cards never recorded the second
 *  one's Buffer posts, so the retry posted it again (VA-253, 2026-12-13). The database calls this every 2 minutes. */
const BATCH = 1;
const MAX_ATTEMPTS = 3;
const TEN_YEARS = 60 * 60 * 24 * 365 * 10;

type Results = Record<string, { id?: string; dueAt?: string | null; error?: string }>;

/**
 * Social auto-post (release 45; release 74 adds instant posts and malls / compounds / projects). The database calls
 * this every 2 minutes when a post is due (secret from push_config). For each one: draw the card, store it in the
 * media bucket, write the caption and add the post to the chosen channels in Buffer: right away for «instant» posts
 * (a newly approved listing, a new mall / compound / project, and its daily unit), else at the time booked for it.
 */
export const Route = createFileRoute("/api/public/social/dispatch")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
        const { pushSecretOk } = await import("@/lib/push.server");
        if (!(await pushSecretOk(db, request.headers.get("x-push-secret")))) {
          const denied = await authenticateCronRequest(request);
          if (denied) return denied;
        }
        const key = process.env["BUFFER_API_KEY"];
        if (!key) return Response.json({ configured: false });

        const { data: settings } = await db.from("app_settings")
          .select("social_autopost, social_channels, android_url, ios_url").eq("id", 1).single();
        if (!settings?.social_autopost) return Response.json({ configured: true, enabled: false });

        const { data: claimed, error: claimError } = await db.rpc("social_claim", { _n: BATCH });
        if (claimError) return Response.json({ error: claimError.message }, { status: 500 });
        if (!claimed?.length) return Response.json({ configured: true, done: 0 });

        const { bufferChannels, bufferPost, isQueueFull } = await import("@/lib/buffer.server");
        const sp = await import("@/lib/social-post");
        const { renderCard } = await import("@/lib/social-card.server");
        const { renderListingImage } = await import("@/lib/listing-image.server");
        const origin = new URL(request.url).origin;
        const appUrl = settings.android_url || settings.ios_url ? "https://valueaqar.com/app" : null;

        let channels: Awaited<ReturnType<typeof bufferChannels>> = [];
        try {
          channels = (await bufferChannels(key)).filter((c) => settings.social_channels.includes(c.service) && !c.isQueuePaused);
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          for (const row of claimed) await db.rpc("social_finish", { _id: row.id, _status: "pending", _results: row.results, _error: msg, _retry_minutes: 30 });
          return Response.json({ error: msg }, { status: 502 });
        }

        const summary: Record<string, string> = {};
        // Each claimed post carries its booked time (release 46): every channel gets that same minute.
        for (const row of claimed) {
          const results: Results = { ...((row.results as Results | null) ?? {}) };
          try {
            const post = await buildPost(db, sp, row, appUrl);
            if (!post) {
              await db.rpc("social_finish", { _id: row.id, _status: "skipped", _results: results, _error: "مبقاش متاح" });
              summary[row.id] = "skipped";
              continue;
            }
            // A listing with no photo (its own or its mall's) is posted with its brand image (2026-12-14); a mall /
            // compound / project post still needs a photo.
            if (!post.card.photo && !post.image) {
              await db.rpc("social_finish", { _id: row.id, _status: "skipped", _results: results, _error: "مفيش صور" });
              summary[row.id] = "skipped";
              continue;
            }

            let cardUrl = row.card_url;
            if (!cardUrl) {
              const jpeg = post.image ? await renderListingImage(post.image, "post", origin) : await renderCard(post.card, origin);
              const path = `social/${post.file}.jpg`;
              const up = await db.storage.from("media").upload(path, jpeg, { contentType: "image/jpeg", upsert: true });
              if (up.error) throw new Error(`upload: ${up.error.message}`);
              const signed = await db.storage.from("media").createSignedUrl(path, TEN_YEARS);
              if (signed.error || !signed.data) throw new Error(`signed url: ${signed.error?.message}`);
              cardUrl = signed.data.signedUrl;
              await db.from("social_posts").update({ card_url: cardUrl }).eq("id", row.id);
            }
            const text = row.caption || post.text;
            const now = !!row.instant;
            const dueAt = row.scheduled_for && Date.parse(row.scheduled_for) > Date.now() + 60_000 ? new Date(row.scheduled_for).toISOString() : null;

            let queueFull = false, failed = false;
            for (const ch of channels) {
              if (results[ch.service]?.id) continue;
              try {
                const args = { text, imageUrl: cardUrl, title: post.title, dueAt: now ? null : dueAt, now };
                let out;
                try {
                  out = await bufferPost(key, ch, args);
                } catch (e) {
                  // If Buffer ever refuses «share now», put it at the front of the queue instead.
                  if (!now || !/sharenow|sharemode|\bmode\b/i.test(e instanceof Error ? e.message : String(e))) throw e;
                  out = await bufferPost(key, ch, { ...args, now: false });
                }
                results[ch.service] = { id: out.id, dueAt: out.dueAt };
                // Saved at once: if the run is cut off now, the retry skips this channel instead of posting twice.
                await db.from("social_posts").update({ results }).eq("id", row.id);
              } catch (e) {
                const msg = e instanceof Error ? e.message : String(e);
                if (isQueueFull(msg)) queueFull = true; else failed = true;
                results[ch.service] = { error: msg.slice(0, 300) };
              }
            }
            const allDone = channels.length > 0 && channels.every((c) => results[c.service]?.id);
            const errors = Object.entries(results).filter(([, r]) => r.error).map(([s, r]) => `${s}: ${r.error}`).join(" | ") || null;
            const status = allDone ? "posted"
              : queueFull && !failed ? "partial"
              : row.attempts >= MAX_ATTEMPTS ? "failed" : "pending";
            await db.rpc("social_finish", {
              _id: row.id, _status: status, _results: results, _error: channels.length ? (errors ?? "") : "مفيش قنوات مربوطة في Buffer",
              _card_url: cardUrl, _caption: text, _retry_minutes: queueFull ? 60 : 15,
            });
            summary[row.id] = status;
          } catch (e) {
            const msg = (e instanceof Error ? e.message : String(e)).slice(0, 500);
            console.error("social dispatch", msg);
            await db.rpc("social_finish", { _id: row.id, _status: row.attempts >= MAX_ATTEMPTS ? "failed" : "pending", _results: results, _error: msg, _retry_minutes: 15 });
            summary[row.id] = `error: ${msg}`;
          }
        }
        return Response.json({ configured: true, channels: channels.map((c) => c.service), summary });
      },
    },
  },
});

type Db = Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"];
type Sp = typeof import("@/lib/social-post");
type Row = { property_id: string | null; kind?: string | null; group_type?: string | null; group_id?: string | null; unit_id?: string | null };
/** image: the brand image's details, for a listing with no photo at all. */
type Built = { card: import("@/lib/social-post").CardFields; text: string; title: string; file: string; image?: import("@/lib/listing-image").ListingImage | undefined };

const LISTING_COLS = "id, listing_no, title, description, type, status, city, area, size, rooms, baths, price, price_unit, finishing, payment_method, down_payment, installment_years, images, image_url, floor, furnished, is_assignment, review_status, availability, is_demo, category, mall_id";

/** The mall / compound / project behind a post, with its available units; null when it is no longer on the site. */
async function loadGroup(db: Db, type: string, id: string): Promise<import("@/lib/social-post").SocialGroup | null> {
  if (type === "mall") {
    const { data: m } = await db.from("malls").select("id, name, kind, location, images, is_active").eq("id", id).maybeSingle();
    if (!m?.is_active) return null;
    const { count } = await db.from("properties").select("id", { count: "exact", head: true })
      .eq("category", "mall").eq("mall_id", id).eq("review_status", "approved").eq("is_demo", false).eq("availability", "available");
    return { type: "mall", id: m.id, name: m.name, kind: m.kind, location: m.location, city: "برج العرب الجديدة", images: m.images, units: count ?? 0 };
  }
  if (type === "compound") {
    const { data: c } = await db.from("compounds").select("id, name, city, area, location, images, is_active, review_status, down_payment_pct, installment_years").eq("id", id).maybeSingle();
    if (!c?.is_active || c.review_status !== "approved") return null;
    const { count } = await db.from("compound_units").select("id", { count: "exact", head: true }).eq("compound_id", id).eq("status", "available");
    return { type: "compound", id: c.id, name: c.name, city: c.city, area: c.area, location: c.location, images: c.images, units: count ?? 0, downPct: c.down_payment_pct, years: c.installment_years };
  }
  if (type === "project") {
    const { data: p } = await db.from("projects").select("id, name, city, area, address, images, review_status").eq("id", id).maybeSingle();
    if (p?.review_status !== "approved") return null;
    const { count } = await db.from("project_units").select("id", { count: "exact", head: true }).eq("project_id", id).eq("status", "available");
    return { type: "project", id: p.id, name: p.name, city: p.city, area: p.area, location: p.address, images: p.images, units: count ?? 0 };
  }
  return null;
}

/** Card, caption and title for one queued post; null when what it shows is no longer available. */
async function buildPost(db: Db, sp: Sp, row: Row, appUrl: string | null): Promise<Built | null> {
  const kind = row.kind ?? "property";
  if (kind === "group") {
    const g = await loadGroup(db, row.group_type!, row.group_id!);
    if (!g) return null;
    return { card: sp.groupCard(g), text: sp.groupCaption(g), title: sp.groupShortTitle(`الآن ${sp.groupTitle(g)} متوفر على فاليو عقار`), file: `group-${g.id}` };
  }
  if (kind === "unit" && row.unit_id) {
    const g = await loadGroup(db, row.group_type!, row.group_id!);
    if (!g || g.type === "mall") return null;
    const table = g.type === "compound" ? "compound_units" : "project_units";
    const cols = g.type === "compound" ? "id, unit_no, unit_type, size, rooms, baths, price, finishing, floor, building, status" : "id, unit_no, unit_type, size, rooms, baths, price, floor, status";
    const { data: u } = await db.from(table).select(cols).eq("id", row.unit_id).maybeSingle();
    const unit = u as unknown as (import("@/lib/social-post").SocialUnit & { status: string }) | null;
    if (!unit || unit.status !== "available") return null;
    return { card: sp.unitCard(g, unit), text: sp.unitCaption(g, unit), title: sp.groupShortTitle(`${unit.unit_type} للبيع في ${sp.groupTitle(g)}`), file: `unit-${unit.id}` };
  }
  // A listing (a mall unit included: its mall's name goes on the card and in the caption).
  const { data: l } = await db.from("properties").select(LISTING_COLS).eq("id", row.property_id!).maybeSingle();
  if (!l || l.review_status !== "approved" || (l.availability ?? "available") !== "available" || l.is_demo) return null;
  let inGroup: { name: string; images: string[] | null } | null = null;
  if (l.category === "mall" && l.mall_id) {
    const { data: m } = await db.from("malls").select("name, images").eq("id", l.mall_id).maybeSingle();
    if (m) inGroup = { name: m.name, images: m.images };
  }
  const card = sp.cardFields(l, inGroup);
  const image = card.photo ? undefined : (await import("@/lib/listing-image")).listingImage(l, inGroup?.name ?? null);
  return { card, image, text: sp.caption(l, { appUrl, groupName: inGroup?.name ?? null }), title: sp.shortTitle(l), file: image ? `${l.id}-brand` : l.id };
}

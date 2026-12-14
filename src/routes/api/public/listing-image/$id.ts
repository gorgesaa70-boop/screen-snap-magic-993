import { createFileRoute } from "@tanstack/react-router";

/** Drawn images kept in memory too, so a busy page doesn't reach storage for every card. */
const memory = new Map<string, Uint8Array>();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * The brand image of a listing with no photo (2026-12-14): drawn once from its details, stored in the media bucket
 * under a name that changes with the details (so an edit gives a new image), and served from there after.
 * ?s=site → 1200×900 for the site's cards (default), ?s=post → 1080×1350 (the social media design).
 */
export const Route = createFileRoute("/api/public/listing-image/$id")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const id = String(params.id).toLowerCase();
        if (!UUID.test(id)) return new Response("not found", { status: 404 });
        const size = new URL(request.url).searchParams.get("s") === "post" ? "post" : "site";

        const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
        const { LISTING_IMAGE_COLS, imageKey, listingImage } = await import("@/lib/listing-image");
        const { data: l } = await db.from("properties")
          .select(`${LISTING_IMAGE_COLS}, review_status, category, mall_id`).eq("id", id).maybeSingle();
        if (!l || l.review_status !== "approved") return new Response("not found", { status: 404 });
        let mall: string | null = null;
        if (l.category === "mall" && l.mall_id) {
          const { data: m } = await db.from("malls").select("name").eq("id", l.mall_id).maybeSingle();
          mall = m?.name ?? null;
        }
        const img = listingImage(l, mall);
        const path = `auto/${id}-${size}-${imageKey(img)}.jpg`;

        let bytes = memory.get(path);
        if (!bytes) {
          const stored = await db.storage.from("media").download(path);
          if (stored.data) {
            bytes = new Uint8Array(await stored.data.arrayBuffer());
          } else {
            const { renderListingImage } = await import("@/lib/listing-image.server");
            bytes = await renderListingImage(img, size, new URL(request.url).origin);
            const up = await db.storage.from("media").upload(path, bytes, { contentType: "image/jpeg", upsert: true });
            if (up.error) console.error("listing image upload", up.error.message);
          }
          if (memory.size > 80) memory.clear();
          memory.set(path, bytes);
        }
        return new Response(bytes as unknown as BodyInit, {
          headers: {
            "content-type": "image/jpeg",
            // The page asks with ?v=<last edit>, so a long cache is safe: an edited listing asks for a new address.
            "Cache-Control": "public, max-age=604800, s-maxage=604800",
          },
        });
      },
    },
  },
});

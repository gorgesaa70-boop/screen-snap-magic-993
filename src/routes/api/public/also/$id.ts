import { createFileRoute } from "@tanstack/react-router";
import { queryAlsoViewed } from "@/lib/vaie-also";

/** The pairs change once a night: each unit's answer is kept 10 minutes here and at the CDN. */
const TTL_MS = 10 * 60_000;
const memory = new Map<string, { at: number; body: string }>();

export const Route = createFileRoute("/api/public/also/$id")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const id = String(params.id).toLowerCase();
        let hit = memory.get(id);
        if (!hit || Date.now() - hit.at > TTL_MS) {
          const ids = await queryAlsoViewed(id).catch(() => null);
          if (ids === null && hit) { /* keep the old answer */ }
          else {
            hit = { at: Date.now(), body: JSON.stringify(ids ?? []) };
            if (memory.size > 3000) memory.clear();
            memory.set(id, hit);
          }
        }
        return new Response(hit?.body ?? "[]", {
          headers: {
            "content-type": "application/json; charset=utf-8",
            "Cache-Control": "public, max-age=300, s-maxage=600, stale-while-revalidate=600",
            "Access-Control-Allow-Origin": "*",
          },
        });
      },
    },
  },
});

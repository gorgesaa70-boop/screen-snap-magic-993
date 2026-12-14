import { supabase } from "@/integrations/supabase/client";
import { mallImages } from "./malls";

type Row = { mall_id: string | null; compound_id: string | null; images: string[] | null; image_url: string | null };

/**
 * For units without a photo of their own: the photos of the mall or compound each one sits in, keyed by unit id.
 * Pass the result to toProperty(row, photos.get(row.id)). Rows that have a photo cost no request.
 */
export async function parentPhotosFor(rows: (Row & { id: string })[]): Promise<Map<string, string[]>> {
  const bare = rows.filter((r) => !r.images?.length && !r.image_url);
  const mallIds = [...new Set(bare.map((r) => r.mall_id).filter((x): x is string => !!x))];
  const compoundIds = [...new Set(bare.map((r) => (r.mall_id ? null : r.compound_id)).filter((x): x is string => !!x))];
  const [malls, compounds] = await Promise.all([
    mallIds.length ? supabase.from("malls").select("id,images,logo_url").in("id", mallIds) : null,
    compoundIds.length ? supabase.from("compounds").select("id,images,logo_url").in("id", compoundIds) : null,
  ]);
  const byParent = new Map<string, string[]>();
  for (const m of malls?.data ?? []) byParent.set(m.id, mallImages(m));
  for (const c of compounds?.data ?? []) byParent.set(c.id, mallImages(c));
  const out = new Map<string, string[]>();
  for (const r of bare) {
    const photos = byParent.get((r.mall_id ?? r.compound_id) as string);
    if (photos?.length) out.set(r.id, photos);
  }
  return out;
}

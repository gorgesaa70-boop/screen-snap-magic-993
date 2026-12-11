/**
 * VAIE phase 4: «اللي شافوا ده شافوا كمان». Unit ids that the same visitors also opened (rebuilt every night,
 * 3+ different visitors per pair). The browser reads /api/public/also/<id>, kept 10 minutes per unit.
 */
import { supabase } from "@/integrations/supabase/client";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function queryAlsoViewed(id: string): Promise<string[]> {
  if (!UUID.test(id)) return [];
  const { data, error } = await supabase.rpc("vaie_also_viewed", { _id: id });
  if (error || !Array.isArray(data)) return []; // release 67 not applied yet, or switched off
  return (data as unknown[]).filter((x): x is string => typeof x === "string" && UUID.test(x));
}

export async function fetchAlsoViewed(id: string): Promise<string[]> {
  if (typeof window === "undefined") return queryAlsoViewed(id);
  try {
    const r = await fetch(`/api/public/also/${id}`);
    if (r.ok) return (await r.json()) as string[];
  } catch { /* fall through */ }
  return queryAlsoViewed(id);
}

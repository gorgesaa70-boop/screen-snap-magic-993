/**
 * VAIE phase 2 in the browser: the public settings + «الأكثر طلبًا» list (cached feed, same for everyone) and this
 * visitor's interest profile (one small call, only for devices that have activity, kept 10 minutes).
 * Anything missing or switched off → null, and the page shows the usual order.
 */
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { viaFeed } from "@/lib/feed";
import { getDeviceId } from "@/lib/track";
import { ACTIVE_KEY, personalizationOn } from "@/lib/vaie";
import { hasSignal, type Profile, type Weights } from "@/lib/vaie-rank";
import { weightsFor, type AbTest } from "@/lib/vaie-ab";

export type VaiePublic = { on: boolean; weights: Partial<Weights>; popular: Record<string, number>; ab?: AbTest | null };
const OFF: VaiePublic = { on: false, weights: {}, popular: {} };

export async function queryVaiePublic(): Promise<VaiePublic> {
  const { data, error } = await supabase.rpc("vaie_public");
  if (error || !data || typeof data !== "object") return OFF; // release 65 not applied yet → old behaviour
  const d = data as Partial<VaiePublic>;
  return { on: d.on === true, weights: d.weights ?? {}, popular: d.popular ?? {}, ab: d.ab ?? null };
}
const fetchVaiePublic = () => viaFeed("vaie", queryVaiePublic).catch(() => OFF);

const PROFILE_KEY = "va_vaie_profile";
const PROFILE_TTL = 10 * 60_000;

async function fetchProfile(): Promise<Profile | null> {
  if (typeof window === "undefined" || !personalizationOn()) return null;
  const { data: { session } } = await supabase.auth.getSession();
  // A device with no activity has no profile: don't ask (most first-time visitors).
  let active = false;
  try { active = !!localStorage.getItem(ACTIVE_KEY); } catch { /* private mode */ }
  if (!active && !session) return null;
  const cacheKey = `${PROFILE_KEY}:${session?.user.id ?? "d"}`;
  try {
    const hit = JSON.parse(sessionStorage.getItem(cacheKey) ?? "null") as { at: number; p: Profile | null } | null;
    if (hit && Date.now() - hit.at < PROFILE_TTL) return hit.p;
  } catch { /* ignore */ }
  const { data, error } = await supabase.rpc("my_interest_profile", { _device: getDeviceId() });
  if (error) return null;
  const p = (data ?? null) as Profile | null;
  try { sessionStorage.setItem(cacheKey, JSON.stringify({ at: Date.now(), p })); } catch { /* ignore */ }
  return p;
}

/** { pub, profile }: profile is set only when personal ranking is on and the visitor has enough activity. */
export function usePersonal() {
  const pub = useQuery({ queryKey: ["vaie-public"], queryFn: fetchVaiePublic, staleTime: 60_000 });
  const on = !!pub.data?.on;
  const prof = useQuery({ queryKey: ["vaie-profile"], queryFn: fetchProfile, enabled: on, staleTime: PROFILE_TTL });
  const profile = on && hasSignal(prof.data) ? prof.data : null;
  // A running A/B test: this device ranks with its group's weights (the same group every visit).
  const base = pub.data ?? OFF;
  const withGroup = useMemo(() => {
    let device: string | null = null;
    if (base.ab && typeof window !== "undefined" && personalizationOn()) { try { device = getDeviceId(); } catch { /* ignore */ } }
    const weights = weightsFor(base.weights, base.ab, device);
    return weights === base.weights ? base : { ...base, weights };
  }, [base]);
  return { pub: withGroup, profile };
}

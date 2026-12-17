import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Property } from "@/components/site/data";

/**
 * Account verification (release 82): «موثّق ✓» means Value Aqar checked the account's ID or company papers.
 * Visitors only ever see brokers.verified_at; the numbers and files stay with the account and the review team.
 */

/** Accounts verified right now → since when. Fails quietly (an older database just shows no badge). */
export function useVerifiedAccounts() {
  const q = useQuery({
    queryKey: ["verified-accounts"], staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("brokers").select("id, verified_at").eq("is_active", true).not("verified_at", "is", null);
      return error ? [] : (data ?? []).map((r) => [r.id, r.verified_at as string] as const);
    },
  });
  return new Map<string, string>(q.data ?? []);
}

/**
 * Listings in the order «مميز ← موثّق ← الباقي»: pinned listings first, then those of verified accounts, each
 * group keeping the order it came in (newest first, or the visitor's ranking).
 */
export function verifiedFirst<T extends Pick<Property, "featured" | "isDemo" | "brokerId">>(list: T[], verified: { has(id: string): boolean }): T[] {
  const rank = (p: T) => (p.featured && !p.isDemo ? 0 : p.brokerId && verified.has(p.brokerId) ? 1 : 2);
  return list.map((p, i) => ({ p, i, r: rank(p) })).sort((a, b) => a.r - b.r || a.i - b.i).map((x) => x.p);
}

export type VerifyKind = "individual" | "company";
/** Owner accounts are not part of this phase. */
export const canVerify = (accountType: string) => ["individual", "office", "company", "developer"].includes(accountType);
export const verifyKind = (accountType: string): VerifyKind => (accountType === "individual" ? "individual" : "company");

/** The files each kind uploads, in order. */
export const VERIFY_FILES: Record<VerifyKind, { key: string; label: string; hint?: string }[]> = {
  individual: [
    { key: "id_front", label: "البطاقة — الوش" },
    { key: "id_back", label: "البطاقة — الضهر" },
    { key: "selfie", label: "صورة ليك وإنت ماسك البطاقة", hint: "وشّك والبطاقة باينين وواضحين" },
  ],
  company: [
    { key: "cr", label: "السجل التجاري" },
    { key: "tax", label: "البطاقة الضريبية" },
    { key: "id_front", label: "بطاقة المسؤول — الوش" },
    { key: "id_back", label: "بطاقة المسؤول — الضهر" },
  ],
};

/** Ready-made reasons for a rejection (the reviewer can add a note). */
export const REJECT_REASONS = ["الصورة مش واضحة", "الاسم مش زي البطاقة", "السجل التجاري منتهي", "مستند ناقص أو غلط"];

export const VERIFY_STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: "قيد المراجعة", cls: "bg-amber-100 text-amber-800" },
  approved: { label: "موثّق ✓", cls: "bg-teal-soft text-primary" },
  rejected: { label: "محتاج تعديل", cls: "bg-destructive/10 text-destructive" },
  revoked: { label: "اتشال التوثيق", cls: "bg-muted text-muted-foreground" },
};

export const MAX_FILE_MB = 10;
export const okFile = (f: File) => (f.type.startsWith("image/") || f.type === "application/pdf") && f.size <= MAX_FILE_MB * 1024 * 1024;

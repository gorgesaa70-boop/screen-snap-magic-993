import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Deletes an account's verification papers (release 82) — the private files under <user id>/ in
 * verification-docs — when the account is deleted. Best effort: a failure is logged, never blocks the deletion.
 */
export async function removeVerificationFiles(admin: Pick<SupabaseClient, "storage">, userId: string) {
  try {
    const bucket = admin.storage.from("verification-docs");
    const { data, error } = await bucket.list(userId, { limit: 1000 });
    if (error || !data?.length) return;
    await bucket.remove(data.map((f) => `${userId}/${f.name}`));
  } catch (e) {
    console.error("account deletion: verification files not removed", e instanceof Error ? e.message : e);
  }
}

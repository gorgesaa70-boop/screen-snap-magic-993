/**
 * VAIE phase 4: A/B tests of the ranking weights. A device is always in the same group for a test: the sum of the
 * character codes of (salt + device id), even → A (current weights), odd → B (the test's weights). The database
 * computes the same rule (vaie_ab_variant) to count each group's opens, saves, contacts and leads.
 */
import type { Weights } from "@/lib/vaie-rank";

export type AbTest = { salt: string; b: Partial<Weights> };

export function abGroup(device: string, salt: string): "A" | "B" {
  let sum = 0;
  for (const ch of salt + device) sum += ch.charCodeAt(0);
  return sum % 2 === 0 ? "A" : "B";
}

/** The weights this device ranks with: B's on top of the site's weights when it is in group B. */
export function weightsFor(base: Partial<Weights>, ab: AbTest | null | undefined, device: string | null): Partial<Weights> {
  if (!ab?.salt || !device || abGroup(device, ab.salt) === "A") return base;
  return { ...base, ...(ab.b ?? {}) };
}

import { describe, expect, it } from "vitest";
import { abGroup, weightsFor } from "@/lib/vaie-ab";

describe("A/B groups of the ranking weights", () => {
  it("same device + same test = same group every time, and it matches the database rule", () => {
    // Database: sum of character codes of salt||device, even → A (supabase/tests/vaie-smart.test.mjs checks the same pair).
    const sum = [..."salt0001abcdefgh"].reduce((a, c) => a + c.charCodeAt(0), 0);
    expect(abGroup("abcdefgh", "salt0001")).toBe(sum % 2 === 0 ? "A" : "B");
    expect(abGroup("abcdefgh", "salt0001")).toBe(abGroup("abcdefgh", "salt0001"));
    expect(abGroup("abcdefgh", "salt0001")).not.toBe(abGroup("abcdefgi", "salt0001"));
  });
  it("roughly half the devices land in each group", () => {
    let b = 0;
    for (let i = 0; i < 2000; i++) if (abGroup(`dev${i.toString(36)}xyzw${(i * 7919).toString(36)}`, "k3j9x0aa") === "B") b++;
    expect(b).toBeGreaterThan(800);
    expect(b).toBeLessThan(1200);
  });
  it("group B gets the test's weights on top; A, no test or no device keep the site's", () => {
    const base = { interest: 25, fresh: 5 };
    const ab = { salt: "s", b: { fresh: 15 } };
    const devB = ["aaaaaaaa", "aaaaaaab"].find((d) => abGroup(d, "s") === "B")!;
    const devA = ["aaaaaaaa", "aaaaaaab"].find((d) => abGroup(d, "s") === "A")!;
    expect(weightsFor(base, ab, devB)).toEqual({ interest: 25, fresh: 15 });
    expect(weightsFor(base, ab, devA)).toBe(base);
    expect(weightsFor(base, null, devB)).toBe(base);
    expect(weightsFor(base, ab, null)).toBe(base);
  });
});

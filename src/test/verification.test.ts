import { describe, expect, it } from "vitest";
import type { Property } from "@/components/site/data";
import { canVerify, verifiedFirst, verifyKind, VERIFY_FILES } from "@/lib/verification";

const p = (id: string, brokerId: string | null, featured = false, isDemo = false) => ({ id, brokerId, featured, isDemo }) as unknown as Property;

describe("account verification (release 82)", () => {
  it("orders pinned, then verified accounts, then the rest — each keeping its order", () => {
    const list = [p("a", "x"), p("b", "v"), p("c", "y", true), p("d", "v"), p("e", null), p("f", "v", true, true)];
    expect(verifiedFirst(list, new Set(["v"])).map((x) => x.id)).toEqual(["c", "b", "d", "f", "a", "e"]);
    expect(verifiedFirst(list, new Set()).map((x) => x.id)).toEqual(["c", "a", "b", "d", "e", "f"]);
  });
  it("owner accounts are not part of this phase", () => {
    expect(canVerify("owner")).toBe(false);
    expect(["individual", "office", "company", "developer"].every(canVerify)).toBe(true);
  });
  it("a person sends ID + selfie, a company its papers + the responsible person's ID", () => {
    expect(verifyKind("individual")).toBe("individual");
    expect(verifyKind("office")).toBe("company");
    expect(VERIFY_FILES.individual.map((f) => f.key)).toEqual(["id_front", "id_back", "selfie"]);
    expect(VERIFY_FILES.company.map((f) => f.key)).toEqual(["cr", "tax", "id_front", "id_back"]);
  });
});

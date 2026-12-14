import { describe, expect, it } from "vitest";
import { adText, isLiveAd, quadMatrix, titleParts, EMPTY_AD, adBackground, isLightColor, insetQuad, SIDE_SLOTS } from "./home-ads";
import { replayMs } from "@/components/site/HomeAds";

/** Apply a matrix3d string to a point the way the browser does (homogeneous divide). */
function apply(m: string, x: number, y: number) {
  const v = m.slice(9, -1).split(",").map(Number);
  const X = v[0]! * x + v[4]! * y + v[12]!;
  const Y = v[1]! * x + v[5]! * y + v[13]!;
  const W = v[3]! * x + v[7]! * y + v[15]!;
  return [X / W, Y / W];
}

describe("home ads", () => {
  it("maps the box corners onto the quad", () => {
    const q = [[622, 100], [972, 198], [972, 690], [622, 692]] as const;
    const m = quadMatrix(300, 500, q);
    const corners = [apply(m, 0, 0), apply(m, 300, 0), apply(m, 300, 500), apply(m, 0, 500)];
    corners.forEach((c, i) => { expect(c[0]).toBeCloseTo(q[i]![0], 2); expect(c[1]).toBeCloseTo(q[i]![1], 2); });
  });

  it("puts the green word where it is in the title, or at the end", () => {
    expect(titleParts("ملاذ أكثر من مجرد سكن، إنه ملاذ.", "ملاذ.")).toEqual(["ملاذ أكثر من مجرد سكن، إنه ", "ملاذ.", ""]);
    expect(titleParts("Your home", "now")).toEqual(["Your home ", "now", ""]);
    expect(titleParts("بدون", "")).toEqual(["بدون", "", ""]);
  });

  it("is live only when on and inside its dates", () => {
    const now = Date.parse("2026-12-13T12:00:00Z");
    expect(isLiveAd({ is_active: true, starts_at: null, ends_at: null }, now)).toBe(true);
    expect(isLiveAd({ is_active: false, starts_at: null, ends_at: null }, now)).toBe(false);
    expect(isLiveAd({ is_active: true, starts_at: "2026-12-14T00:00:00Z", ends_at: null }, now)).toBe(false);
    expect(isLiveAd({ is_active: true, starts_at: null, ends_at: "2026-12-13T11:00:00Z" }, now)).toBe(false);
  });

  it("falls back to Arabic when English is empty", () => {
    const a = { ...EMPTY_AD, title_ar: "عنوان", highlight_ar: "كلمة", card_lines_ar: ["سطر 1", " ", "سطر 2"] };
    expect(adText(a, "en")).toEqual({ title: "عنوان", highlight: "كلمة", body: "", lines: ["سطر 1", "سطر 2"] });
    const b = { ...a, title_en: "Title", highlight_en: "word", card_lines_en: ["Line"] };
    expect(adText(b, "en")).toMatchObject({ title: "Title", highlight: "word", lines: ["Line"] });
  });
});

describe("ad background", () => {
  it("tells light colours from dark ones", () => {
    expect(isLightColor("#f5f7fa")).toBe(true);
    expect(isLightColor("#ffffff")).toBe(true);
    expect(isLightColor("#0b1f3a")).toBe(false);
    expect(isLightColor("#2fd27f")).toBe(false);
    expect(isLightColor("nope")).toBe(false);
  });
  it("a photo wins over a colour, nothing means the default dark one", () => {
    expect(adBackground({ bg_color: "#0b1f3a", bg_image: "https://x/y.jpg" }).kind).toBe("image");
    expect(adBackground({ bg_color: "#0b1f3a", bg_image: null })).toMatchObject({ kind: "color", className: "ha-bgcolor", style: { background: "#0b1f3a" } });
    expect(adBackground({ bg_color: "#ffffff", bg_image: null }).className).toContain("ha-light");
    expect(adBackground({ bg_color: "#0b1", bg_image: null }).kind).toBe("default");
    expect(adBackground({ bg_color: null, bg_image: null }).kind).toBe("default");
  });
});

describe("photo panes and replay", () => {
  it("insets a pane so its glass rim shows", () => {
    expect(insetQuad([[0, 0], [100, 0], [100, 100], [0, 100]], 7)).toEqual([[7, 7], [93, 7], [93, 93], [7, 93]]);
  });
  it("the four side photos start after the big frame's rim (x 988) instead of over it", () => {
    for (const q of SIDE_SLOTS) expect(Math.min(q[0][0], q[3][0])).toBeGreaterThan(988);
  });
  it("replay waits the ad's seconds, kept between 3 and 120", () => {
    expect(replayMs({ replay_seconds: 10 })).toBe(10000);
    expect(replayMs({ replay_seconds: 1 })).toBe(3000);
    expect(replayMs({ replay_seconds: 500 })).toBe(120000);
  });
});

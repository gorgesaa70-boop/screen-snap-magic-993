import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { IntentBox, IntentPill, intentLevel } from "@/components/dash/IntentBadge";

describe("lead intent on the dashboard", () => {
  it("shows score, level, confidence and the reasons", () => {
    render(<IntentBox l={{ intent_score: 82, intent_confidence: "medium", intent_reasons: ["رجع للعقار ده 3 مرات", "حفظ العقار في المفضلة"] }} />);
    expect(screen.getByText(/نية الشراء: 82\/100 · نية عالية · ثقة متوسطة/)).toBeTruthy();
    expect(screen.getByText("رجع للعقار ده 3 مرات")).toBeTruthy();
  });
  it("nothing for a lead without a score", () => {
    const { container } = render(<><IntentBox l={{ intent_score: null }} /><IntentPill l={{}} /></>);
    expect(container.textContent).toBe("");
  });
  it("levels: 75+ high, 50–74 medium, below low", () => {
    expect([intentLevel(75), intentLevel(74), intentLevel(49)]).toEqual(["high", "medium", "low"]);
    render(<IntentPill l={{ intent_score: 60 }} />);
    expect(screen.getByText(/نية متوسطة 60/)).toBeTruthy();
  });
});

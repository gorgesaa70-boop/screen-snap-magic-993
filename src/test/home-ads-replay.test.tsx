import { act, render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_AD, type HomeAd } from "@/lib/home-ads";

const ad: HomeAd = {
  ...EMPTY_AD, id: "a1", created_at: "", updated_at: "", created_by: null,
  title_ar: "إعلان تجربة", main_image: "https://x/m.jpg", side_images: ["https://x/s.jpg"], replay_seconds: 5,
};
vi.mock("@/lib/home-ads", async (orig) => ({ ...(await orig<typeof import("@/lib/home-ads")>()), fetchHomeAds: async () => [ad] }));

// jsdom has no layout observers: the ad is "on screen" right away.
class IO { constructor(private cb: IntersectionObserverCallback) {} observe() { this.cb([{ isIntersecting: true } as IntersectionObserverEntry], this as never); } disconnect() {} unobserve() {} takeRecords() { return []; } }
class RO { observe() {} disconnect() {} unobserve() {} }

describe("home ad: photos come with their cards, and it replays on its own", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("IntersectionObserver", IO);
    vi.stubGlobal("ResizeObserver", RO);
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }));
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it("has no «إعادة» button, uncovers the photos with the cards, and plays again in place after replay_seconds, never in the background", async () => {
    const { HomeAds } = await import("@/components/site/HomeAds");
    const qc = new QueryClient();
    const { container } = render(<QueryClientProvider client={qc}><HomeAds /></QueryClientProvider>);
    await act(async () => { await vi.advanceTimersByTimeAsync(10); });
    const first = container.querySelector(".ha")!;
    expect(first).toBeTruthy();
    expect(container.querySelector(".ha-replay")).toBeNull();

    // Beam 2 starts at 4.83s: the photo layer is uncovered by the same step as the glass cards.
    await act(async () => { await vi.advanceTimersByTimeAsync(4900); });
    expect(first.classList.contains("s4")).toBe(true);

    // Done at 7.8s, then 5 s wait → the same element plays again from the beginning (nothing is rebuilt,
    // so the phone does not load and draw every picture again).
    const photos = first.querySelector(".ha-photos")!;
    await act(async () => { await vi.advanceTimersByTimeAsync(7800 - 4910 + 4900 + 300); });
    expect(container.querySelector(".ha")).toBe(first);
    expect(first.querySelector(".ha-photos")).toBe(photos);
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    expect(first.classList.contains("play")).toBe(true);
    expect(first.classList.contains("s4")).toBe(false);

    // A replay that comes due while the tab is in the background waits until the tab is back.
    const vis = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    document.dispatchEvent(new Event("visibilitychange"));
    expect(first.classList.contains("ha-off")).toBe(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(7800 + 5000 + 500); });
    expect(first.classList.contains("s6")).toBe(true); // still the finished picture: no restart
    vis.mockReturnValue("visible");
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); await vi.advanceTimersByTimeAsync(100); });
    expect(first.classList.contains("ha-off")).toBe(false);
    expect(first.classList.contains("play")).toBe(true);
    expect(first.classList.contains("s6")).toBe(false); // started again from the beginning
  });
});

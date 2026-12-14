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

  it("has no «إعادة» button, uncovers the photos with the cards, and plays again after replay_seconds", async () => {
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

    // Done at 7.8s, then 5 s wait → a fresh copy of the same ad starts from the beginning.
    await act(async () => { await vi.advanceTimersByTimeAsync(7800 - 4910 + 4900); });
    expect(container.querySelector(".ha")).toBe(first);
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    const second = container.querySelector(".ha")!;
    expect(second).not.toBe(first);
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    expect(second.classList.contains("play")).toBe(true);
    expect(second.classList.contains("s4")).toBe(false);
  });
});

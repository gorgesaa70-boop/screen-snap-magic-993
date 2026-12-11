import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const rpc = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/components/site/search-everything", () => ({ fetchSearchEverything: () => Promise.resolve([]) }));
vi.mock("@/lib/vaie-personal", () => ({ usePersonal: () => ({ pub: { popular: {} }, profile: null }) }));
vi.mock("@/components/dash/AbTestCard", () => ({ AbTestCard: () => null }));

const wrap = (ui: ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
const admin = (can_edit: boolean) => ({
  can_edit,
  settings: { vaie_tracking: true, vaie_profiles: true, vaie_ranking: true, vaie_intent: true, vaie_also: true, vaie_notify: false,
    vaie_retention_days: 180, vaie_notify_daily: 1, vaie_notify_weekly: 4, vaie_quiet_from: 22, vaie_quiet_to: 9 },
  weights: { interest: 40 },
  versions: [{ id: 2, weights: { interest: 40 }, note: "تجربة", created_at: "2026-12-12T10:00:00Z" }, { id: 1, weights: {}, note: null, created_at: "2026-12-11T10:00:00Z" }],
});

describe("«محرك الذكاء»", () => {
  beforeEach(() => rpc.mockReset());

  it("shows a clear message before release 68", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "missing" } });
    const { AiControl } = await import("@/components/dash/AiControl");
    wrap(<AiControl isAdmin />);
    expect(await screen.findByText(/إصدار قاعدة البيانات 68/)).toBeTruthy();
  });

  it("an editor turns an engine on and restores an older weights version", async () => {
    rpc.mockImplementation((name: string) => Promise.resolve({ data: name === "vaie_admin" ? admin(true) : 1, error: null }));
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const { AiControl } = await import("@/components/dash/AiControl");
    wrap(<AiControl isAdmin />);
    fireEvent.click(await screen.findByRole("switch", { name: "الإشعارات الذكية" }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("vaie_admin_set", { _patch: { vaie_notify: true } }));
    fireEvent.click(screen.getByRole("tab", { name: "الأوزان" }));
    expect(screen.getByText(/الاهتمامات 40 — تجربة/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "رجّع ده" }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("vaie_weights_restore", { _id: 1 }));
  });

  it("view-only staff sees everything but can't change it", async () => {
    rpc.mockImplementation((name: string) => Promise.resolve({ data: name === "vaie_admin" ? admin(false) : null, error: null }));
    const { AiControl } = await import("@/components/dash/AiControl");
    wrap(<AiControl isAdmin={false} />);
    expect((await screen.findByRole("switch", { name: "تتبع السلوك" })).hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByRole("tab", { name: "الأوزان" }));
    expect(screen.queryByRole("button", { name: "رجّع ده" })).toBeNull();
    expect(screen.queryByRole("button", { name: "احفظ كإصدار جديد" })).toBeNull();
  });

  it("indicators: share from suggestions and search success", async () => {
    rpc.mockImplementation((name: string) => Promise.resolve({ error: null, data: name === "vaie_admin" ? admin(true) : {
      days: 30, visitors: 10, views: 40, rec_views: { for_you: 8, similar: 2 }, saves: 4, contacts: 3, searches: 20, searches_found: 15,
      leads: 2, qualified: 1, viewings: 1, hot_leads: 1, deals: 0, smart_sent: 5, smart_off: 1, optouts: 0, items_viewed: 12, top10_share: 70,
      quality: [], errors: 0, runs: [], last_also: null } }));
    const { AiControl } = await import("@/components/dash/AiControl");
    wrap(<AiControl isAdmin />);
    fireEvent.click(await screen.findByRole("tab", { name: "المؤشرات" }));
    expect(await screen.findByText("٢٥٪")).toBeTruthy();
    expect(screen.getByText("٧٥٪")).toBeTruthy();
    expect(screen.getByText(/مختار ليك:/)).toBeTruthy();
  });
});

import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const rpc = vi.fn();
const upsert = vi.fn((..._a: unknown[]) => Promise.resolve({ error: null }));
let pref: { data: unknown; error: unknown } = { data: null, error: null };
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: (...a: unknown[]) => rpc(...a),
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve(pref) }) }), upsert: (...a: unknown[]) => upsert(...a) }),
  },
}));
vi.mock("@/hooks/useAuth", () => ({ useSessionUser: () => ({ user: { id: "u1" } }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const wrap = (ui: ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);
const G = (devices: number, leads: number) => ({ devices, views: devices * 3, saves: 2, contacts: 1, leads });

describe("A/B card", () => {
  beforeEach(() => rpc.mockReset());
  it("hidden before release 67 (the report call fails)", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "missing" } });
    const { AbTestCard } = await import("@/components/dash/AbTestCard");
    const { container } = wrap(<AbTestCard canEdit />);
    await waitFor(() => expect(rpc).toHaveBeenCalled());
    expect(container.textContent).toBe("");
  });
  it("admin can start a ready-made test; staff only reads", async () => {
    rpc.mockImplementation((n: string) => Promise.resolve(n === "vaie_ab_report" ? { data: { running: false }, error: null } : { data: {}, error: null }));
    const { AbTestCard } = await import("@/components/dash/AbTestCard");
    const a = wrap(<AbTestCard canEdit />);
    fireEvent.click(await screen.findByText("ابدأ: الأحدث أهم"));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("vaie_ab_set", { _name: "الأحدث أهم", _b: { fresh: 15, interest: 20 } }));
    a.unmount();
    wrap(<AbTestCard canEdit={false} />);
    expect(await screen.findByText("مفيش تجربة شغالة دلوقتي.")).toBeTruthy();
    expect(screen.queryByText("ابدأ: الأحدث أهم")).toBeNull();
  });
  it("shows both groups with the lead rate, and warns while the sample is small", async () => {
    rpc.mockResolvedValue({ data: { running: true, name: "الأحدث أهم", started: "2026-12-12T10:00:00Z", b: { fresh: 15 }, groups: { A: G(120, 3), B: G(110, 4) } }, error: null });
    const { AbTestCard } = await import("@/components/dash/AbTestCard");
    wrap(<AbTestCard canEdit />);
    expect(await screen.findByText("2.5%")).toBeTruthy();
    expect(screen.getByText("3.6%")).toBeTruthy();
    expect(screen.getByText(/لسه بدري نحكم/)).toBeTruthy();
    expect(screen.getByText("وقّف التجربة")).toBeTruthy();
  });
});

describe("«اقتراحات ذكية» switch", () => {
  it("on by default, turning it off saves smart_enabled = false", async () => {
    pref = { data: null, error: null };
    const { SmartPrefs } = await import("@/components/site/SmartPrefs");
    wrap(<SmartPrefs />);
    fireEvent.click(await screen.findByRole("switch"));
    await waitFor(() => expect(upsert).toHaveBeenCalledWith({ user_id: "u1", smart_enabled: false }));
    expect(await screen.findByText("مقفولة")).toBeTruthy();
  });
  it("hidden when the database doesn't have the switch yet", async () => {
    pref = { data: null, error: { message: "column smart_enabled does not exist" } };
    const { SmartPrefs } = await import("@/components/site/SmartPrefs");
    const { container } = wrap(<SmartPrefs />);
    await new Promise((r) => setTimeout(r, 20));
    expect(container.textContent).toBe("");
  });
});

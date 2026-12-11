import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn((..._args: unknown[]) => Promise.resolve({ data: 1, error: null }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a), from: () => ({ headers: new Headers() }) } }));

const ID = "11111111-2222-4333-8444-555555555555";
const sent = () => rpc.mock.calls.filter((c) => c[0] === "track_events").flatMap((c) => (c[1] as { _events: { e: string; k: string; id?: string; v?: Record<string, string> }[] })._events);

describe("vaie tracking", () => {
  beforeEach(async () => {
    vi.resetModules();
    rpc.mockClear();
    localStorage.clear();
  });

  it("sends a contact at once and skips the same one within 30 seconds", async () => {
    const m = await import("@/lib/vaie");
    m.trackItem("contact", "property", ID);
    m.trackItem("contact", "property", ID);
    expect(sent()).toEqual([{ e: "contact", k: "property", id: ID }]);
  });

  it("ignores rows without a valid id", async () => {
    const m = await import("@/lib/vaie");
    m.trackItem("save", "property", "not-an-id");
    m.trackItem("save", "property", null);
    expect(sent()).toEqual([]);
  });

  it("keeps only the search filters, trimmed, and drops empty ones", async () => {
    vi.useFakeTimers();
    const m = await import("@/lib/vaie");
    m.trackSearch({ type: "شقة", area: " الحي الأول ", min: "", max: "3000000", name: "أحمد", phone: "010" });
    vi.advanceTimersByTime(5000);
    vi.useRealTimers();
    expect(sent()).toEqual([{ e: "search", k: "search", v: { type: "شقة", area: "الحي الأول", max: "3000000" } }]);
  });

  it("sends nothing when «خصّص تجربتي» is off", async () => {
    localStorage.setItem("va_personal", "off");
    const m = await import("@/lib/vaie");
    m.trackItem("contact", "property", ID);
    expect(m.personalizationOn()).toBe(false);
    expect(sent()).toEqual([]);
  });

  it("turning it off calls the database and remembers the choice", async () => {
    const m = await import("@/lib/vaie");
    await m.setPersonalization(false);
    expect(rpc).toHaveBeenCalledWith("set_personalization", expect.objectContaining({ _on: false }));
    expect(localStorage.getItem("va_personal")).toBe("off");
    await m.setPersonalization(true);
    expect(localStorage.getItem("va_personal")).toBeNull();
  });

  it("a lead form carries this device in a header, and nothing when «خصّص تجربتي» is off", async () => {
    const m = await import("@/lib/vaie");
    expect(m.leadsTable().headers.get("x-va-device")).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    localStorage.setItem("va_personal", "off");
    expect(m.leadsTable().headers.get("x-va-device")).toBeNull();
  });
});

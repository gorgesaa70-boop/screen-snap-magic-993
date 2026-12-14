import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Building2, Store, Landmark, Inbox, Users, Repeat, UserRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { btnPrimary } from "@/components/site/ui";

// message_routes comes with release 77 (not in the generated types until the database is migrated).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

type Mode = "none" | "one" | "all" | "rotate";
type Member = { id: string; name: string; role: string; is_active: boolean };
type Route = { id: string; scope_kind: string; scope_id: string | null; mode: Exclude<Mode, "none">; member_ids: string[]; last_member_id: string | null };
type Place = { kind: "all" | "compound" | "mall" | "project"; id: string | null; name: string };

const MODES: { id: Mode; label: string; hint: string; icon: typeof Users }[] = [
  { id: "none", label: "زي دلوقتي", hint: "الرسايل للشركة كلها", icon: Inbox },
  { id: "one", label: "حساب واحد", hint: "كل الرسايل تروح له", icon: UserRound },
  { id: "all", label: "كذا حساب مع بعض", hint: "كلهم يشوفوها، وأول واحد يستلمها تبقى معاه", icon: Users },
  { id: "rotate", label: "كذا حساب بالدور", hint: "رسالة للأول، اللي بعدها للتاني… وهكذا", icon: Repeat },
];
const KIND: Record<Place["kind"], { label: string; icon: typeof Building2 }> = {
  all: { label: "أي رسالة تانية", icon: Inbox },
  compound: { label: "كمبوند", icon: Building2 },
  mall: { label: "مول", icon: Store },
  project: { label: "مشروع", icon: Landmark },
};
const ROLE: Record<string, string> = { manager: "مدير", sales: "مبيعات", broker: "بروكر تابع" };

/** «مين يستلم الرسايل»: per compound / mall / project (and for everything else), which team accounts get the customer messages. */
export function MessageRouting({ companyId, canEdit = true }: { companyId: string; canEdit?: boolean }) {
  const members = useQuery({
    queryKey: ["route-members", companyId],
    queryFn: async () => ((await db.from("company_members").select("id, name, role, is_active").eq("company_id", companyId).order("created_at")).data ?? []) as Member[],
  });
  const places = useQuery({
    queryKey: ["route-places", companyId],
    queryFn: async () => {
      const [c, m, p, mp, cp] = await Promise.all([
        db.from("compounds").select("id, name").eq("developer_id", companyId).order("name"),
        db.from("malls").select("id, name").eq("developer_id", companyId).order("name"),
        db.from("projects").select("id, name").eq("developer_id", companyId).order("name"),
        db.from("properties").select("mall_id").eq("broker_id", companyId).eq("category", "mall").not("mall_id", "is", null).limit(1000),
        db.from("properties").select("compound_id").eq("broker_id", companyId).not("compound_id", "is", null).limit(1000),
      ]);
      const extra = async (table: string, ids: string[], have: { id: string }[]) => {
        const missing = [...new Set(ids)].filter((id) => !have.some((h) => h.id === id));
        return missing.length ? ((await db.from(table).select("id, name").in("id", missing)).data ?? []) : [];
      };
      const malls = [...(m.data ?? []), ...(await extra("malls", (mp.data ?? []).map((x: { mall_id: string }) => x.mall_id), m.data ?? []))];
      const compounds = [...(c.data ?? []), ...(await extra("compounds", (cp.data ?? []).map((x: { compound_id: string }) => x.compound_id), c.data ?? []))];
      const list: Place[] = [
        ...compounds.map((x: { id: string; name: string }) => ({ kind: "compound" as const, id: x.id, name: x.name })),
        ...malls.map((x: { id: string; name: string }) => ({ kind: "mall" as const, id: x.id, name: x.name })),
        ...(p.data ?? []).map((x: { id: string; name: string }) => ({ kind: "project" as const, id: x.id, name: x.name })),
      ];
      return list;
    },
  });
  const routes = useQuery({
    queryKey: ["message-routes", companyId],
    queryFn: async () => {
      const { data, error } = await db.from("message_routes").select("*").eq("company_id", companyId);
      if (error) throw error;
      return data as Route[];
    },
  });

  if (routes.isError) return <p className="rounded-2xl border bg-card p-6 text-sm text-muted-foreground">الخاصية دي هتشتغل بعد تحديث قاعدة البيانات الجاي.</p>;
  const team = members.data ?? [];
  const all: Place[] = [{ kind: "all", id: null, name: "أي رسالة مالهاش إعداد خاص" }, ...(places.data ?? [])];
  const find = (p: Place) => (routes.data ?? []).find((r) => r.scope_kind === p.kind && (r.scope_id ?? null) === p.id);

  return (
    <div className="space-y-3">
      <p className="max-w-3xl text-sm text-muted-foreground">
        حدد مين من فريقك يستلم رسايل العملاء لكل كمبوند أو مول أو مشروع. ده بيشمل طلبات الموقع ومحادثات الواتساب ومحادثات المنصة.
        العميل بيشوف اسم الشركة بس مهما كان مين اللي بيرد. صاحب الحساب والمديرين بيشوفوا كل الرسايل دايمًا، والمبيعات بيشوفوا اللي اتحوّل لهم بس.
        لو حساب اتوقف بيتخطّاه الدور، ولو مفيش حد متاح الرسالة بتفضل للشركة زي دلوقتي.
      </p>
      {!members.isLoading && team.filter((m) => m.is_active).length === 0 && (
        <p className="rounded-xl bg-[#f2b84b]/20 p-3 text-sm font-bold text-primary">لسه مفيش حسابات في الفريق. ضيف الفريق الأول (مدير مبيعات، سيلز…) وبعدين اختار مين يستلم.</p>
      )}
      {(routes.isLoading || places.isLoading) && <div className="h-24 animate-pulse rounded-2xl bg-muted" />}
      {!routes.isLoading && !places.isLoading && all.map((p) => (
        <RouteCard key={`${p.kind}-${p.id}`} companyId={companyId} place={p} route={find(p)} team={team} canEdit={canEdit} reload={() => routes.refetch()} />
      ))}
    </div>
  );
}

function RouteCard({ companyId, place, route, team, canEdit, reload }: { companyId: string; place: Place; route: Route | undefined; team: Member[]; canEdit: boolean; reload: () => void }) {
  const [mode, setMode] = useState<Mode>(route?.mode ?? "none");
  const [picked, setPicked] = useState<string[]>(route?.member_ids ?? []);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setMode(route?.mode ?? "none"); setPicked(route?.member_ids ?? []); }, [route?.id, route?.mode, route?.member_ids?.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
  const K = KIND[place.kind];
  const nameOf = (id: string) => team.find((m) => m.id === id);
  const dirty = mode !== (route?.mode ?? "none") || picked.join(",") !== (route?.member_ids ?? []).join(",");
  const shown = team.filter((m) => m.is_active || picked.includes(m.id));

  function toggle(id: string) {
    if (mode === "one") setPicked([id]);
    else setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]);
  }
  function pickMode(m: Mode) {
    setMode(m);
    if (m === "one" && picked.length > 1) setPicked(picked.slice(0, 1));
  }
  async function save() {
    if (mode !== "none" && picked.length === 0) { toast.error("اختار حساب واحد على الأقل"); return; }
    setBusy(true);
    let error: { message: string } | null = null;
    if (mode === "none") {
      if (route) ({ error } = await db.from("message_routes").delete().eq("id", route.id));
    } else if (route) {
      ({ error } = await db.from("message_routes").update({ mode, member_ids: picked }).eq("id", route.id));
    } else {
      ({ error } = await db.from("message_routes").insert({ company_id: companyId, scope_kind: place.kind, scope_id: place.id, mode, member_ids: picked }));
    }
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("اتحفظ — الرسايل الجاية هتمشي على كده");
    reload();
  }

  const summary = !route ? "زي دلوقتي: للشركة كلها"
    : route.mode === "one" ? `كله لـ ${nameOf(route.member_ids[0] ?? "")?.name ?? "حساب اتشال"}`
    : `${route.mode === "all" ? "مع بعض" : "بالدور"}: ${route.member_ids.map((id) => nameOf(id)?.name ?? "حساب اتشال").join("، ")}`;

  return (
    <div className="rounded-2xl border bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="grid size-9 place-items-center rounded-xl bg-teal-soft"><K.icon className="size-4 text-primary" /></span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold text-primary">{place.name}</p>
          <p className="text-xs text-muted-foreground">{K.label} · {summary}</p>
        </div>
        {route?.mode === "rotate" && route.last_member_id && <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-bold text-primary">آخر رسالة راحت لـ {nameOf(route.last_member_id)?.name ?? "—"}</span>}
      </div>
      {canEdit && (
        <fieldset disabled={busy} className="mt-3 space-y-3">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {MODES.map((m) => (
              <button key={m.id} type="button" onClick={() => pickMode(m.id)} aria-pressed={mode === m.id}
                className={`flex items-start gap-2 rounded-xl border p-3 text-start transition ${mode === m.id ? "border-teal bg-teal-soft" : "hover:bg-secondary"}`}>
                <m.icon className="mt-0.5 size-4 shrink-0 text-teal" />
                <span><span className="block text-sm font-bold text-primary">{m.label}</span><span className="block text-[11px] text-muted-foreground">{m.hint}</span></span>
              </button>
            ))}
          </div>
          {mode !== "none" && (
            <div>
              <p className="mb-2 text-xs font-bold text-muted-foreground">{mode === "one" ? "اختار الحساب:" : mode === "rotate" ? "اختار الحسابات (الدور بالترتيب ده):" : "اختار الحسابات:"}</p>
              <div className="flex flex-wrap gap-2">
                {shown.map((m) => {
                  const on = picked.includes(m.id);
                  const order = mode === "rotate" && on ? picked.indexOf(m.id) + 1 : null;
                  return (
                    <button key={m.id} type="button" onClick={() => toggle(m.id)} aria-pressed={on}
                      className={`inline-flex h-10 items-center gap-1.5 rounded-full border px-3 text-sm font-bold transition ${on ? "border-primary bg-primary text-primary-foreground" : "text-primary hover:bg-secondary"} ${m.is_active ? "" : "opacity-60"}`}>
                      {order && <span className="grid size-5 place-items-center rounded-full bg-teal text-[11px] text-accent-foreground">{order}</span>}
                      {m.name}<span className="text-[11px] font-normal opacity-80">· {ROLE[m.role] ?? m.role}{m.is_active ? "" : " · موقوف"}</span>
                    </button>
                  );
                })}
                {shown.length === 0 && <p className="text-xs text-muted-foreground">مفيش حسابات في الفريق.</p>}
              </div>
            </div>
          )}
          {dirty && <button type="button" onClick={save} className={btnPrimary}>{busy ? "..." : "حفظ"}</button>}
        </fieldset>
      )}
    </div>
  );
}

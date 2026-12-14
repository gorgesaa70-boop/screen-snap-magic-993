import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { fetchSearchEverything } from "@/components/site/search-everything";
import { formatPrice } from "@/components/site/data";
import { DEFAULT_WEIGHTS, explainOne, hasSignal, rankForYou, type Profile, type Weights } from "@/lib/vaie-rank";
import { usePersonal } from "@/lib/vaie-personal";
import { AbTestCard } from "./AbTestCard";

/**
 * «محرك الذكاء» (release 68): the intelligence engine's control center. Admin, or staff holding the section
 * (view = read, edit = change). Every change goes through the database, which checks the permission again.
 */
type Settings = {
  vaie_tracking: boolean; vaie_profiles: boolean; vaie_ranking: boolean; vaie_intent: boolean; vaie_also: boolean; vaie_notify: boolean;
  vaie_retention_days: number; vaie_notify_daily: number; vaie_notify_weekly: number; vaie_quiet_from: number; vaie_quiet_to: number;
};
type Version = { id: number; weights: Partial<Weights>; note: string | null; created_at: string };
type Admin = { can_edit: boolean; settings: Settings; weights: Partial<Weights>; versions: Version[] };

const SWITCHES: { key: keyof Settings; label: string; hint: string }[] = [
  { key: "vaie_tracking", label: "تتبع السلوك", hint: "تسجيل المشاهدة والحفظ والتواصل والبحث. لو اتقفل، كل اللي بعده بيقف تدريجيًا." },
  { key: "vaie_profiles", label: "ملفات الاهتمام", hint: "بتتحدث كل 10 دقايق من النشاط." },
  { key: "vaie_ranking", label: "الترتيب الشخصي", hint: "«مختار ليك» وترتيب نتائج البحث. لو اتقفل الموقع بيرجع للترتيب العادي بالظبط." },
  { key: "vaie_intent", label: "نية العميل على الليدز", hint: "درجة من 0 لـ 100 وإشعار «عميل نيته عالية»." },
  { key: "vaie_also", label: "«اللي شافوا ده شافوا كمان»", hint: "بيتحسب كل ليلة." },
  { key: "vaie_notify", label: "الإشعارات الذكية", hint: "نزول سعر، رجوع وحدة، وحدة جديدة مناسبة." },
];
const WEIGHT_LABELS: Record<keyof Weights, string> = {
  interest: "الاهتمامات", price: "الميزانية", area: "المنطقة", type: "النوع والغرض", behavior: "شبه اللي شافه", quality: "الجودة والطلب", fresh: "الجديد",
};
const SRC_LABELS: Record<string, string> = { for_you: "مختار ليك", continue: "كمّل من حيث وقفت", popular: "الأكثر طلبًا", similar: "عقارات مشابهة", also: "شافوا كمان" };
type View = "run" | "weights" | "metrics" | "why" | "quality" | "ab";

export function AiControl({ isAdmin }: { isAdmin: boolean }) {
  const q = useQuery({
    queryKey: ["vaie-admin"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("vaie_admin");
      if (error) throw new Error(error.message);
      return data as unknown as Admin;
    },
    retry: false,
  });
  const [view, setView] = useState<View>("run");
  if (q.isLoading) return <div className="h-40 animate-pulse rounded-2xl bg-muted" />;
  if (q.error || !q.data) return <p className="rounded-2xl border bg-card p-6 text-sm">لوحة محرك الذكاء محتاجة إصدار قاعدة البيانات 68، أو صلاحية «محرك الذكاء».</p>;
  const a = q.data;
  const views: [View, string][] = [["run", "التشغيل"], ["weights", "الأوزان"], ["metrics", "المؤشرات"], ["why", "ليه ظهر؟"], ["quality", "جودة البيانات"], ["ab", "تجربة A/B"]];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="أقسام محرك الذكاء">
        {views.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => setView(id)}
            className={`h-9 rounded-full border px-4 text-sm font-bold ${view === id ? "border-teal bg-teal text-white" : "bg-card text-primary"}`}>{label}</button>
        ))}
      </div>
      {!a.can_edit && <p className="rounded-xl border border-teal/40 bg-teal-soft px-4 py-2 text-sm font-bold text-primary">👁️ عندك «عرض بس» في محرك الذكاء.</p>}
      {view === "run" && <RunPanel a={a} />}
      {view === "weights" && <WeightsPanel a={a} />}
      {view === "metrics" && <Metrics />}
      {view === "why" && <WhyPanel weights={a.weights} />}
      {view === "quality" && <Metrics quality />}
      {view === "ab" && <AbTestCard canEdit={isAdmin} />}
    </div>
  );
}

function useSave() {
  const qc = useQueryClient();
  return async (fn: () => PromiseLike<{ error: { message: string } | null }>, ok: string) => {
    const { error } = await fn();
    if (error) { toast.error(error.message); return false; }
    toast.success(ok);
    void qc.invalidateQueries({ queryKey: ["vaie-admin"] });
    void qc.invalidateQueries({ queryKey: ["vaie-metrics"] });
    return true;
  };
}

function RunPanel({ a }: { a: Admin }) {
  const save = useSave();
  const [limits, setLimits] = useState({
    vaie_notify_daily: a.settings.vaie_notify_daily, vaie_notify_weekly: a.settings.vaie_notify_weekly,
    vaie_quiet_from: a.settings.vaie_quiet_from, vaie_quiet_to: a.settings.vaie_quiet_to, vaie_retention_days: a.settings.vaie_retention_days,
  });
  const set = (patch: Partial<Settings>, ok: string) => save(() => supabase.rpc("vaie_admin_set", { _patch: patch as unknown as Json }), ok);
  const num = (k: keyof typeof limits, label: string, min: number, max: number) => (
    <label className="text-xs font-bold text-foreground/80">{label}
      <input type="number" min={min} max={max} value={limits[k]} disabled={!a.can_edit}
        onChange={(e) => setLimits({ ...limits, [k]: Number(e.target.value) })}
        className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm" />
    </label>
  );
  return (
    <>
      <div className="rounded-2xl border bg-card p-4">
        <p className="mb-3 font-bold text-primary">المحركات</p>
        <ul className="divide-y">
          {SWITCHES.map((s) => {
            const on = !!a.settings[s.key];
            return (
              <li key={s.key} className="flex items-center justify-between gap-3 py-3">
                <div><p className="text-sm font-bold">{s.label}</p><p className="text-xs text-muted-foreground">{s.hint}</p></div>
                <button type="button" role="switch" aria-checked={on} aria-label={s.label} disabled={!a.can_edit}
                  onClick={() => { if (on && !confirm(`تقفل «${s.label}»؟`)) return; void set({ [s.key]: !on }, on ? `«${s.label}» اتقفل` : `«${s.label}» اشتغل`); }}
                  className={`h-9 shrink-0 rounded-full px-4 text-sm font-bold disabled:opacity-60 ${on ? "bg-teal text-white" : "border text-primary"}`}>{on ? "شغال" : "مقفول"}</button>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="rounded-2xl border bg-card p-4">
        <p className="mb-3 font-bold text-primary">حدود الإشعارات والبيانات</p>
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {num("vaie_notify_daily", "إشعارات في اليوم (0–5)", 0, 5)}
          {num("vaie_notify_weekly", "إشعارات في الأسبوع (0–20)", 0, 20)}
          {num("vaie_quiet_from", "الهدوء من الساعة", 0, 23)}
          {num("vaie_quiet_to", "لحد الساعة", 0, 23)}
          {num("vaie_retention_days", "نحتفظ بالأحداث (يوم، 30–365)", 30, 365)}
        </div>
        {a.can_edit && <button type="button" onClick={() => set(limits, "اتحفظ")} className="mt-3 h-10 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground">احفظ الحدود</button>}
      </div>
    </>
  );
}

function WeightsPanel({ a }: { a: Admin }) {
  const save = useSave();
  const [w, setW] = useState<Weights>({ ...DEFAULT_WEIGHTS, ...a.weights });
  const [note, setNote] = useState("");
  const total = Object.values(w).reduce((x, y) => x + y, 0) || 1;
  const changed = (Object.keys(w) as (keyof Weights)[]).filter((k) => w[k] !== DEFAULT_WEIGHTS[k]);
  const desc = (v: Partial<Weights>) => {
    const keys = Object.keys(v) as (keyof Weights)[];
    return keys.length ? keys.map((k) => `${WEIGHT_LABELS[k]} ${v[k]}`).join(" · ") : "الافتراضي";
  };
  return (
    <>
      <div className="rounded-2xl border bg-card p-4">
        <p className="font-bold text-primary">أوزان الترتيب</p>
        <p className="mb-3 text-xs text-muted-foreground">كل وزن من 0 لـ 100، والنسبة جنبه هي نصيبه من الدرجة. العمولة عمرها ما بتدخل في الترتيب.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {(Object.keys(w) as (keyof Weights)[]).map((k) => (
            <label key={k} className="block text-sm">
              <span className="flex justify-between font-bold"><span>{WEIGHT_LABELS[k]}</span><span className="text-muted-foreground">{w[k]} · {Math.round((100 * w[k]) / total)}٪</span></span>
              <input type="range" min={0} max={100} value={w[k]} disabled={!a.can_edit} aria-label={WEIGHT_LABELS[k]}
                onChange={(e) => setW({ ...w, [k]: Number(e.target.value) })} className="w-full accent-[hsl(var(--teal))]" />
            </label>
          ))}
        </div>
        {a.can_edit && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="سبب التغيير (اختياري)" className="h-10 min-w-0 flex-1 rounded-xl border bg-background px-3 text-sm" />
            <button type="button" onClick={async () => {
              const only = Object.fromEntries(changed.map((k) => [k, w[k]]));
              if (await save(() => supabase.rpc("vaie_weights_save", { _weights: only as unknown as Json, _note: (note || null) as string }), "الأوزان اتحفظت كإصدار جديد")) setNote("");
            }} className="h-10 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground">احفظ كإصدار جديد</button>
            <button type="button" onClick={() => setW({ ...DEFAULT_WEIGHTS })} className="h-10 rounded-full border px-4 text-sm font-bold text-primary">الافتراضي</button>
          </div>
        )}
      </div>
      <div className="rounded-2xl border bg-card p-4">
        <p className="mb-2 font-bold text-primary">الإصدارات</p>
        <ul className="divide-y text-sm">
          {a.versions.map((v, i) => (
            <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div>
                <p className="font-bold">#{v.id}{i === 0 && <span className="ms-2 rounded-full bg-teal-soft px-2 text-xs text-primary">الحالي</span>} <span className="font-normal text-muted-foreground">{new Date(v.created_at).toLocaleString("ar-EG")}</span></p>
                <p className="text-xs text-muted-foreground">{desc(v.weights)}{v.note ? ` — ${v.note}` : ""}</p>
              </div>
              {a.can_edit && i > 0 && (
                <button type="button" onClick={() => { if (confirm(`ترجع لإصدار #${v.id}؟`)) void save(() => supabase.rpc("vaie_weights_restore", { _id: v.id }), `رجعنا لإصدار #${v.id}`); }}
                  className="h-8 rounded-full border px-3 text-xs font-bold text-primary">رجّع ده</button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

type M = {
  days: number; visitors: number; views: number; rec_views: Record<string, number>; saves: number; contacts: number;
  searches: number; searches_found: number; leads: number; qualified: number; viewings: number; hot_leads: number; deals: number;
  smart_sent: number; smart_off: number; optouts: number; items_viewed: number; top10_share: number | null;
  quality: { day: string; accepted: number; bot: number; flood: number; repeat: number; bad: number }[];
  errors: number; runs: { at: string; ok: boolean; result: Record<string, number> | null; error: string | null }[]; last_also: string | null;
};
const pctOf = (n: number, d: number) => (d ? `${formatPrice(Math.round((100 * n) / d))}٪` : "—");

function Metrics({ quality = false }: { quality?: boolean }) {
  const [days, setDays] = useState(30);
  const q = useQuery({
    queryKey: ["vaie-metrics", days],
    queryFn: async () => { const { data, error } = await supabase.rpc("vaie_metrics", { _days: days }); if (error) throw new Error(error.message); return data as unknown as M; },
  });
  const m = q.data;
  const recTotal = m ? Object.values(m.rec_views).reduce((a, b) => a + b, 0) : 0;
  const Card = ({ label, value, sub }: { label: string; value: string | number; sub?: string | undefined }) => (
    <div className="rounded-2xl border bg-card p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-xl font-extrabold text-primary">{typeof value === "number" ? formatPrice(value) : value}</p>
      {sub && <p className="text-[11px] text-muted-foreground">{sub}</p>}
    </div>
  );
  return (
    <div className="space-y-3">
      <div className="flex gap-1" role="group" aria-label="الفترة">
        {[7, 30, 90].map((d) => (
          <button key={d} type="button" onClick={() => setDays(d)} aria-pressed={days === d}
            className={`h-8 rounded-full border px-3 text-xs font-bold ${days === d ? "border-primary bg-primary text-primary-foreground" : "text-primary"}`}>{d} يوم</button>
        ))}
      </div>
      {!m ? <div className="h-32 animate-pulse rounded-2xl bg-muted" /> : !quality ? (
        <>
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
            <Card label="زوار" value={m.visitors} />
            <Card label="فتح وحدات" value={m.views} />
            <Card label="من الترشيحات" value={pctOf(recTotal, m.views)} sub={`${formatPrice(recTotal)} فتحة`} />
            <Card label="حفظ" value={m.saves} sub={`${pctOf(m.saves, m.views)} من الفتحات`} />
            <Card label="نجاح البحث" value={pctOf(m.searches_found, m.searches)} sub={`${formatPrice(m.searches)} بحث، ${formatPrice(m.searches - m.searches_found)} من غير نتايج`} />
            <Card label="تحول لاستفسار" value={pctOf(m.leads, m.visitors)} sub={`${formatPrice(m.leads)} ليد · ${formatPrice(m.contacts)} ضغطة تواصل`} />
            <Card label="ليدز مؤهلة" value={m.qualified} sub={`${formatPrice(m.hot_leads)} نيتهم عالية`} />
            <Card label="معاينات" value={m.viewings} />
            <Card label="صفقات معتمدة" value={m.deals} />
            <Card label="إشعارات ذكية اتبعتت" value={m.smart_sent} sub={`${formatPrice(m.smart_off)} قفلوها · ${formatPrice(m.optouts)} قفلوا «خصّص تجربتي»`} />
            <Card label="تنوع المعروض" value={m.items_viewed} sub={m.top10_share == null ? "وحدة اتفتحت" : `وحدة اتفتحت · أعلى 10 خدوا ${formatPrice(m.top10_share)}٪ من الفتحات`} />
          </div>
          {recTotal > 0 && (
            <div className="rounded-2xl border bg-card p-4 text-sm">
              <p className="mb-2 font-bold text-primary">الفتح من كل شريط</p>
              <ul className="grid gap-1 sm:grid-cols-2">
                {Object.entries(m.rec_views).sort((a, b) => b[1] - a[1]).map(([k, n]) => <li key={k}>{SRC_LABELS[k] ?? k}: <b>{formatPrice(n)}</b></li>)}
              </ul>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Card label="أخطاء المحرك" value={m.errors} />
            <Card label="آخر تشغيل" value={m.runs[0] ? (m.runs[0].ok ? "تمام" : "فيه مشكلة") : "—"} sub={m.runs[0] ? new Date(m.runs[0].at).toLocaleString("ar-EG") : undefined} />
            <Card label="آخر حساب «شافوا كمان»" value={m.last_also ? new Date(m.last_also).toLocaleDateString("ar-EG") : "—"} />
          </div>
          <div className="overflow-x-auto rounded-2xl border bg-card p-4">
            <p className="mb-2 font-bold text-primary">الأحداث في اليوم</p>
            {m.quality.length === 0 ? <p className="text-sm text-muted-foreground">مفيش أحداث في الفترة دي.</p> : (
              <table className="w-full text-sm">
                <thead><tr className="text-xs text-muted-foreground"><th className="p-2 text-start">اليوم</th><th className="p-2">اتقبلت</th><th className="p-2">بوتات اتمنعت</th><th className="p-2">زيادة عن الحد</th><th className="p-2">مكررة</th><th className="p-2">غلط</th></tr></thead>
                <tbody>{m.quality.map((d) => (
                  <tr key={d.day} className="border-t text-center"><td className="p-2 text-start">{d.day}</td><td className="p-2 font-bold">{formatPrice(d.accepted)}</td><td className="p-2">{formatPrice(d.bot)}</td><td className="p-2">{formatPrice(d.flood)}</td><td className="p-2">{formatPrice(d.repeat)}</td><td className="p-2">{formatPrice(d.bad)}</td></tr>
                ))}</tbody>
              </table>
            )}
          </div>
          <div className="rounded-2xl border bg-card p-4 text-sm">
            <p className="mb-2 font-bold text-primary">آخر مرات التشغيل (كل 10 دقايق)</p>
            <ul className="space-y-1">
              {m.runs.map((r) => (
                <li key={r.at} className={r.ok ? "" : "text-destructive"}>
                  {new Date(r.at).toLocaleTimeString("ar-EG")} — {r.ok ? `ملفات ${r.result?.["profiles"] ?? 0} · نية ${r.result?.["intent"] ?? 0} · إشعارات ${r.result?.["sent"] ?? 0}` : r.error}
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}

type Explained = { found: true; label: string; profile: Profile } | { found: false; why: string };
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

function WhyPanel({ weights }: { weights: Partial<Weights> }) {
  const [ref, setRef] = useState("");
  const [unit, setUnit] = useState("");
  const [res, setRes] = useState<Explained | null>(null);
  const [busy, setBusy] = useState(false);
  const all = useQuery({ queryKey: ["search-everything"], queryFn: fetchSearchEverything });
  const { pub } = usePersonal();
  const ctx = useMemo(() => ({ weights, popularity: pub.popular }), [weights, pub.popular]);
  const prof = res?.found ? res.profile : null;
  const top = useMemo(() => (prof && all.data && hasSignal(prof) ? rankForYou(all.data, prof, ctx, 8) : []), [prof, all.data, ctx]);
  const picked = useMemo(() => {
    const id = unit.match(UUID)?.[0]?.toLowerCase();
    const p = id && all.data ? all.data.find((x) => x.id === id || x.parentId === id) : undefined;
    return p && prof && all.data ? { p, b: explainOne(p, prof, all.data, ctx) } : null;
  }, [unit, prof, all.data, ctx]);

  async function look() {
    setBusy(true);
    const { data, error } = await supabase.rpc("vaie_explain_profile", { _ref: ref });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    setRes(data as unknown as Explained);
  }
  const top3 = (m: Record<string, number> | undefined) => Object.entries(m ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k).join("، ") || "—";

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border bg-card p-4">
        <p className="font-bold text-primary">ليه العقار ده ظهر للعميل ده؟</p>
        <p className="mb-3 text-xs text-muted-foreground">اكتب رقم الليد (زي VA-000123) أو رقم الجهاز. هنحسب الترتيب بنفس القواعد اللي بتشتغل في متصفح العميل.</p>
        <form onSubmit={(e) => { e.preventDefault(); void look(); }} className="flex flex-wrap gap-2">
          <input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="VA-000123" dir="ltr" className="h-10 min-w-0 flex-1 rounded-xl border bg-background px-3 text-sm" />
          <button type="submit" disabled={busy || !ref.trim()} className="h-10 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground disabled:opacity-60">اعرض</button>
        </form>
        {res && !res.found && <p className="mt-3 text-sm text-muted-foreground">{res.why}</p>}
        {res?.found && (
          <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
            <p><b>{res.label}</b> · {formatPrice(res.profile.events_30d)} حدث في 30 يوم</p>
            <p>بيدوّر على: {top3(res.profile.types)}</p>
            <p>المناطق: {top3(res.profile.areas)}</p>
            <p>الميزانية: {res.profile.price_low ? `${formatPrice(res.profile.price_low)} – ${formatPrice(res.profile.price_high ?? res.profile.price_low)} ج.م` : "مش معروفة"}</p>
          </div>
        )}
      </div>
      {res?.found && (
        <>
          <div className="rounded-2xl border bg-card p-4">
            <p className="mb-2 font-bold text-primary">«مختار ليك» للعميل ده دلوقتي</p>
            {top.length === 0 ? <p className="text-sm text-muted-foreground">النشاط لسه قليل، فالعميل بيشوف الترتيب العادي.</p> : (
              <ol className="space-y-1 text-sm">
                {top.map((s) => <li key={s.p.id}><b>{s.score}</b> — {s.p.title}{s.reasons.length ? <span className="text-muted-foreground"> ({s.reasons.join(" · ")})</span> : null}</li>)}
              </ol>
            )}
          </div>
          <div className="rounded-2xl border bg-card p-4">
            <p className="mb-2 font-bold text-primary">وحدة معينة</p>
            <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="الصق رابط العقار أو الوحدة" dir="ltr" className="h-10 w-full rounded-xl border bg-background px-3 text-sm" />
            {unit && !picked && <p className="mt-2 text-xs text-muted-foreground">مش لاقيين الوحدة دي في المعروض دلوقتي.</p>}
            {picked && (
              <div className="mt-3 text-sm">
                <p className="mb-2"><b>{picked.p.title}</b> — الدرجة <b className="text-primary">{picked.b.score}</b>/100</p>
                <ul className="space-y-1">
                  {(Object.keys(picked.b.parts) as (keyof Weights)[]).map((k) => (
                    <li key={k} className="grid grid-cols-[7rem_1fr_3rem] items-center gap-2 text-xs">
                      <span>{WEIGHT_LABELS[k]} ({picked.b.weights[k]})</span>
                      <span className="h-3 rounded bg-secondary"><span className="block h-3 rounded bg-teal" style={{ width: `${Math.round(100 * picked.b.parts[k])}%` }} /></span>
                      <span className="text-end">{Math.round(100 * picked.b.parts[k])}٪</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

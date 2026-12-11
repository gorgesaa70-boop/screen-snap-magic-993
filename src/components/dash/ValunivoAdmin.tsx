import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Field, inputCls, btnPrimary, btnOutline } from "@/components/site/ui";

type Send = { id: number; kind: "lead" | "wa" | "test"; label: string | null; status: "sent" | "ok" | "failed"; attempts: number; http_status: number | null; error: string | null; answer: string | null; created_at: string };
type Status = { active: boolean; url: string; has_key: boolean; key_hint: string | null; net: boolean; sent_today: number; failed_today: number; recent: Send[];
  catalog?: { projects: number; units: number; properties: number; queued: number; failed_today: number };
  inbound?: { today: number; failed_today: number; last_at: string | null; pulled_at: string | null; error: string | null } };

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- types regenerate after release 58 is applied
const rpc = (fn: string, args?: Record<string, unknown>) => (supabase as any).rpc(fn, args);
const KIND: Record<Send["kind"], string> = { lead: "ليد", wa: "واتساب", test: "تجربة" };
const STATE: Record<Send["status"], [string, string]> = {
  ok: ["وصل", "text-teal"], sent: ["في الطريق", "text-muted-foreground"], failed: ["موصلش", "text-destructive"],
};

/** Release 60: projects, compounds, units and listings in VALUNIVO («الربط» there lists them). */
function ValunivoCatalog({ c, inbound, active, onDone }: { c: NonNullable<Status["catalog"]>; inbound?: Status["inbound"]; active: boolean; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  async function resync() {
    setBusy(true);
    const { data, error } = await rpc("valunivo_catalog_resync");
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(`اتحط ${data ?? 0} حاجة في الطابور — بتتبعت لوحدها (حوالي 150 كل دقيقة)`);
    onDone();
  }
  return (
    <div className="rounded-2xl border bg-card p-4 md:p-6">
      <p className="text-sm font-bold text-primary">المشاريع والعقارات في VALUNIVO</p>
      <p className="mt-1 text-xs text-muted-foreground">
        المشاريع والكمبوندات ووحداتها والعقارات المنشورة بتتبعت لوحدها وتتحدّث مع كل تعديل، عشان تظهر في شاشة «الربط» هناك
        (قاعدة توزيع لكل مشروع أو عقار، و«تبنّي» المشروع بيدخّل وحداته المخزون). بيمشي على اختيارك في «مين ليدزه تروح VALUNIVO؟».
      </p>
      <div className="mt-3 flex flex-wrap gap-4 text-sm">
        <span><b className="text-primary">{c.projects}</b> مشروع/كمبوند</span>
        <span><b className="text-primary">{c.units}</b> وحدة</span>
        <span><b className="text-primary">{c.properties}</b> عقار</span>
        {c.queued > 0 && <span className="text-muted-foreground">{active ? `${c.queued} في الطريق…` : `${c.queued} مستنيين تشغيل الربط`}</span>}
        {c.failed_today > 0 && <span className="text-destructive">{c.failed_today} موصلوش النهارده</span>}
      </div>
      {inbound && (
        <div className="mt-3 rounded-xl bg-muted/50 p-3 text-xs">
          <p className="font-bold text-primary">اللي جاي من VALUNIVO</p>
          <p className="mt-1 text-muted-foreground">الحجز والبيع والتأجير والسحب والتعديلات اللي بتتعمل في VALUNIVO بتظهر هنا لوحدها (كل دقيقة بالنهار، وكل نص ساعة بالليل).</p>
          <div className="mt-2 flex flex-wrap gap-4">
            <span><b className="text-primary">{inbound.today}</b> تعديل النهارده</span>
            {inbound.last_at && <span className="text-muted-foreground">آخر واحد {new Date(inbound.last_at).toLocaleString("ar-EG")}</span>}
            {inbound.failed_today > 0 && <span className="text-destructive">{inbound.failed_today} ماتطبقوش</span>}
            {inbound.error && <span className="text-destructive">VALUNIVO مردش: {inbound.error}</span>}
          </div>
        </div>
      )}
      <button disabled={busy || !active} onClick={resync} className={`${btnOutline} mt-3`}>ابعت المشاريع والعقارات من الأول</button>
    </div>
  );
}

type Account = { id: string; name: string; type: string; sync: boolean; active: boolean; listings: number };
const TYPE: Record<string, string> = { developer: "مطور", individual: "وسيط فرد", office: "شركة وساطة", owner: "مالك" };
type Filter = "all" | "developer" | "broker" | "on" | "off";
const FILTERS: [Filter, string][] = [["all", "الكل"], ["developer", "مطورين"], ["broker", "وسطاء"], ["on", "بيروح"], ["off", "مش بيروح"]];

/** Release 59: the admin picks, account by account, whose listing/project leads and owner chats go to VALUNIVO. */
function ValunivoAccounts() {
  const q = useQuery({
    queryKey: ["valunivo-accounts"],
    queryFn: async () => { const { data, error } = await rpc("valunivo_accounts"); if (error) throw error; return data as Account[]; },
  });
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [busy, setBusy] = useState(false);
  async function set(ids: string[], on: boolean) {
    if (!ids.length) return;
    setBusy(true);
    const { error } = await rpc("valunivo_set_accounts", { _ids: ids, _on: on });
    setBusy(false);
    if (error) { toast.error(/valunivo_set_accounts/.test(error.message) ? "محتاج تحديث قاعدة البيانات (إصدار 59)" : error.message); return; }
    toast.success(ids.length === 1 ? (on ? "هيروح VALUNIVO" : "مش هيروح VALUNIVO") : `اتغيّر ${ids.length} حساب`);
    void q.refetch();
  }

  if (q.isLoading) return null;
  if (q.error || !q.data) return <p className="text-sm text-destructive">اختيار الحسابات محتاج تحديث قاعدة البيانات (إصدار 59).</p>;
  const s = search.trim().toLowerCase();
  const rows = q.data.filter((a) =>
    (!s || a.name.toLowerCase().includes(s))
    && (filter === "all" || (filter === "developer" ? a.type === "developer" : filter === "broker" ? a.type === "individual" || a.type === "office"
      : filter === "on" ? a.sync : !a.sync)));
  const onCount = q.data.filter((a) => a.sync).length;
  return (
    <div className="rounded-2xl border bg-card p-4 md:p-6">
      <p className="text-sm font-bold text-primary">مين ليدزه تروح VALUNIVO؟ <span className="font-normal text-muted-foreground">({onCount} من {q.data.length} بيروح)</span></p>
      <p className="mt-1 text-xs text-muted-foreground">
        الحساب اللي «مش بيروح»: ليدز إعلاناته ومشاريعه ومحادثات عملائه معاه بتفضل عنده هنا بس. «اطلب عقارك» و«اعرض عقارك» والاستثمار واللي بتضيفه بنفسك بيروحوا دايماً.
        أي حساب جديد: المطور والمالك بيبدأوا «بيروح»، والوسيط «مش بيروح».
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input className={`${inputCls} max-w-xs`} placeholder="ابحث بالاسم" value={search} onChange={(e) => setSearch(e.target.value)} />
        {FILTERS.map(([k, l]) => (
          <button key={k} onClick={() => setFilter(k)} className={`rounded-full border px-3 py-1 text-xs font-bold ${filter === k ? "border-primary bg-primary text-primary-foreground" : "text-primary"}`}>{l}</button>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-2 text-xs">
        <button disabled={busy || !rows.some((a) => !a.sync)} onClick={() => set(rows.filter((a) => !a.sync).map((a) => a.id), true)} className="font-bold text-teal underline disabled:opacity-40">شغّل اللي ظاهرين ({rows.filter((a) => !a.sync).length})</button>
        <button disabled={busy || !rows.some((a) => a.sync)} onClick={() => set(rows.filter((a) => a.sync).map((a) => a.id), false)} className="font-bold text-destructive underline disabled:opacity-40">وقّف اللي ظاهرين ({rows.filter((a) => a.sync).length})</button>
      </div>
      {rows.length === 0 ? <p className="mt-3 text-xs text-muted-foreground">مفيش حسابات بالبحث ده.</p> : (
        <ul className="mt-3 max-h-96 divide-y overflow-y-auto text-sm">
          {rows.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-2 py-2">
              <span className="min-w-0">
                <b className="text-primary">{a.name}</b>
                <span className="ms-2 rounded-full bg-muted px-2 py-0.5 text-xs">{TYPE[a.type] ?? a.type}</span>
                <span className="ms-2 text-xs text-muted-foreground">{a.listings} إعلان/مشروع{!a.active && " · مش مفعّل"}</span>
              </span>
              <label className="flex shrink-0 cursor-pointer items-center gap-2 text-xs font-bold">
                <span className={a.sync ? "text-teal" : "text-muted-foreground"}>{a.sync ? "بيروح" : "مش بيروح"}</span>
                <input type="checkbox" role="switch" className="size-4" disabled={busy} checked={a.sync} onChange={(e) => set([a.id], e.target.checked)} />
              </label>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * لوحة الإدارة ← الإعدادات ← الربط مع VALUNIVO (release 58): every new lead and WhatsApp message goes to the office's
 * sales system by itself. The admin pastes VALUNIVO's key (from its «الربط» screen), turns it on and can test it.
 */
export function ValunivoAdmin() {
  const q = useQuery({
    queryKey: ["valunivo-status"],
    queryFn: async () => { const { data, error } = await rpc("valunivo_status"); if (error) throw error; return data as Status; },
    refetchInterval: 15_000,
  });
  const [url, setUrl] = useState("");
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (q.data) setUrl(q.data.url); }, [q.data?.url]); // eslint-disable-line react-hooks/exhaustive-deps

  async function save(active: boolean) {
    if (key.trim() && !/^va_[A-Za-z0-9_-]{16,}$/.test(key.trim())) { toast.error("المفتاح بيبدأ بـ va_ — انسخه من شاشة «الربط» في VALUNIVO"); return; }
    setBusy(true);
    const { error } = await rpc("valunivo_save", { _active: active, _url: url.trim() || null, _key: key.trim() || null });
    setBusy(false);
    if (error) { toast.error(/valunivo_save/.test(error.message) ? "الربط محتاج تحديث قاعدة البيانات (إصدار 58)" : error.message); return; }
    setKey("");
    toast.success(active ? "الربط شغّال — الليدز والرسايل الجديدة هتروح VALUNIVO" : "الربط اتوقف");
    void q.refetch();
  }
  async function test() {
    setBusy(true);
    const { error } = await rpc("valunivo_test");
    if (error) { setBusy(false); toast.error(error.message); return; }
    toast.info("بنجرّب… النتيجة هتظهر تحت خلال ثواني");
    setTimeout(() => { setBusy(false); void q.refetch(); }, 4000);
  }

  if (q.isLoading) return <p className="text-sm text-muted-foreground">...</p>;
  if (q.error || !q.data) return <p className="text-sm text-destructive">الربط مع VALUNIVO محتاج تحديث قاعدة البيانات (إصدار 58).</p>;
  const s = q.data;
  const lastTest = s.recent.find((x) => x.kind === "test");
  return (
    <div className="max-w-3xl space-y-4">
      <div className={`rounded-2xl border p-4 md:p-6 ${s.active ? "border-teal/50 bg-teal-soft/30" : "bg-card"}`}>
        <p className="text-sm font-bold text-primary">الحالة: {s.active ? <span className="text-teal">شغّال</span> : <span className="text-muted-foreground">متوقف</span>}
          {s.has_key && <span className="ms-2 text-xs font-normal text-muted-foreground">المفتاح {s.key_hint}</span>}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          وهو شغّال: كل ليد جديد (استفسار، طلب، اعرض عقارك، استثمار، واللي بتضيفه يدوي أو من Excel) بيروح VALUNIVO لوحده ويتوزع على السيلز هناك،
          وكل رسالة واتساب على رقم الشركة بتظهر في الليد بتاعها هناك. ليدز إعلانات ومشاريع كل مطور أو وسيط بتمشي على اختيارك في القايمة تحت.
          لو حاجة موصلتش بعد 3 محاولات بيوصلك إشعار باسم العميل.
        </p>
        {!s.net && <p className="mt-2 text-xs font-bold text-destructive">خدمة الإرسال (pg_net) مش متاحة في قاعدة البيانات — مفيش حاجة هتتبعت.</p>}
        <div className="mt-4 grid gap-3">
          <Field label={s.has_key ? "مفتاح جديد (سيبه فاضي عشان يفضل القديم)" : "المفتاح من VALUNIVO ← الربط ← فاليو عقار ← «مفتاح جديد»"}>
            <input className={`${inputCls} font-mono`} dir="ltr" autoComplete="off" placeholder="va_…" value={key} onChange={(e) => setKey(e.target.value)} />
          </Field>
          <Field label="عنوان الـ Webhook">
            <input className={`${inputCls} font-mono text-xs`} dir="ltr" value={url} onChange={(e) => setUrl(e.target.value)} />
          </Field>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {s.active ? (
            <>
              <button disabled={busy} onClick={() => save(true)} className={btnPrimary}>حفظ</button>
              <button disabled={busy} onClick={() => save(false)} className="h-11 rounded-xl border px-4 text-sm font-bold text-destructive">إيقاف الربط</button>
            </>
          ) : (
            <button disabled={busy || (!s.has_key && !key.trim())} onClick={() => save(true)} className={btnPrimary}>تشغيل الربط</button>
          )}
          <button disabled={busy || !s.active} onClick={test} className={btnOutline}>جرّب الربط</button>
        </div>
        {lastTest && (
          <p className={`mt-3 text-xs font-bold ${STATE[lastTest.status][1]}`}>
            آخر تجربة: {lastTest.status === "ok" ? (/"off"/.test(lastTest.answer ?? "") ? "المفتاح صح، بس الربط متوقف من ناحية VALUNIVO — شغّله هناك" : "المفتاح والعنوان صح ✅")
              : lastTest.status === "failed" ? `موصلتش (${lastTest.http_status ?? "مفيش رد"}${lastTest.http_status === 401 ? " — المفتاح غلط" : ""})` : "مستني الرد…"}
          </p>
        )}
      </div>

      {s.catalog && <ValunivoCatalog c={s.catalog} inbound={s.inbound} active={s.active} onDone={() => void q.refetch()} />}

      <ValunivoAccounts />

      <div className="rounded-2xl border bg-card p-4 md:p-6">
        <p className="text-sm font-bold text-primary">آخر 24 ساعة: {s.sent_today} اتبعت{s.failed_today > 0 && <span className="text-destructive"> · {s.failed_today} موصلش</span>}</p>
        {s.recent.length === 0 ? <p className="mt-2 text-xs text-muted-foreground">لسه مفيش حاجة اتبعتت.</p> : (
          <ul className="mt-3 divide-y text-sm">
            {s.recent.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span><span className="rounded-full bg-muted px-2 py-0.5 text-xs font-bold">{KIND[x.kind]}</span> <b className="text-primary">{x.label ?? "—"}</b></span>
                <span className="text-xs">
                  <span className={`font-bold ${STATE[x.status][1]}`}>{STATE[x.status][0]}</span>
                  {x.attempts > 1 && <span className="text-muted-foreground"> · محاولة {x.attempts}</span>}
                  {x.status === "failed" && x.error && <span className="text-muted-foreground"> · {x.http_status ?? ""} {x.error.slice(0, 60)}</span>}
                  <span className="ms-2 text-muted-foreground">{new Date(x.created_at).toLocaleString("ar-EG", { dateStyle: "short", timeStyle: "short" })}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

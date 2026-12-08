import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Field, inputCls, btnPrimary, btnOutline } from "@/components/site/ui";

type Send = { id: number; kind: "lead" | "wa" | "test"; label: string | null; status: "sent" | "ok" | "failed"; attempts: number; http_status: number | null; error: string | null; answer: string | null; created_at: string };
type Status = { active: boolean; url: string; has_key: boolean; key_hint: string | null; net: boolean; sent_today: number; failed_today: number; recent: Send[] };

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- types regenerate after release 58 is applied
const rpc = (fn: string, args?: Record<string, unknown>) => (supabase as any).rpc(fn, args);
const KIND: Record<Send["kind"], string> = { lead: "ليد", wa: "واتساب", test: "تجربة" };
const STATE: Record<Send["status"], [string, string]> = {
  ok: ["وصل", "text-teal"], sent: ["في الطريق", "text-muted-foreground"], failed: ["موصلش", "text-destructive"],
};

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
          وكل رسالة واتساب على رقم الشركة بتظهر في الليد بتاعها هناك. ليدز عقارات الوسطاء ومحادثات أصحاب الإعلانات مش بتتبعت.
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

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Building, Factory, GraduationCap } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { t } from "@/lib/i18n";
import { cleanPhone } from "@/lib/phone";
import { ARABIC_DIGITS, latinDigit } from "@/lib/digits";
import { inputCls, btnPrimary } from "@/components/site/ui";
import { SHARED_GENDER, SHARED_SHIFT, SHARED_STAY } from "@/components/site/data";

const WHO = [
  { id: "worker", label: "عامل / موظف في مصنع", icon: Factory },
  { id: "student", label: "طالب", icon: GraduationCap },
  { id: "company", label: "شركة عايزة سكن لعمالها", icon: Building },
] as const;

export type SharedUnitPick = { id: string; title: string; gender: string };

/** The shared housing request: for one listing (its page, or «احجز مكان» on the list) or a general «دوّرلي».
 *  `open` = there are listings; otherwise it reads «سجّل اهتمامك». */
export function SharedRequestForm({ open, unit, onClearUnit }: { open: boolean; unit: SharedUnitPick | null; onClearUnit?: () => void }) {
  const [f, setF] = useState({ gender: "", who: "worker" as (typeof WHO)[number]["id"], near: "", budget: "", count: "", name: "", phone: "", workplace: "", shift: "", stay: "", move_in: "" });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const digits = (v: string) => v.replace(ARABIC_DIGITS, latinDigit).replace(/\D/g, "");
  // A listing is men-only or women-only: the request follows it.
  useEffect(() => { if (unit) setF((c) => ({ ...c, gender: unit.gender })); }, [unit]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const phone = cleanPhone(f.phone);
    if (f.name.trim().length < 2 || !phone) { toast.error(t("اكتب الاسم ورقم هاتف صحيح")); return; }
    setBusy(true);
    const { error } = await supabase.from("shared_requests").insert({
      unit_id: unit?.id ?? null, who: f.who, gender: f.gender || null, name: f.name.trim().slice(0, 100), phone,
      near: f.near.trim().slice(0, 120) || null, budget: f.budget ? Number(f.budget) : null, people: f.count ? Math.min(Number(f.count), 500) : null,
      workplace: f.workplace.trim().slice(0, 120) || null, shift: f.who === "worker" && f.shift ? f.shift : null,
      stay: f.who === "student" && f.stay ? f.stay : null, move_in: f.move_in || null,
    });
    setBusy(false);
    if (error) { toast.error(error.message.startsWith("السكن ده") || error.message.startsWith("بعت طلبات") ? t(error.message) : t("الطلب ماتبعتش، جرّب تاني")); return; }
    setDone(true);
  }

  if (done) {
    return <div className="rounded-2xl border bg-card p-6 text-center"><p className="text-lg font-bold text-primary">{t("اتسجّلت ✓")}</p><p className="mt-2 text-sm text-muted-foreground">{t(open ? "طلبك وصل، وهنتواصل معاك بخصوص السكن." : "هنكلّمك أول ما الخدمة تفتح.")}</p></div>;
  }
  return (
    <form id="shared-request" onSubmit={submit} className="space-y-3 rounded-2xl border bg-card p-5">
      <p className="font-extrabold text-primary">{t(open ? "ابعت طلب سكن" : "سجّل اهتمامك")}</p>
      {unit && <p className="flex items-center justify-between gap-2 rounded-xl bg-secondary px-3 py-2 text-sm font-bold text-primary"><span>{unit.title}</span>{onClearUnit && <button type="button" className="text-xs underline" onClick={onClearUnit}>{t("إلغاء")}</button>}</p>}
      <div className="grid grid-cols-2 gap-1.5">
        {WHO.map((w) => (
          <button key={w.id} type="button" aria-pressed={f.who === w.id} onClick={() => setF({ ...f, who: w.id })}
            className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-bold ${f.who === w.id ? "border-teal bg-teal/10 text-primary" : "text-muted-foreground"}`}><w.icon className="size-4 shrink-0" />{t(w.label)}</button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <input className={`${inputCls} ${f.who === "company" ? "col-span-2" : ""}`} maxLength={120} placeholder={t(f.who === "student" ? "الجامعة أو المعهد" : f.who === "company" ? "اسم الشركة" : "بتشتغل فين؟ (المصنع أو الشركة)")} value={f.workplace} onChange={(e) => setF({ ...f, workplace: e.target.value })} />
        {f.who === "worker" && <select aria-label={t("الوردية")} className={inputCls} value={f.shift} onChange={(e) => setF({ ...f, shift: e.target.value })}><option value="">{t("الوردية")}</option>{Object.entries(SHARED_SHIFT).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}</select>}
        {f.who === "student" && <select aria-label={t("المدة")} className={inputCls} value={f.stay} onChange={(e) => setF({ ...f, stay: e.target.value })}><option value="">{t("المدة")}</option>{Object.entries(SHARED_STAY).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}</select>}
      </div>
      <label className="block text-xs font-bold text-muted-foreground">{t("هتدخل إمتى؟")}<input type="date" dir="ltr" className={`${inputCls} mt-1 text-right`} value={f.move_in} onChange={(e) => setF({ ...f, move_in: e.target.value })} /></label>
      <select aria-label={t("السكن لـ")} className={inputCls} value={f.gender} disabled={!!unit} onChange={(e) => setF({ ...f, gender: e.target.value })} required><option value="">{t("السكن لرجال ولا سيدات؟")}</option>{Object.entries(SHARED_GENDER).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}</select>
      {!unit && <input className={inputCls} placeholder={t("قريب من (مصنع، منطقة صناعية، جامعة...)")} value={f.near} onChange={(e) => setF({ ...f, near: e.target.value })} maxLength={80} />}
      <div className="grid grid-cols-2 gap-2.5">
        <input className={inputCls} inputMode="numeric" placeholder={t("الميزانية الشهرية (ج.م)")} value={f.budget} onChange={(e) => setF({ ...f, budget: digits(e.target.value) })} />
        <input className={inputCls} inputMode="numeric" placeholder={t("عدد الأفراد")} value={f.count} onChange={(e) => setF({ ...f, count: digits(e.target.value) })} />
      </div>
      <input className={inputCls} placeholder={t("الاسم")} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={100} required />
      <input className={inputCls} placeholder={t("رقم الهاتف")} dir="ltr" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} maxLength={20} required />
      <button disabled={busy} className={`${btnPrimary} w-full`}>{busy ? "..." : t("سجّلني")}</button>
    </form>
  );
}

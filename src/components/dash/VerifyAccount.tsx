import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { BadgeCheck, Check, CircleAlert, Clock, FileText, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useMe } from "@/hooks/useAuth";
import { Field, inputCls, btnPrimary, btnOutline } from "@/components/site/ui";
import { formatDate, type BrokerRow } from "@/components/site/data";
import { VERIFY_FILES, VERIFY_STATUS, MAX_FILE_MB, okFile, verifyKind, type VerifyKind } from "@/lib/verification";
import { latinDigit } from "@/lib/digits";

type Request = { id: string; kind: string; legal_name: string; national_id: string | null; cr_number: string | null; tax_number: string | null; files: Record<string, string>; status: string; review_note: string | null; created_at: string; reviewed_at: string | null };

/** The account's own verification requests, newest first. */
export function useMyVerification(brokerId: string) {
  return useQuery({
    queryKey: ["my-verification", brokerId],
    queryFn: async () => {
      const { data, error } = await supabase.from("account_verifications").select("*").eq("broker_id", brokerId).order("created_at", { ascending: false }).limit(10);
      if (error) return [] as Request[];
      return (data ?? []) as unknown as Request[];
    },
  });
}

/** «حالة الحساب» on the dashboard overview: what's done and what's left, with a button to the verify tab. */
export function AccountStatusCard({ broker, onVerify, onProfile }: { broker: BrokerRow; onVerify: () => void; onProfile: () => void }) {
  const reqs = useMyVerification(broker.id).data ?? [];
  const last = reqs[0];
  if (broker.verified_at) return null;
  const steps = [
    { done: true, label: "رقم الموبايل متأكد" },
    { done: !!(broker.photo_url && broker.bio), label: "صورة ونبذة في الملف الشخصي", action: onProfile },
    { done: last?.status === "pending", label: last?.status === "pending" ? "المستندات اتبعتت وقيد المراجعة" : last?.status === "rejected" ? "طلب التوثيق محتاج تعديل" : "ارفع مستندات التوثيق", action: onVerify, warn: last?.status === "rejected" },
    { done: false, label: "علامة «موثّق ✓»" },
  ];
  const pct = Math.round((steps.filter((s) => s.done).length / steps.length) * 100);
  return (
    <div className="rounded-2xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-extrabold text-primary">حالة الحساب</p>
        <span className="text-xs font-bold text-muted-foreground">{pct}%</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-teal transition-all" style={{ width: `${pct}%` }} /></div>
      <ul className="mt-3 space-y-1.5 text-sm">
        {steps.map((s) => (
          <li key={s.label} className="flex items-center gap-2">
            <span className={`grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white ${s.done ? "bg-teal" : s.warn ? "bg-destructive" : "bg-amber-500"}`}>{s.done ? "✓" : "!"}</span>
            {s.action && !s.done ? <button type="button" onClick={s.action} className="font-bold text-primary underline-offset-4 hover:underline">{s.label}</button> : <span>{s.label}</span>}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">الحساب الموثّق بياخد علامة «موثّق ✓» على اسمه وإعلاناته، وبيظهر قبل غير الموثّقين في دليل الوسطاء ونتايج البحث.</p>
      {last?.status !== "pending" && <button type="button" onClick={onVerify} className={`${btnPrimary} mt-3 w-full sm:w-auto`}>{last?.status === "rejected" ? "عدّل وابعت تاني" : "وثّق حسابك"}</button>}
    </div>
  );
}

/** The «توثيق الحساب» tab: status, the 3-step form, or the reason it was sent back. */
export function VerifyAccount({ broker }: { broker: BrokerRow }) {
  const { refetch: refetchMe } = useMe();
  const q = useMyVerification(broker.id);
  const reqs = q.data ?? [];
  const last = reqs[0];
  const [editing, setEditing] = useState(false);
  if (q.isLoading) return <div className="h-40 animate-pulse rounded-2xl bg-muted" />;

  if (broker.verified_at) {
    return (
      <div className="max-w-xl space-y-3 rounded-2xl border bg-card p-5">
        <p className="flex items-center gap-2 text-lg font-extrabold text-primary"><BadgeCheck className="size-6 text-teal" />حسابك موثّق</p>
        <p className="text-sm text-muted-foreground">من {formatDate(broker.verified_at)}. علامة «موثّق ✓» ظاهرة على اسمك وصفحتك وكل إعلاناتك، وحسابك بيظهر قبل غير الموثّقين.</p>
        <p className="rounded-xl bg-muted/60 p-3 text-xs text-muted-foreground">لو غيّرت اسم الحساب، العلامة بتتشال لحد ما نراجع المستندات تاني.</p>
      </div>
    );
  }
  if (last?.status === "pending") {
    return (
      <div className="max-w-xl space-y-3 rounded-2xl border bg-card p-5">
        <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${VERIFY_STATUS["pending"]!.cls}`}><Clock className="size-3.5" />قيد المراجعة</span>
        <p className="font-bold text-primary">{last.legal_name}</p>
        <p className="text-sm text-muted-foreground">اتبعت يوم {formatDate(last.created_at)} — {Object.keys(last.files ?? {}).length} ملفات. هيوصلك إشعار على الموقع وواتساب أول ما نراجع.</p>
      </div>
    );
  }
  const sentBack = last && (last.status === "rejected" || last.status === "revoked");
  if (sentBack && !editing) {
    return (
      <div className="max-w-xl space-y-3 rounded-2xl border bg-card p-5">
        <span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${VERIFY_STATUS[last.status]!.cls}`}>{VERIFY_STATUS[last.status]!.label}</span>
        {last.review_note && <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive"><b>السبب:</b> {last.review_note}</p>}
        <button type="button" className={btnPrimary} onClick={() => setEditing(true)}>عدّل وابعت تاني</button>
      </div>
    );
  }
  return <VerifyForm broker={broker} previous={sentBack ? last : undefined} onSent={() => { setEditing(false); void q.refetch(); void refetchMe(); }} />;
}

function VerifyForm({ broker, previous, onSent }: { broker: BrokerRow; previous?: Request | undefined; onSent: () => void }) {
  const { user } = useMe();
  const kind: VerifyKind = verifyKind(broker.account_type);
  const files = VERIFY_FILES[kind];
  const [step, setStep] = useState(1);
  const [f, setF] = useState({
    legal_name: previous?.legal_name ?? broker.name,
    national_id: previous?.national_id ?? "",
    cr_number: previous?.cr_number ?? broker.commercial_register ?? "",
    tax_number: previous?.tax_number ?? "",
  });
  // A file per key: a new pick, or (after a rejection) the one already uploaded, kept unless replaced.
  const [picked, setPicked] = useState<Record<string, File>>({});
  const kept = previous?.files ?? {};
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const previews = useMemo(() => Object.fromEntries(Object.entries(picked).filter(([, v]) => v.type.startsWith("image/")).map(([k, v]) => [k, URL.createObjectURL(v)])), [picked]);
  useEffect(() => () => { Object.values(previews).forEach((u) => URL.revokeObjectURL(u)); }, [previews]);

  const nid = latinDigit(f.national_id).replace(/\D/g, "");
  const step1Ok = f.legal_name.trim().length >= 2 && (kind === "individual" ? nid.length === 14 : !!f.cr_number.trim() && !!f.tax_number.trim());
  const step2Ok = files.every((x) => picked[x.key] || kept[x.key]);

  function pick(key: string, file: File | undefined) {
    if (!file) return;
    if (!okFile(file)) { toast.error(`صورة أو PDF، والحد الأقصى ${MAX_FILE_MB} ميجا`); return; }
    setPicked((p) => ({ ...p, [key]: file }));
  }

  async function send() {
    if (!user) return;
    setBusy(true);
    const paths: Record<string, string> = {};
    for (const x of files) {
      const file = picked[x.key];
      if (!file) { paths[x.key] = kept[x.key]!; continue; }
      const ext = (file.name.split(".").pop() ?? (file.type === "application/pdf" ? "pdf" : "jpg")).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "jpg";
      const path = `${user.id}/${Date.now()}-${x.key}.${ext}`;
      const up = await supabase.storage.from("verification-docs").upload(path, file, file.type ? { contentType: file.type, upsert: false } : { upsert: false });
      if (up.error) { setBusy(false); toast.error("الملف ماترفعش: " + up.error.message); return; }
      paths[x.key] = path;
    }
    const { error } = await supabase.from("account_verifications").insert({
      broker_id: broker.id, kind, legal_name: f.legal_name.trim(),
      national_id: kind === "individual" ? nid : null,
      cr_number: kind === "company" ? latinDigit(f.cr_number).trim() : null,
      tax_number: kind === "company" ? latinDigit(f.tax_number).trim() : null,
      files: paths,
    });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("اتبعت للمراجعة ✓");
    onSent();
  }

  return (
    <div className="max-w-xl space-y-4 rounded-2xl border bg-card p-5">
      <div>
        <p className="text-lg font-extrabold text-primary">توثيق الحساب</p>
        <p className="mt-1 text-sm text-muted-foreground">{kind === "individual" ? "بطاقتك الشخصية وصورة ليك بيها." : "السجل التجاري والبطاقة الضريبية وبطاقة المسؤول."} المستندات بيشوفها فريق المراجعة بس، ومش بتظهر لأي حد.</p>
      </div>
      <div className="flex gap-1.5" aria-label={`خطوة ${step} من 3`}>{[1, 2, 3].map((i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-teal" : "bg-muted"}`} />)}</div>

      {step === 1 && (
        <div className="space-y-3">
          <Field label={kind === "individual" ? "الاسم زي البطاقة" : "الاسم التجاري"}><input className={inputCls} value={f.legal_name} onChange={(e) => setF({ ...f, legal_name: e.target.value })} maxLength={160} /></Field>
          {kind === "individual" ? (
            <Field label="الرقم القومي (14 رقم)"><input className={inputCls} dir="ltr" inputMode="numeric" value={f.national_id} onChange={(e) => setF({ ...f, national_id: e.target.value })} maxLength={20} /></Field>
          ) : (
            <>
              <Field label="رقم السجل التجاري"><input className={inputCls} dir="ltr" value={f.cr_number} onChange={(e) => setF({ ...f, cr_number: e.target.value })} maxLength={40} /></Field>
              <Field label="رقم البطاقة الضريبية"><input className={inputCls} dir="ltr" value={f.tax_number} onChange={(e) => setF({ ...f, tax_number: e.target.value })} maxLength={40} /></Field>
            </>
          )}
          {kind === "individual" && f.national_id && nid.length !== 14 && <p className="text-xs font-bold text-destructive">الرقم القومي 14 رقم</p>}
          <button type="button" className={btnPrimary} disabled={!step1Ok} onClick={() => setStep(2)}>التالي</button>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-3">
          {files.map((x) => {
            const file = picked[x.key];
            const has = !!file || !!kept[x.key];
            return (
              <label key={x.key} className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed p-3 transition hover:border-teal ${has ? "border-teal/60 bg-teal-soft/30" : ""}`}>
                {previews[x.key] ? <img src={previews[x.key]} alt="" className="size-14 shrink-0 rounded-lg object-cover" />
                  : <span className="grid size-14 shrink-0 place-items-center rounded-lg bg-muted">{has ? <FileText className="size-6 text-teal" /> : <Upload className="size-6 text-muted-foreground" />}</span>}
                <span className="min-w-0 flex-1">
                  <span className="block font-bold text-primary">{x.label} {has && <Check className="inline size-4 text-teal" />}</span>
                  <span className="block truncate text-xs text-muted-foreground">{file ? file.name : kept[x.key] ? "مرفوع قبل كده — اختار ملف جديد لو عايز تبدّله" : x.hint ?? "صورة أو PDF"}</span>
                </span>
                <input type="file" accept="image/*,application/pdf" className="sr-only" onChange={(e) => pick(x.key, e.target.files?.[0])} />
              </label>
            );
          })}
          <div className="flex gap-2">
            <button type="button" className={btnOutline} onClick={() => setStep(1)}>رجوع</button>
            <button type="button" className={btnPrimary} disabled={!step2Ok} onClick={() => setStep(3)}>التالي</button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-3">
          <div className="rounded-xl bg-muted/60 p-3 text-sm">
            <p className="font-bold text-primary">{f.legal_name}</p>
            <p className="text-muted-foreground" dir="auto">{kind === "individual" ? `رقم قومي ${nid.slice(0, 3)}••••••••${nid.slice(-3)}` : `سجل ${f.cr_number} · بطاقة ضريبية ${f.tax_number}`} · {files.length} ملفات</p>
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1 size-4" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            <span>أقر إن البيانات والمستندات دي صحيحة وتخصّني{kind === "company" ? " أو تخص الشركة اللي بمثّلها" : ""}، وأنا مسؤول عنها.</span>
          </label>
          <div className="flex gap-2">
            <button type="button" className={btnOutline} onClick={() => setStep(2)} disabled={busy}>رجوع</button>
            <button type="button" className={btnPrimary} disabled={!agree || busy} onClick={() => void send()}>{busy ? "بيرفع..." : "إرسال للمراجعة"}</button>
          </div>
        </div>
      )}
      {previous?.review_note && <p className="flex items-start gap-1.5 text-xs text-destructive"><CircleAlert className="mt-0.5 size-3.5 shrink-0" />سبب الرفض المرة اللي فاتت: {previous.review_note}</p>}
    </div>
  );
}

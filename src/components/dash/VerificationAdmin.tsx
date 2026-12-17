import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { BadgeCheck, FileText, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { inputCls, btnPrimary, btnOutline, Avatar } from "@/components/site/ui";
import { ACCOUNT_LABEL, formatDate } from "@/components/site/data";
import { REJECT_REASONS, VERIFY_FILES, VERIFY_STATUS, type VerifyKind } from "@/lib/verification";

type Row = {
  id: string; broker_id: string; kind: VerifyKind; legal_name: string; national_id: string | null; cr_number: string | null; tax_number: string | null;
  files: Record<string, string>; status: string; review_note: string | null; reviewed_at: string | null; created_at: string;
  broker: { id: string; name: string; slug: string; account_type: string; verified_at: string | null; photo_url: string | null } | null;
};
const FILTERS = [
  { id: "pending", label: "مستنية" },
  { id: "approved", label: "موثّقين" },
  { id: "rejected", label: "مرفوضة" },
  { id: "revoked", label: "اتشال توثيقها" },
] as const;
const KEY = ["admin-data", "verifications"];

/** «طلبات التوثيق» (release 82): staff holding «التوثيق» check the papers and approve, send back or revoke. */
export function VerificationAdmin({ canEdit }: { canEdit: boolean }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState<string>("pending");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Row | null>(null);
  const list = useQuery({
    queryKey: [...KEY, status],
    queryFn: async () => {
      const { data, error } = await supabase.from("account_verifications")
        .select("*, broker:brokers!account_verifications_broker_id_fkey(id,name,slug,account_type,verified_at,photo_url)")
        .eq("status", status).order("created_at", { ascending: status === "pending" }).limit(300);
      if (error) throw error;
      return (data ?? []) as unknown as Row[];
    },
  });
  const counts = useQuery({
    queryKey: [...KEY, "count"],
    queryFn: async () => (await supabase.from("account_verifications").select("id", { count: "exact", head: true }).eq("status", "pending")).count ?? 0,
  });
  const term = q.trim();
  const rows = (list.data ?? []).filter((r) => !term || r.legal_name.includes(term) || (r.broker?.name ?? "").includes(term) || (r.cr_number ?? "").includes(term) || (r.national_id ?? "").includes(term));
  const reload = () => { void qc.invalidateQueries({ queryKey: KEY }); void qc.invalidateQueries({ queryKey: ["verified-accounts"] }); };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">الوسيط أو الشركة بيرفع البطاقة أو السجل التجاري من لوحته. بعد القبول بياخد «موثّق ✓» على اسمه وإعلاناته، وبيظهر قبل غير الموثّقين. كل قرار بيوصله إشعار على الموقع وواتساب، وبيتسجل في سجل التدقيق.</p>
      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((x) => (
          <button key={x.id} type="button" onClick={() => setStatus(x.id)} aria-pressed={status === x.id}
            className={`h-10 rounded-full border px-4 text-sm font-bold transition ${status === x.id ? "border-primary bg-primary text-primary-foreground" : "bg-card text-primary hover:border-teal"}`}>
            {x.label}{x.id === "pending" && counts.data ? ` (${counts.data})` : ""}
          </button>
        ))}
        <div className="relative ms-auto w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 start-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input className={`${inputCls} ps-9`} placeholder="بحث بالاسم أو الرقم" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>
      {list.isLoading ? <div className="h-32 animate-pulse rounded-2xl bg-muted" />
        : list.isError ? <p className="rounded-2xl border border-dashed p-6 text-center text-sm">الطلبات ماحمّلتش. لو الإصدار 82 لسه ماتطبقش على قاعدة البيانات، القسم ده هيشتغل بعده.</p>
        : rows.length === 0 ? <p className="rounded-2xl border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">مفيش طلبات هنا.</p>
        : (
          <div className="grid gap-3 md:grid-cols-2">
            {rows.map((r) => (
              <button key={r.id} type="button" onClick={() => setOpen(r)} className="flex items-center gap-3 rounded-2xl border bg-card p-3 text-start transition hover:border-teal">
                <Avatar name={r.broker?.name ?? r.legal_name} url={r.broker?.photo_url ?? null} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold text-primary">{r.broker?.name ?? r.legal_name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{ACCOUNT_LABEL[r.broker?.account_type ?? ""] ?? (r.kind === "individual" ? "وسيط فرد" : "شركة")} · {formatDate(r.created_at)}</span>
                </span>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${VERIFY_STATUS[r.status]?.cls ?? ""}`}>{VERIFY_STATUS[r.status]?.label ?? r.status}</span>
              </button>
            ))}
          </div>
        )}
      {open && <Review row={open} canEdit={canEdit} onClose={() => setOpen(null)} onDone={() => { setOpen(null); reload(); }} />}
    </div>
  );
}

function Review({ row, canEdit, onClose, onDone }: { row: Row; canEdit: boolean; onClose: () => void; onDone: () => void }) {
  const files = VERIFY_FILES[row.kind] ?? [];
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [mode, setMode] = useState<"" | "reject" | "revoke">("");
  const [reasons, setReasons] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  // Short signed links (5 minutes) for the private files.
  useEffect(() => {
    let live = true;
    void (async () => {
      const out: Record<string, string> = {};
      for (const f of files) {
        const p = row.files?.[f.key];
        if (!p) continue;
        const { data } = await supabase.storage.from("verification-docs").createSignedUrl(p, 300);
        if (data?.signedUrl) out[f.key] = data.signedUrl;
      }
      if (live) setUrls(out);
    })();
    return () => { live = false; };
  }, [row.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const reason = [...reasons, note.trim()].filter(Boolean).join(" — ");
  async function decide(approve: boolean) {
    setBusy(true);
    const { error } = await supabase.rpc("review_account_verification", approve ? { _id: row.id, _approve: true } : { _id: row.id, _approve: false, _note: reason });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(approve ? "الحساب اتوثّق ✓ ووصله إشعار" : "اترفض ووصله السبب");
    onDone();
  }
  async function revoke() {
    setBusy(true);
    const { error } = await supabase.rpc("revoke_account_verification", { _broker: row.broker_id, _note: reason });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("اتشال التوثيق ووصله السبب");
    onDone();
  }
  const isPdf = (key: string) => (row.files?.[key] ?? "").toLowerCase().endsWith(".pdf");

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogTitle className="flex flex-wrap items-center gap-2">{row.broker?.name ?? row.legal_name}
          {row.broker?.verified_at && <span className="inline-flex items-center gap-1 rounded-full bg-teal-soft px-2 py-0.5 text-xs font-bold text-primary"><BadgeCheck className="size-3.5" />موثّق من {formatDate(row.broker.verified_at)}</span>}
        </DialogTitle>
        <DialogDescription>{row.kind === "individual" ? "وسيط فرد" : "شركة"} · اتبعت {formatDate(row.created_at)}{row.reviewed_at ? ` · اتراجع ${formatDate(row.reviewed_at)}` : ""}</DialogDescription>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-xl bg-muted/60 p-3 text-sm">
          <dt className="font-bold text-primary">{row.kind === "individual" ? "الاسم في البطاقة" : "الاسم التجاري"}</dt><dd>{row.legal_name}</dd>
          {row.national_id && <><dt className="font-bold text-primary">الرقم القومي</dt><dd dir="ltr" className="text-end">{row.national_id}</dd></>}
          {row.cr_number && <><dt className="font-bold text-primary">السجل التجاري</dt><dd dir="ltr" className="text-end">{row.cr_number}</dd></>}
          {row.tax_number && <><dt className="font-bold text-primary">البطاقة الضريبية</dt><dd dir="ltr" className="text-end">{row.tax_number}</dd></>}
          <dt className="font-bold text-primary">اسم الحساب</dt><dd>{row.broker?.name}{row.broker?.slug && <Link to="/brokers/$slug" params={{ slug: row.broker.slug }} target="_blank" className="ms-2 text-xs font-bold text-teal underline">الصفحة</Link>}</dd>
        </dl>
        {row.review_note && <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive"><b>ملاحظة المراجعة:</b> {row.review_note}</p>}
        <div className="grid grid-cols-2 gap-2">
          {files.map((f) => (
            <a key={f.key} href={urls[f.key]} target="_blank" rel="noreferrer" className="group block overflow-hidden rounded-xl border bg-muted/40">
              {urls[f.key] && !isPdf(f.key) ? <img src={urls[f.key]} alt={f.label} className="aspect-[4/3] w-full object-cover transition group-hover:opacity-90" />
                : <span className="grid aspect-[4/3] place-items-center text-muted-foreground"><FileText className="size-8" /></span>}
              <span className="block px-2 py-1.5 text-xs font-bold text-primary">{f.label}{!row.files?.[f.key] && " — مش موجود"}</span>
            </a>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">الروابط بتقفل بعد 5 دقايق؛ افتح الطلب تاني لو قفلت.</p>

        {canEdit && (row.status === "pending" || (row.status === "approved" && row.broker?.verified_at)) && (
          <div className="space-y-3 border-t pt-3">
            {mode ? (
              <>
                <p className="font-bold text-primary">{mode === "reject" ? "سبب الرفض" : "سبب سحب التوثيق"}</p>
                {mode === "reject" && (
                  <div className="flex flex-wrap gap-2">
                    {REJECT_REASONS.map((x) => (
                      <button key={x} type="button" aria-pressed={reasons.includes(x)} onClick={() => setReasons((r) => r.includes(x) ? r.filter((y) => y !== x) : [...r, x])}
                        className={`rounded-full border px-3 py-1.5 text-xs font-bold ${reasons.includes(x) ? "border-primary bg-primary text-primary-foreground" : "bg-card text-primary"}`}>{x}</button>
                    ))}
                  </div>
                )}
                <textarea className={`${inputCls} h-20 py-2`} placeholder="ملاحظة توصل للوسيط…" value={note} onChange={(e) => setNote(e.target.value)} maxLength={400} />
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={`${btnPrimary} bg-destructive hover:bg-destructive/90`} disabled={busy || !reason} onClick={() => void (mode === "reject" ? decide(false) : revoke())}>{busy ? "..." : mode === "reject" ? "تأكيد الرفض" : "تأكيد سحب التوثيق"}</button>
                  <button type="button" className={btnOutline} onClick={() => { setMode(""); setReasons([]); setNote(""); }}>رجوع</button>
                </div>
              </>
            ) : row.status === "pending" ? (
              <div className="flex flex-wrap gap-2">
                <button type="button" className={btnPrimary} disabled={busy} onClick={() => void decide(true)}><BadgeCheck className="size-4" />{busy ? "..." : "قبول وتوثيق"}</button>
                <button type="button" className={`${btnOutline} border-destructive text-destructive hover:bg-destructive hover:text-white`} onClick={() => setMode("reject")}>رفض بسبب</button>
              </div>
            ) : (
              <button type="button" className={`${btnOutline} border-destructive text-destructive hover:bg-destructive hover:text-white`} onClick={() => setMode("revoke")}>سحب التوثيق</button>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

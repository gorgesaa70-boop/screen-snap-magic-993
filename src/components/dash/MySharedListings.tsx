import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { BedDouble, ImagePlus, MessageCircle, Minus, Pencil, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { Field, inputCls, btnOutline, btnPrimary } from "@/components/site/ui";
import { SHARED_GENDER, SHARED_INCLUDES, SHARED_KIND, SHARED_OWNER_STAGE, SHARED_REVIEW, SHARED_SHIFT, SHARED_STAY, SHARED_WHO, formatDate, formatPrice, uploadImage } from "@/components/site/data";
import { SharedThread } from "@/components/dash/SharedThread";
import { ARABIC_DIGITS, latinDigit } from "@/lib/digits";
import { thumb } from "@/lib/images";

type Unit = Tables<"shared_units">;
const num = (x: string) => x.replace(ARABIC_DIGITS, latinDigit).replace(/\D/g, "");
/** Owners list a whole apartment, a room in one, or a bed in a room (not «سكن جماعي», which the team runs). */
const OWNER_KINDS = ["apartment", "room", "bed"] as const;
const PRICE_LABEL: Record<string, string> = { apartment: "إيجار الشقة في الشهر (ج.م)", room: "إيجار الأوضة في الشهر (ج.م)", bed: "إيجار السرير في الشهر (ج.م)" };
const PLACES_LABEL: Record<string, string> = { apartment: "بتساع كام فرد", room: "عدد الأوض المعروضة", bed: "عدد الأسرّة المعروضة" };
const EMPTY = { title: "", kind: "bed", gender: "", area: "", near: "", address: "", description: "", monthly_price: "", total_places: "1", owner_name: "", photos: [] as string[], deposit: "", includes: [] as string[] };
type Form = typeof EMPTY & { id?: string };

const useMine = () => useQuery({
  queryKey: ["my-shared-units"],
  queryFn: async () => {
    const { data: s } = await supabase.auth.getSession();
    const uid = s.session?.user.id;
    if (!uid) return [];
    const { data, error } = await supabase.from("shared_units").select("*").eq("owner_id", uid).order("created_at", { ascending: false });
    return error ? [] : data;
  },
});

/** «سكن مشترك» inside «إعلاناتي»: the owner lists their place, Value Aqar reviews it, and the owner keeps the free places current. */
export function MySharedListings() {
  const q = useMine();
  const [form, setForm] = useState<Form | null>(null);
  // Coming from «اعرض سكنك» on the shared housing page: open the form straight away.
  useEffect(() => {
    const to = new URLSearchParams(window.location.search).get("shared");
    if (to === "1") {
      setForm({ ...EMPTY });
      setTimeout(() => document.getElementById("my-shared")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    } else if (to === "requests") {
      setTimeout(() => document.getElementById("my-shared-requests")?.scrollIntoView({ behavior: "smooth", block: "start" }), 400);
    }
  }, []);
  const list = q.data ?? [];
  const patch = async (u: Unit, p: Partial<Unit>, ok?: string) => {
    const { error } = await supabase.from("shared_units").update(p).eq("id", u.id);
    if (error) toast.error(error.message); else { if (ok) toast.success(ok); void q.refetch(); }
  };
  return (
    <section id="my-shared" className="mt-8 max-w-3xl space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-primary"><BedDouble className="size-5 text-teal" />سكن مشترك للعمال والطلبة</h2>
          <p className="text-xs text-muted-foreground">اعرض شقة أو أوضة أو سرير مجانًا. الإعلان بيتراجع من فاليو عقار قبل ما يظهر.</p>
        </div>
        {!form && <button className={btnPrimary} onClick={() => setForm({ ...EMPTY })}><Plus className="size-4" />اعرض سكن</button>}
      </div>
      {form && <OwnerForm f={form} setF={setForm} onDone={() => { setForm(null); void q.refetch(); }} />}
      {list.length === 0 && !form && !q.isLoading && <p className="rounded-2xl border border-dashed bg-card p-6 text-center text-sm text-muted-foreground">لسه ماعرضتش سكن مشترك.</p>}
      {list.map((u) => {
        const free = u.free_places ?? u.total_places;
        const review = SHARED_REVIEW[u.review_status];
        return (
          <div key={u.id} className="flex flex-col gap-3 rounded-2xl border bg-card p-3 sm:flex-row sm:items-start">
            {u.photos[0] ? <img src={thumb(u.photos[0])} alt="" loading="lazy" className="h-28 w-full rounded-xl object-cover sm:h-20 sm:w-28" /> : <div className="grid h-20 w-full place-items-center rounded-xl bg-secondary text-primary sm:w-28"><BedDouble className="size-8" /></div>}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                {review && <span className={`rounded-full px-2.5 py-0.5 ${review.cls}`}>{u.review_status === "pending" ? "بيتراجع من فاليو عقار" : review.label}</span>}
                {!u.is_active && <span className="rounded-full bg-muted px-2.5 py-0.5 text-muted-foreground">موقوف</span>}
                {u.featured_until && new Date(u.featured_until).getTime() > Date.now() && <span className="rounded-full bg-[#f2b84b]/30 px-2.5 py-0.5 text-primary">⭐ مميز لحد {formatDate(u.featured_until)}</span>}
                <span className="rounded-full bg-secondary px-2.5 py-0.5 text-primary">{SHARED_KIND[u.kind]} · {SHARED_GENDER[u.gender]}</span>
              </div>
              <p className="mt-1 truncate font-bold text-primary">{u.title}</p>
              {u.review_status === "approved" && u.is_active && <a href={`/shared-housing/${u.id}`} target="_blank" rel="noreferrer" className="text-xs font-bold text-teal underline">شوف صفحة الإعلان</a>}
              <p className="text-sm text-muted-foreground">{formatPrice(Number(u.monthly_price))} ج.م في الشهر{u.area ? ` · ${u.area}` : ""}</p>
              {u.review_status === "rejected" && u.reject_reason && <p className="mt-1 rounded-lg bg-destructive/10 px-2 py-1 text-xs font-bold text-destructive">سبب الرفض: {u.reject_reason}. عدّل الإعلان وهيتراجع تاني.</p>}
              <div className="mt-2 flex items-center gap-2 text-sm">
                <span className="font-bold text-primary">فاضي:</span>
                <button aria-label="أقل" className="grid size-8 place-items-center rounded-lg border" disabled={free <= 0} onClick={() => patch(u, { free_places: free - 1 })}><Minus className="size-3.5" /></button>
                <b className="w-8 text-center">{formatPrice(free)}</b>
                <button aria-label="أكتر" className="grid size-8 place-items-center rounded-lg border" disabled={free >= u.total_places} onClick={() => patch(u, { free_places: free + 1 })}><Plus className="size-3.5" /></button>
                <span className="text-xs text-muted-foreground">من {formatPrice(u.total_places)}</span>
                {free === 0 && <span className="text-xs font-bold text-destructive">اتملى</span>}
              </div>
            </div>
            <div className="flex flex-wrap gap-2 sm:flex-col">
              <button className={`${btnOutline} h-9 px-3 text-xs`} onClick={() => setForm({ id: u.id, title: u.title, kind: u.kind, gender: u.gender, area: u.area ?? "", near: u.near ?? "", address: u.address ?? "", description: u.description ?? "", monthly_price: String(u.monthly_price), total_places: String(u.total_places), owner_name: u.owner_name ?? "", photos: u.photos, deposit: u.deposit == null ? "" : String(u.deposit), includes: u.includes ?? [] })}><Pencil className="size-3.5" />تعديل</button>
              <button className={`${btnOutline} h-9 px-3 text-xs`} onClick={() => patch(u, { is_active: !u.is_active }, u.is_active ? "الإعلان اتوقف" : "الإعلان رجع")}>{u.is_active ? "إيقاف" : "تشغيل"}</button>
              <button aria-label="مسح" className="grid size-9 place-items-center rounded-lg text-destructive hover:bg-destructive/10" onClick={async () => {
                if (!confirm("مسح الإعلان ده؟")) return;
                const { error } = await supabase.from("shared_units").delete().eq("id", u.id);
                if (error) toast.error("الإعلان ماتمسحش، أوقفه بدل المسح"); else void q.refetch();
              }}><Trash2 className="size-4" /></button>
            </div>
          </div>
        );
      })}
      {list.length > 0 && <OwnerRequests />}
    </section>
  );
}

/** Requests on the owner's listings: the tenant's details (never their phone), the owner's answer, and the thread. */
function OwnerRequests() {
  const q = useQuery({
    queryKey: ["my-shared-listing-requests"],
    queryFn: async () => { const { data, error } = await supabase.rpc("my_shared_listing_requests"); return error ? [] : (data ?? []); },
  });
  const [open, setOpen] = useState<string | null>(null);
  const reply = async (id: string, stage: string) => {
    const { error } = await supabase.rpc("shared_owner_reply", { _request: id, _stage: stage });
    if (error) toast.error(error.message); else { toast.success("ردك وصل للمستأجر"); void q.refetch(); }
  };
  const list = q.data ?? [];
  const waiting = list.filter((r) => !r.owner_stage).length;
  return (
    <div id="my-shared-requests" className="space-y-2 pt-4">
      <h3 className="font-extrabold text-primary">طلبات على سكنك{waiting ? <span className="ms-2 rounded-full bg-destructive px-2 py-0.5 text-[11px] text-destructive-foreground">{formatPrice(waiting)} مستني ردك</span> : null}</h3>
      {list.length === 0 && !q.isLoading && <p className="rounded-2xl border border-dashed bg-card p-5 text-center text-sm text-muted-foreground">لسه مفيش طلبات. أول ما حد يطلب سكنك هيوصلك إشعار.</p>}
      {list.map((r) => {
        const st = r.owner_stage ? SHARED_OWNER_STAGE[r.owner_stage] : null;
        const details = [
          SHARED_WHO[r.who], r.gender ? SHARED_GENDER[r.gender] : null, r.people ? `${formatPrice(r.people)} فرد` : null,
          r.workplace ? (r.who === "student" ? `يدرس في ${r.workplace}` : `يشتغل في ${r.workplace}`) : null,
          r.shift ? `وردية ${SHARED_SHIFT[r.shift]}` : null, r.stay ? `المدة: ${SHARED_STAY[r.stay]}` : null,
          r.move_in ? `يدخل ${formatDate(r.move_in)}` : null, r.budget ? `ميزانية ${formatPrice(Number(r.budget))} ج.م` : null,
        ].filter(Boolean).join(" · ");
        return (
          <div key={r.id} className="rounded-2xl border bg-card p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold text-primary">{r.name} <span className="text-xs font-semibold text-muted-foreground" dir="ltr">H-{String(r.request_no).padStart(6, "0")}</span></p>
              {st ? <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${st.cls}`}>{st.label}</span> : <span className="rounded-full bg-destructive/10 px-2.5 py-0.5 text-[11px] font-bold text-destructive">مستني ردك</span>}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">{r.unit_title} · {formatDate(r.created_at)}</p>
            <p className="mt-1 text-xs">{details}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {Object.entries(SHARED_OWNER_STAGE).map(([k, v]) => (
                <button key={k} type="button" aria-pressed={r.owner_stage === k} onClick={() => void reply(r.id, k)} className={`h-9 rounded-full border px-3 text-xs font-bold ${r.owner_stage === k ? "border-primary bg-primary text-primary-foreground" : "bg-card text-primary hover:border-teal"}`}>{v.label}</button>
              ))}
              <button type="button" className={`${btnOutline} h-9 px-3 text-xs`} onClick={() => setOpen(open === r.id ? null : r.id)}><MessageCircle className="size-3.5" />رسايل{r.messages ? ` (${formatPrice(r.messages)})` : ""}{r.last_sender && r.last_sender !== "owner" ? " •" : ""}</button>
            </div>
            {open === r.id && <SharedThread requestId={r.id} onSent={() => void q.refetch()} />}
          </div>
        );
      })}
    </div>
  );
}

function OwnerForm({ f, setF, onDone }: { f: Form; setF: (x: Form | null) => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<Form>) => setF({ ...f, ...p });
  const addPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])].filter((x) => x.type.startsWith("image/")).slice(0, 12 - f.photos.length);
    e.target.value = "";
    setBusy(true);
    const urls = [...f.photos];
    try { for (const file of files) urls.push(await uploadImage(file)); } catch (err) { toast.error(err instanceof Error ? err.message : "الصورة ماترفعتش"); }
    setBusy(false);
    setF({ ...f, photos: urls });
  };
  const save = async () => {
    if (f.title.trim().length < 3) { toast.error("اكتب عنوان للإعلان"); return; }
    if (!f.gender) { toast.error("اختار السكن لرجالة ولا لسيدات"); return; }
    if (!f.monthly_price) { toast.error("اكتب الإيجار الشهري"); return; }
    if (!f.area.trim()) { toast.error("اكتب المنطقة"); return; }
    const total = Math.min(Math.max(1, Number(f.total_places || 1)), 500);
    const row = { title: f.title.trim(), kind: f.kind, gender: f.gender, area: f.area.trim() || null, near: f.near.trim() || null, address: f.address.trim() || null, description: f.description.trim() || null, monthly_price: Number(f.monthly_price), total_places: total, owner_name: f.owner_name.trim() || null, photos: f.photos, deposit: f.deposit === "" ? null : Number(f.deposit), includes: f.includes };
    setBusy(true);
    const { data: s } = await supabase.auth.getSession();
    const { error } = f.id
      ? await supabase.from("shared_units").update(row).eq("id", f.id)
      : await supabase.from("shared_units").insert({ ...row, owner_id: s.session?.user.id ?? null, free_places: total });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(f.id ? "اتحفظ، والإعلان هيتراجع تاني لو غيّرت بياناته" : "الإعلان اتبعت، وهيظهر بعد مراجعة فاليو عقار");
    onDone();
  };
  return (
    <div className="space-y-3 rounded-2xl border bg-card p-4">
      <div className="flex flex-wrap gap-1.5">
        {OWNER_KINDS.map((k) => <button key={k} type="button" aria-pressed={f.kind === k} onClick={() => set({ kind: k })} className={`h-10 rounded-full border px-4 text-sm font-bold ${f.kind === k ? "border-primary bg-primary text-primary-foreground" : "bg-card text-primary"}`}>{SHARED_KIND[k]}</button>)}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <Field label="عنوان الإعلان"><input className={inputCls} maxLength={120} placeholder="مثلًا: سرير في أوضة لطالبين قريب من الجامعة" value={f.title} onChange={(e) => set({ title: e.target.value })} /></Field>
        <Field label="السكن لـ"><select className={inputCls} value={f.gender} onChange={(e) => set({ gender: e.target.value })}><option value="">اختار</option>{Object.entries(SHARED_GENDER).map(([k, v]) => <option key={k} value={k}>{v} بس</option>)}</select></Field>
        <Field label="المنطقة"><input className={inputCls} maxLength={100} placeholder="برج العرب الجديدة، الحي الأول…" value={f.area} onChange={(e) => set({ area: e.target.value })} /></Field>
        <Field label="قريب من (منطقة صناعية، مصنع، جامعة…)"><input className={inputCls} maxLength={120} value={f.near} onChange={(e) => set({ near: e.target.value })} /></Field>
        <Field label={PRICE_LABEL[f.kind] ?? "الإيجار الشهري (ج.م)"}><input className={inputCls} inputMode="numeric" value={f.monthly_price} onChange={(e) => set({ monthly_price: num(e.target.value).slice(0, 7) })} /></Field>
        <Field label={PLACES_LABEL[f.kind] ?? "عدد الأماكن"}><input className={inputCls} inputMode="numeric" value={f.total_places} onChange={(e) => set({ total_places: num(e.target.value).slice(0, 3) })} /></Field>
        <Field label="العنوان بالتفصيل (مش بيظهر للزوار)"><input className={inputCls} maxLength={300} value={f.address} onChange={(e) => set({ address: e.target.value })} /></Field>
        <Field label="اسمك (مش بيظهر للزوار)"><input className={inputCls} maxLength={100} value={f.owner_name} onChange={(e) => set({ owner_name: e.target.value })} /></Field>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <Field label="التأمين (ج.م، اكتب 0 لو مفيش)"><input className={inputCls} inputMode="numeric" value={f.deposit} onChange={(e) => set({ deposit: num(e.target.value).slice(0, 7) })} /></Field>
      </div>
      <div>
        <p className="mb-1.5 text-xs font-bold text-muted-foreground">داخل في الإيجار</p>
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(SHARED_INCLUDES).map(([k, v]) => { const on = f.includes.includes(k); return <button key={k} type="button" aria-pressed={on} onClick={() => set({ includes: on ? f.includes.filter((x) => x !== k) : [...f.includes, k] })} className={`h-9 rounded-full border px-3 text-xs font-bold ${on ? "border-teal bg-teal/15 text-primary" : "bg-card text-muted-foreground"}`}>{v}</button>; })}
        </div>
      </div>
      <Field label="الوصف (الفرش، القواعد، المواصلات…)"><textarea className={`${inputCls} h-24 py-2`} maxLength={2000} value={f.description} onChange={(e) => set({ description: e.target.value })} /></Field>
      <div className="flex flex-wrap items-center gap-2">
        {f.photos.map((u) => <button key={u} type="button" title="شيل الصورة" onClick={() => set({ photos: f.photos.filter((x) => x !== u) })}><img src={thumb(u)} alt="" className="size-16 rounded-lg object-cover" /></button>)}
        {f.photos.length < 12 && <label className={`${btnOutline} cursor-pointer`}><ImagePlus className="size-4" />{busy ? "..." : "صور"}<input type="file" accept="image/*" multiple className="sr-only" onChange={addPhotos} disabled={busy} /></label>}
      </div>
      <p className="text-xs text-muted-foreground">رقمك وعنوانك مش بيظهروا للزوار. الطلبات بتوصل من خلال فاليو عقار.</p>
      <div className="flex gap-2">
        <button className={btnPrimary} disabled={busy} onClick={save}>{busy ? "..." : f.id ? "حفظ" : "ابعت للمراجعة"}</button>
        <button className={btnOutline} onClick={() => setF(null)}>إلغاء</button>
      </div>
    </div>
  );
}

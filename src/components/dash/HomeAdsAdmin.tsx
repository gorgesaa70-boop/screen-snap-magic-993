import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, ImagePlus, Pencil, Plus, Trash2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Field, inputCls, btnPrimary, btnOutline } from "@/components/site/ui";
import { uploadImage } from "@/components/site/data";
import { thumb } from "@/lib/images";
import { HomeAdView, replayMs } from "@/components/site/HomeAds";
import { EMPTY_AD, HOME_ADS_KEY, MAIN_SLOT, SIDE_SLOTS, STRIP_SLOTS, isLiveAd, slotBox, type HomeAd, type HomeAdDraft, type Quad } from "@/lib/home-ads";

const ADMIN_KEY = ["home-ads-admin"] as const;

/** datetime-local works in local time without a zone; the database keeps UTC. */
const toLocalInput = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : null);

function status(a: HomeAd) {
  if (isLiveAd(a)) return { label: "ظاهر على الموقع", cls: "bg-teal/15 text-primary" };
  if (!a.is_active) return { label: "متوقف", cls: "bg-muted text-muted-foreground" };
  if (a.starts_at && Date.parse(a.starts_at) > Date.now()) return { label: "متجدول", cls: "bg-amber-100 text-amber-800" };
  return { label: "خلصت مدته", cls: "bg-muted text-muted-foreground" };
}

/** «إعلانات الرئيسية»: the animated ads under the home search box. No live ad → the block disappears from the site. */
export function HomeAdsAdmin({ viewOnly = false }: { viewOnly?: boolean }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ADMIN_KEY,
    queryFn: async () => {
      const { data, error } = await supabase.from("home_ads").select("*").order("sort_order").order("created_at");
      if (error) throw error;
      return data;
    },
  });
  const [editing, setEditing] = useState<{ id: string | null; draft: HomeAdDraft } | null>(null);
  const refresh = () => { qc.invalidateQueries({ queryKey: ADMIN_KEY }); qc.invalidateQueries({ queryKey: HOME_ADS_KEY }); };

  if (q.isError) return <p className="max-w-2xl rounded-2xl border bg-card p-6 text-sm">إعلانات الرئيسية محتاجة تحديث قاعدة البيانات (إصدار 75) الأول.</p>;
  const ads = q.data ?? [];

  async function update(id: string, patch: Partial<HomeAdDraft>) {
    const { error } = await supabase.from("home_ads").update(patch).eq("id", id);
    if (error) { toast.error(error.message); return false; }
    refresh(); return true;
  }
  async function move(i: number, dir: -1 | 1) {
    const list = [...ads]; const j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j]!, list[i]!];
    const results = await Promise.all(list.map((a, k) => a.sort_order === k ? null : supabase.from("home_ads").update({ sort_order: k }).eq("id", a.id)));
    const err = results.find((r) => r?.error)?.error;
    if (err) toast.error(err.message);
    refresh();
  }
  async function remove(a: HomeAd) {
    if (!confirm(`تمسح إعلان «${a.title_ar}»؟ المسح نهائي.`)) return;
    const { error } = await supabase.from("home_ads").delete().eq("id", a.id);
    if (error) { toast.error(error.message); return; }
    toast.success("الإعلان اتمسح"); refresh();
  }

  if (editing) {
    return <AdForm initial={editing.draft} id={editing.id} viewOnly={viewOnly}
      onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refresh(); }} nextOrder={ads.length} />;
  }

  return (
    <div className="max-w-4xl space-y-4">
      <div className="space-y-2 rounded-2xl border bg-card p-4 text-sm text-muted-foreground md:p-6">
        <p>الإعلانات دي بتظهر في الصفحة الرئيسية تحت مربع البحث، فوق عدد الوحدات، بالحركة: الدايرة تنوّر، والشعاع يطلع ويكشف الكروت، والماوس يدوس على الزرار، والصور تظهر.</p>
        <p>لو فيه أكتر من إعلان شغال، بيتعرضوا ورا بعض بالترتيب. ولو مفيش ولا إعلان شغال، القسم بيختفي من الموقع خالص.</p>
      </div>
      {!viewOnly && (
        <button className={btnPrimary} onClick={() => setEditing({ id: null, draft: { ...EMPTY_AD, sort_order: ads.length } })}>
          <Plus className="size-4" /> إعلان جديد
        </button>
      )}
      {q.isLoading && <p className="text-sm text-muted-foreground">بيحمّل...</p>}
      {q.isSuccess && !ads.length && <p className="rounded-2xl border bg-card p-6 text-sm">لسه مفيش إعلانات. القسم مش ظاهر على الموقع.</p>}
      <div className="space-y-3">
        {ads.map((a, i) => {
          const s = status(a);
          return (
            <div key={a.id} className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card p-3">
              <div className="size-16 shrink-0 overflow-hidden rounded-xl bg-[#050608]">
                {a.main_image && <img src={thumb(a.main_image)} alt="" className="size-full object-cover" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold text-primary">{a.title_ar} {a.highlight_ar && <span className="text-teal">{a.highlight_ar}</span>}</p>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className={`rounded-full px-2 py-0.5 font-bold ${s.cls}`}>{s.label}</span>
                  {a.starts_at && <span>من {new Date(a.starts_at).toLocaleString("ar-EG")}</span>}
                  {a.ends_at && <span>لحد {new Date(a.ends_at).toLocaleString("ar-EG")}</span>}
                  <span>{[a.main_image ? 1 : 0, a.side_images.length, a.strip_images.length].reduce((x, y) => x + y, 0)} صورة</span>
                </p>
              </div>
              {!viewOnly && (
                <div className="flex items-center gap-1">
                  <label className="flex items-center gap-1.5 text-xs font-bold">
                    <input type="checkbox" className="size-4" checked={a.is_active} onChange={(e) => update(a.id, { is_active: e.target.checked }).then((ok) => ok && toast.success(e.target.checked ? "الإعلان اتشغّل" : "الإعلان اتوقف"))} />
                    شغال
                  </label>
                  <button aria-label="لفوق" disabled={i === 0} onClick={() => move(i, -1)} className="grid size-9 place-items-center rounded-lg border disabled:opacity-30"><ArrowUp className="size-4" /></button>
                  <button aria-label="لتحت" disabled={i === ads.length - 1} onClick={() => move(i, 1)} className="grid size-9 place-items-center rounded-lg border disabled:opacity-30"><ArrowDown className="size-4" /></button>
                  <button aria-label="تعديل" onClick={() => setEditing({ id: a.id, draft: a })} className="grid size-9 place-items-center rounded-lg border"><Pencil className="size-4" /></button>
                  <button aria-label="مسح" onClick={() => remove(a)} className="grid size-9 place-items-center rounded-lg border border-destructive/40 text-destructive"><Trash2 className="size-4" /></button>
                </div>
              )}
              {viewOnly && <button onClick={() => setEditing({ id: a.id, draft: a })} className={btnOutline}>عرض</button>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** The best upload size for a pane: twice its size on the design canvas (sharp on phones and big screens). */
function paneSize(q: Quad) {
  const { w, h } = slotBox(q);
  const r = (n: number) => Math.round((n * 2) / 10) * 10;
  return `${r(w)}×${r(h)}`;
}
/** Photos are stored at the best size (never bigger), so the ad stays light on phones. */
function paneMax(q: Quad) {
  const { w, h } = slotBox(q);
  return Math.round(Math.max(w, h) * 2);
}
const Size = ({ children }: { children: React.ReactNode }) => <p dir="rtl" className="text-[11px] text-muted-foreground">المقاس المناسب: <span dir="ltr" className="font-bold">{children}</span> بكسل</p>;

/** One photo box: upload, replace, remove. */
function OnePhoto({ url, onChange, label, disabled, dark, maxSide }: { url: string | null; onChange: (u: string | null) => void; label: string; disabled?: boolean; dark?: boolean; maxSide?: number }) {
  const [busy, setBusy] = useState(false);
  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; e.target.value = "";
    if (!file) return;
    setBusy(true);
    try { onChange(await uploadImage(file, maxSide)); } catch (err) { toast.error(err instanceof Error ? err.message : "الصورة ماترفعتش"); }
    setBusy(false);
  }
  return (
    <div className="space-y-1">
      <div className={`relative grid aspect-[4/3] w-full place-items-center overflow-hidden rounded-xl border ${dark ? "bg-[#050608]" : "bg-muted"}`}>
        {url ? <img src={thumb(url)} alt="" className={`size-full ${dark ? "object-contain p-2" : "object-cover"}`} /> : <ImagePlus className="size-6 text-muted-foreground" />}
        {url && !disabled && (
          <button type="button" aria-label="شيل الصورة" onClick={() => onChange(null)} className="absolute end-1 top-1 grid size-6 place-items-center rounded-full bg-black/60 text-white"><X className="size-3.5" /></button>
        )}
      </div>
      <label className={`flex h-8 cursor-pointer items-center justify-center rounded-lg border text-xs font-bold text-primary ${disabled || busy ? "pointer-events-none opacity-50" : "hover:border-teal"}`}>
        {busy ? "بيترفع..." : url ? `غيّر ${label}` : `ارفع ${label}`}
        <input type="file" accept="image/*" className="sr-only" disabled={disabled || busy} onChange={pick} />
      </label>
    </div>
  );
}

function AdForm({ initial, id, viewOnly, onClose, onSaved, nextOrder }: {
  initial: HomeAdDraft; id: string | null; viewOnly: boolean; onClose: () => void; onSaved: () => void; nextOrder: number;
}) {
  const [f, setF] = useState<HomeAdDraft>(initial);
  const [busy, setBusy] = useState(false);
  const [previewLang, setPreviewLang] = useState<"ar" | "en">("ar");
  const [previewKey, setPreviewKey] = useState(0);
  const replayTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(replayTimer.current), []);
  const set = <K extends keyof HomeAdDraft>(k: K, v: HomeAdDraft[K]) => setF((x) => ({ ...x, [k]: v }));
  const setAt = (k: "side_images" | "strip_images" | "card_lines_ar" | "card_lines_en", i: number, v: string | null) =>
    setF((x) => { const arr = [...x[k]]; while (arr.length <= i) arr.push(""); arr[i] = v ?? ""; return { ...x, [k]: arr }; });
  const clean = (arr: string[]) => arr.map((s) => s.trim()).filter(Boolean);
  const nn = (s: string | null) => (s?.trim() ? s.trim() : null);

  async function save() {
    const title = f.title_ar.trim();
    if (title.length < 2) { toast.error("اكتب العنوان بالعربي الأول"); return; }
    const link = f.link_url?.trim() ?? "";
    if (link && !/^(https:\/\/|\/)\S*$/.test(link)) { toast.error("الرابط لازم يبدأ بـ https:// أو / (صفحة جوه الموقع)"); return; }
    if (!(f.replay_seconds >= 3 && f.replay_seconds <= 120)) { toast.error("مدة الإعادة لازم تكون من 3 لـ 120 ثانية"); return; }
    if (f.bg_color && !/^#[0-9a-f]{6}$/i.test(f.bg_color)) { toast.error("لون الخلفية لازم يكون زي #0b1f3a"); return; }
    if (f.starts_at && f.ends_at && Date.parse(f.ends_at) <= Date.parse(f.starts_at)) { toast.error("ميعاد النهاية لازم يكون بعد ميعاد البداية"); return; }
    // Only the editable columns (an existing row also carries id / created_at / …).
    const base = Object.fromEntries(Object.keys(EMPTY_AD).map((k) => [k, f[k as keyof HomeAdDraft]])) as HomeAdDraft;
    const row = {
      ...base, title_ar: title, title_en: nn(f.title_en), highlight_ar: nn(f.highlight_ar), highlight_en: nn(f.highlight_en),
      body_ar: nn(f.body_ar), body_en: nn(f.body_en), link_url: link || null,
      card_lines_ar: clean(f.card_lines_ar).slice(0, 3), card_lines_en: clean(f.card_lines_en).slice(0, 3),
      side_images: clean(f.side_images).slice(0, 4), strip_images: clean(f.strip_images).slice(0, 5),
    };
    setBusy(true);
    const { error } = id
      ? await supabase.from("home_ads").update(row).eq("id", id)
      : await supabase.from("home_ads").insert({ ...row, sort_order: nextOrder });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(id ? "الإعلان اتحفظ" : row.is_active ? "الإعلان اتضاف وظاهر على الموقع" : "الإعلان اتضاف (متوقف)");
    onSaved();
  }

  const preview: HomeAdDraft = { ...f, title_ar: f.title_ar.trim() || "اكتب العنوان عشان تشوف شكله هنا" };
  const dis = viewOnly || busy;
  const [bgMode, setBgModeRaw] = useState<"default" | "color" | "image">(initial.bg_image ? "image" : initial.bg_color ? "color" : "default");
  // One background at a time: picking a kind clears the other one.
  const setBgMode = (m: "default" | "color" | "image") => {
    setBgModeRaw(m);
    setF((x) => ({ ...x, bg_color: m === "color" ? (x.bg_color ?? "#0b1f3a") : null, bg_image: m === "image" ? x.bg_image : null }));
  };
  return (
    <div className="max-w-4xl space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-extrabold text-primary">{viewOnly ? "عرض الإعلان" : id ? "تعديل الإعلان" : "إعلان جديد"}</h2>
        <button onClick={onClose} className={btnOutline}>رجوع للقائمة</button>
      </div>

      <div className="space-y-2 rounded-2xl border bg-card p-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-bold text-primary">شكله على الموقع</p>
          <div className="flex gap-1 text-xs font-bold">
            {(["ar", "en"] as const).map((l) => (
              <button key={l} type="button" onClick={() => { setPreviewLang(l); setPreviewKey((k) => k + 1); }}
                className={`rounded-full px-3 py-1 ${previewLang === l ? "bg-primary text-primary-foreground" : "border"}`}>{l === "ar" ? "عربي" : "English"}</button>
            ))}
          </div>
        </div>
        <HomeAdView key={previewLang} round={previewKey} ad={preview} lang={previewLang}
          onDone={() => { clearTimeout(replayTimer.current); replayTimer.current = setTimeout(() => setPreviewKey((k) => k + 1), replayMs(f)); }} />
        <p className="text-xs text-muted-foreground">المعاينة بتعيد نفسها كل {replayMs(f) / 1000} ثانية بعد ما الحركة تخلص، زي الموقع.</p>
      </div>

      <fieldset disabled={dis} className="space-y-4 rounded-2xl border bg-card p-4 md:p-6">
        <div className="grid gap-4 sm:grid-cols-[160px_1fr]">
          <div>
            <p className="mb-1 text-xs font-bold text-muted-foreground">اللوجو</p>
            <OnePhoto url={f.logo_url} onChange={(u) => set("logo_url", u)} label="اللوجو" disabled={dis} dark maxSide={600} />
            <Size>600×300</Size>
            <p className="mt-1 text-[11px] text-muted-foreground">بيظهر فوق على اليمين. PNG بخلفية شفافة، وأبيض أو فاتح لو الخلفية غامقة.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="العنوان بالعربي"><input className={inputCls} maxLength={120} value={f.title_ar} onChange={(e) => set("title_ar", e.target.value)} placeholder="ملاذ أكثر من مجرد سكن، إنه" /></Field>
            <Field label="الكلمة الملونة (أخضر)"><input className={inputCls} maxLength={40} value={f.highlight_ar ?? ""} onChange={(e) => set("highlight_ar", e.target.value)} placeholder="ملاذ." /></Field>
            <Field label="العنوان بالإنجليزي (اختياري)"><input dir="ltr" className={inputCls} maxLength={120} value={f.title_en ?? ""} onChange={(e) => set("title_en", e.target.value)} /></Field>
            <Field label="الكلمة الملونة بالإنجليزي"><input dir="ltr" className={inputCls} maxLength={40} value={f.highlight_en ?? ""} onChange={(e) => set("highlight_en", e.target.value)} /></Field>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">الكلمة الملونة لو موجودة جوه العنوان بتتلوّن مكانها، ولو مش موجودة بتتكتب في آخره.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="الوصف بالعربي">
            <textarea className={`${inputCls} min-h-20 py-2`} maxLength={400} value={f.body_ar ?? ""} onChange={(e) => set("body_ar", e.target.value)} />
          </Field>
          <Field label="الوصف بالإنجليزي (اختياري)">
            <textarea dir="ltr" className={`${inputCls} min-h-20 py-2`} maxLength={400} value={f.body_en ?? ""} onChange={(e) => set("body_en", e.target.value)} />
          </Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <p className="text-xs font-bold text-muted-foreground">الكلام على الكارت اللي فيه الزرار (3 سطور قصيرة)</p>
            {[0, 1, 2].map((i) => <input key={i} className={inputCls} maxLength={40} value={f.card_lines_ar[i] ?? ""} onChange={(e) => setAt("card_lines_ar", i, e.target.value)} placeholder={["شقق وفيلات", "في برج العرب الجديدة", "تقسيط حتى 8 سنين"][i]} />)}
          </div>
          <div className="space-y-2">
            <p className="text-xs font-bold text-muted-foreground">نفس السطور بالإنجليزي (اختياري)</p>
            {[0, 1, 2].map((i) => <input key={i} dir="ltr" className={inputCls} maxLength={40} value={f.card_lines_en[i] ?? ""} onChange={(e) => setAt("card_lines_en", i, e.target.value)} />)}
          </div>
        </div>
        <Field label="الرابط لما حد يدوس على الإعلان (اختياري)">
          <input dir="ltr" className={inputCls} maxLength={300} value={f.link_url ?? ""} onChange={(e) => set("link_url", e.target.value)} placeholder="/compounds/... أو https://..." />
        </Field>

        <div className="space-y-2 border-t pt-4">
          <p className="text-sm font-bold text-primary">الخلفية</p>
          <div className="flex flex-wrap gap-1 text-xs font-bold">
            {([["default", "الافتراضية (سودا)"], ["color", "لون"], ["image", "صورة"]] as const).map(([k, l]) => (
              <button key={k} type="button" onClick={() => setBgMode(k)}
                className={`rounded-full px-3 py-1.5 ${bgMode === k ? "bg-primary text-primary-foreground" : "border"}`}>{l}</button>
            ))}
          </div>
          {bgMode === "color" && (
            <div className="flex flex-wrap items-center gap-2">
              <input type="color" aria-label="لون الخلفية" className="h-10 w-14 cursor-pointer rounded-lg border bg-transparent p-1" value={/^#[0-9a-f]{6}$/i.test(f.bg_color ?? "") ? f.bg_color! : "#0b1f3a"} onChange={(e) => set("bg_color", e.target.value)} />
              <input dir="ltr" className={`${inputCls} w-32`} maxLength={7} value={f.bg_color ?? ""} onChange={(e) => set("bg_color", e.target.value.trim() || null)} placeholder="#0b1f3a" />
              <div className="flex gap-1">
                {["#050608", "#0b1f3a", "#0f3d33", "#f5f7fa"].map((c) => (
                  <button key={c} type="button" aria-label={c} onClick={() => set("bg_color", c)} className="size-8 rounded-full border-2 border-white shadow ring-1 ring-border" style={{ background: c }} />
                ))}
              </div>
              <p className="w-full text-[11px] text-muted-foreground">لو اللون فاتح الكلام بيتقلب كحلي لوحده. الأحسن ألوان غامقة، عشان الشعاع والكروت معمولين على خلفية غامقة.</p>
            </div>
          )}
          {bgMode === "image" && (
            <div className="grid gap-2 sm:grid-cols-[220px_1fr] sm:items-end">
              <OnePhoto url={f.bg_image} onChange={(u) => set("bg_image", u)} label="صورة الخلفية" disabled={dis} />
              <p className="text-[11px] text-muted-foreground">بتغطي الإعلان كله، وعليها ضل غامق ناحية الكلام عشان يفضل باين. </p>
              <Size>2000×1125</Size>
            </div>
          )}
        </div>

        <div className="space-y-2 border-t pt-4">
          <p className="text-sm font-bold text-primary">الصور</p>
          <div className="grid gap-3 sm:grid-cols-[200px_1fr]">
            <div><p className="mb-1 text-xs font-bold text-muted-foreground">الصورة الكبيرة</p><OnePhoto url={f.main_image} onChange={(u) => set("main_image", u)} label="الصورة" disabled={dis} maxSide={paneMax(MAIN_SLOT)} /><Size>{paneSize(MAIN_SLOT)}</Size></div>
            <div>
              <p className="mb-1 text-xs font-bold text-muted-foreground">الـ4 صور اللي جنبها</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[0, 1, 2, 3].map((i) => <div key={i}><OnePhoto url={f.side_images[i] || null} onChange={(u) => setAt("side_images", i, u)} label={`${i + 1}`} disabled={dis} maxSide={paneMax(SIDE_SLOTS[i]!)} /><Size>{paneSize(SIDE_SLOTS[i]!)}</Size></div>)}
              </div>
            </div>
          </div>
          <p className="mb-1 text-xs font-bold text-muted-foreground">الـ5 صور اللي تحت</p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {[0, 1, 2, 3, 4].map((i) => <div key={i}><OnePhoto url={f.strip_images[i] || null} onChange={(u) => setAt("strip_images", i, u)} label={`${i + 1}`} disabled={dis} maxSide={paneMax(STRIP_SLOTS[i]!)} /><Size>{paneSize(STRIP_SLOTS[i]!)}</Size></div>)}
          </div>
        </div>

        <div className="grid gap-3 border-t pt-4 sm:grid-cols-2">
          <Field label="يبدأ من (اختياري)">
            <input type="datetime-local" className={inputCls} value={toLocalInput(f.starts_at)} onChange={(e) => set("starts_at", fromLocalInput(e.target.value))} />
          </Field>
          <Field label="يخلص في (اختياري)">
            <input type="datetime-local" className={inputCls} value={toLocalInput(f.ends_at)} onChange={(e) => set("ends_at", fromLocalInput(e.target.value))} />
          </Field>
        </div>
        <Field label="يعيد الحركة كل كام ثانية (بعد ما تخلص)">
          <input type="number" min={3} max={120} className={`${inputCls} w-32`} value={f.replay_seconds}
            onChange={(e) => set("replay_seconds", Math.round(Number(e.target.value) || 0))} />
        </Field>
        <p className="-mt-2 text-[11px] text-muted-foreground">من 3 لـ 120 ثانية. لو فيه أكتر من إعلان شغال، بعد المدة دي بيظهر الإعلان اللي بعده.</p>
        <label className="flex items-center gap-2 text-sm font-bold">
          <input type="checkbox" className="size-4" checked={f.is_active} onChange={(e) => set("is_active", e.target.checked)} />
          شغال (يظهر على الموقع في مواعيده)
        </label>
      </fieldset>

      {!viewOnly && (
        <div className="flex flex-wrap gap-2">
          <button disabled={busy} onClick={save} className={btnPrimary}>{busy ? "بيحفظ..." : id ? "حفظ التعديل" : "إضافة الإعلان"}</button>
          <button disabled={busy} onClick={onClose} className={btnOutline}>إلغاء</button>
        </div>
      )}
    </div>
  );
}

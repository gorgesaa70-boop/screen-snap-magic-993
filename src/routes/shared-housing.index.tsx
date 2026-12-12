import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BedDouble, Building, Factory, HousePlus, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { t, useLang } from "@/lib/i18n";
import { ARABIC_DIGITS, latinDigit } from "@/lib/digits";
import { pageHead, breadcrumbs } from "@/lib/seo";
import { PageShell, inputCls, btnPrimary, btnOutline } from "@/components/site/ui";
import { SHARED_GENDER, SHARED_KIND, formatPrice } from "@/components/site/data";
import { SharedRequestForm, type SharedUnitPick } from "@/components/site/SharedRequestForm";

export const Route = createFileRoute("/shared-housing/")({
  head: () => pageHead({
    path: "/shared-housing",
    title: "سكن مشترك للعمال والطلبة في برج العرب | فاليو عقار",
    description: "شقة أو أوضة أو سرير للعمال والطلبة قريب من المناطق الصناعية والجامعات في برج العرب، معروضة من أصحابها على فاليو عقار. وعندك سكن؟ اعرضه مجانًا.",
    jsonLd: [breadcrumbs([{ name: "الرئيسية", path: "/" }, { name: "سكن مشترك", path: "/shared-housing" }])],
  }),
  component: SharedHousing,
});

/** Owners list from their account: signed in → «إعلاناتي» with the form open, otherwise sign in first. */
async function listMyPlace() {
  const { data } = await supabase.auth.getSession();
  const to = "/my-listings?shared=1";
  window.location.assign(data.session ? to : `/auth?next=${encodeURIComponent(to)}`);
}

function OwnerCta() {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-teal bg-teal/10 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="font-extrabold text-primary">{t("عندك سكن للعمال أو الطلبة؟")}</p>
        <p className="mt-1 text-sm text-muted-foreground">{t("اعرض شقة أو أوضة أو سرير مجانًا، وفاليو عقار تراجعه وتنشره.")}</p>
      </div>
      <button type="button" className={`${btnPrimary} shrink-0`} onClick={() => void listMyPlace()}><HousePlus className="size-4" />{t("اعرض سكنك مجانًا")}</button>
    </div>
  );
}

/** Shared housing for factory workers and students: listings from their owners (Value Aqar only advertises).
 * The service is open: with no listing yet, the request form still works and matching listings alert the tenant. */
function SharedHousing() {
  useLang();
  const q = useQuery({
    queryKey: ["shared-units-public"],
    staleTime: 5 * 60_000,
    queryFn: async () => { const { data, error } = await supabase.rpc("shared_units_public"); return error ? [] : (data ?? []); },
  });
  const units = q.data ?? [];
  const open = units.length > 0;
  const [filter, setFilter] = useState({ gender: "", kind: "", text: "", max: "", free: false });
  const [unit, setUnit] = useState<SharedUnitPick | null>(null);
  const shown = useMemo(() => units.filter((u) => {
    const text = filter.text.trim().toLowerCase();
    return (!filter.gender || u.gender === filter.gender) && (!filter.kind || u.kind === filter.kind)
      && (!filter.max || Number(u.monthly_price) <= Number(filter.max)) && (!filter.free || u.free_places > 0)
      && (!text || [u.title, u.area, u.near].some((x) => (x ?? "").toLowerCase().includes(text)));
  }), [units, filter]);
  const book = (u: { id: string; title: string; gender: string }) => {
    setUnit({ id: u.id, title: u.title, gender: u.gender });
    document.getElementById("shared-request")?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  const digits = (v: string) => v.replace(ARABIC_DIGITS, latinDigit).replace(/D/g, "");

  return (
    <PageShell>
      <section className="bg-primary">
        <div className="mx-auto max-w-5xl px-4 py-10 md:px-6 md:py-14">
          {open && <span className="inline-block rounded-full bg-teal px-3 py-1 text-xs font-extrabold text-accent-foreground">{t("متاح دلوقتي")}</span>}
          <h1 className="mt-3 text-2xl font-extrabold text-primary-foreground md:text-4xl">{t("سكن مشترك للعمال والطلبة")}</h1>
          <p className="mt-3 max-w-2xl text-sm text-primary-foreground/80 md:text-base">{t(open ? "شقة أو أوضة أو سرير قريب من شغلك أو جامعتك في برج العرب، معروض من صاحبه. اختار اللي يناسبك وابعت طلبك من خلال فاليو عقار." : "شقة أو أوضة أو سرير قريب من شغلك أو جامعتك في برج العرب، معروض من صاحبه. ابعت طلبك، وأول ما ينزل سكن مناسب ليك هنبعتلك.")}</p>
          <p className="mt-2 max-w-2xl text-xs text-primary-foreground/70">{t("فاليو عقار منصة إعلانية: السكن معروض من أصحابه، والاتفاق بيكون مع صاحب السكن.")}</p>
        </div>
      </section>
      {open && (
        <div className="mx-auto max-w-5xl space-y-3 px-4 pt-8 md:px-6">
          <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
            <input aria-label={t("بحث")} className={`${inputCls} col-span-2`} placeholder={t("المنطقة أو قريب من...")} value={filter.text} onChange={(e) => setFilter({ ...filter, text: e.target.value })} />
            <select aria-label={t("السكن لـ")} className={inputCls} value={filter.gender} onChange={(e) => setFilter({ ...filter, gender: e.target.value })}><option value="">{t("رجال وسيدات")}</option>{Object.entries(SHARED_GENDER).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}</select>
            <select aria-label={t("النوع")} className={inputCls} value={filter.kind} onChange={(e) => setFilter({ ...filter, kind: e.target.value })}><option value="">{t("كل الأنواع")}</option>{Object.entries(SHARED_KIND).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}</select>
            <input aria-label={t("أقصى سعر")} className={inputCls} inputMode="numeric" placeholder={t("أقصى سعر")} value={filter.max} onChange={(e) => setFilter({ ...filter, max: digits(e.target.value).slice(0, 7) })} />
          </div>
          <label className="flex items-center gap-2 text-sm font-bold text-primary"><input type="checkbox" checked={filter.free} onChange={(e) => setFilter({ ...filter, free: e.target.checked })} />{t("الأماكن الفاضية بس")}</label>
          {shown.length === 0 ? <p className="rounded-2xl border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">{t("مفيش سكن مطابق، ابعت طلبك وهندوّرلك.")}</p> : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {shown.map((u) => (
                <article key={u.id} className={`flex flex-col overflow-hidden rounded-2xl border bg-card ${u.featured ? "border-[#f2b84b] ring-1 ring-[#f2b84b]" : ""}`}>
                  <Link to="/shared-housing/$id" params={{ id: u.id }} aria-label={u.title}>{u.photos[0] ? <img src={u.photos[0]} alt={u.title} loading="lazy" className="h-40 w-full object-cover" /> : <div className="grid h-40 place-items-center bg-secondary text-primary"><BedDouble className="size-10" /></div>}</Link>
                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">{u.featured && <span className="rounded-full bg-[#f2b84b] px-2.5 py-0.5 text-primary">⭐ {t("مميز")}</span>}<span className="rounded-full bg-primary px-2.5 py-0.5 text-primary-foreground">{t(SHARED_GENDER[u.gender] ?? "")}</span><span className="rounded-full bg-secondary px-2.5 py-0.5 text-primary">{t(SHARED_KIND[u.kind] ?? "")}</span></div>
                    <h2 className="mt-2 font-extrabold text-primary"><Link to="/shared-housing/$id" params={{ id: u.id }} className="hover:underline">{u.title}</Link></h2>
                    <p className="mt-1 text-xs text-muted-foreground">{[u.area, u.near].filter(Boolean).join(" · ")}</p>
                    {u.description && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{u.description}</p>}
                    <p className="mt-2 font-extrabold text-teal">{formatPrice(Number(u.monthly_price))} {t("ج.م / شهر")}</p>
                    <p className="text-xs font-bold text-muted-foreground">{u.free_places > 0 ? t("فاضي {n} مكان", { n: formatPrice(u.free_places) }) : t("كامل العدد")}</p>
                    <div className="mt-3 grid grid-cols-2 gap-2"><Link to="/shared-housing/$id" params={{ id: u.id }} className={btnOutline}>{t("التفاصيل")}</Link><button type="button" className={u.free_places > 0 ? btnPrimary : btnOutline} onClick={() => book(u)}>{t(u.free_places > 0 ? "احجز مكان" : "سجّلني لو فضي")}</button></div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
      <div className="mx-auto max-w-5xl px-4 pt-8 md:px-6"><OwnerCta /></div>
      <div className="mx-auto grid max-w-5xl gap-6 px-4 py-8 md:grid-cols-2 md:px-6">
        <ul className="space-y-3 text-sm">
          {[
            [BedDouble, "شقة كاملة، أو أوضة، أو سرير في أوضة"],
            [Factory, "قريب من المناطق الصناعية والجامعات"],
            [Users, "شركاء سكن من نفس الشغل أو الوردية أو الجامعة"],
            [Building, "سكن جماعي للشركات والمصانع لعمالها"],
          ].map(([Icon, text]) => {
            const I = Icon as typeof BedDouble;
            return <li key={text as string} className="flex items-start gap-3 rounded-2xl border bg-card p-4"><I className="mt-0.5 size-5 shrink-0 text-teal" /><span className="font-semibold text-primary">{t(text as string)}</span></li>;
          })}
        </ul>
        <SharedRequestForm open={open} unit={unit} onClearUnit={() => setUnit(null)} />
      </div>
    </PageShell>
  );
}

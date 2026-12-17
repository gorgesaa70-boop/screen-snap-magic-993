import { cleanPhone } from "@/lib/phone";
import { isUuid } from "@/lib/utils";
import { AvailabilityBadge } from "@/components/site/availability";
import { t, useLang } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState, useEffect, useMemo } from "react";
import { toast } from "sonner";
import { BedDouble, Bath, Maximize, MapPin, MessageCircle, ExternalLink, Wallet } from "lucide-react";
import { PAYMENT_LABEL, monthlyFor } from "@/lib/installments";
import { AssignmentPlan } from "@/components/site/AssignmentPlan";
import { UnitInsight, unitInsight, unitPlace, type UnitContext } from "@/components/site/UnitInsight";
import { ARABIC_DIGITS, latinDigit } from "@/lib/digits";
import { Gallery, PlaceMap } from "@/components/site/Gallery";
import { getAttribution } from "@/lib/attribution";
import { supabase } from "@/integrations/supabase/client";
import { PageShell, Avatar, inputCls, btnPrimary, btnOutline } from "@/components/site/ui";
import { PURPOSE_LABEL, PRICE_UNIT_LABEL, FURNISHED_LABEL, FINISHING_LABEL, type Property, ACCOUNT_LABEL, formatPrice, formatDate, toPropertyWith, waLink, listingMessage, WHATSAPP_NUMBER, withContacts, type PublicBroker } from "@/components/site/data";
import { parentPhotosFor } from "@/components/site/parent-photos";
import { AlertButton, FavoriteButton, ShareButton, VerifiedBadge } from "@/components/site/CustomerTools";
import { PropertyCard } from "@/components/site/Sections";
import { VerifiedBadge as AccountVerifiedBadge } from "@/components/site/VerifiedBadge";
import { useVerifiedAccounts } from "@/lib/verification";
import { CompareButton } from "@/components/site/CompareBar";
import { ListingVideo } from "@/components/site/ListingVideo";
import { TYPE_GROUPS, canonicalType } from "@/components/site/search";
import { pageHead, unavailableHead, breadcrumbs, priceText, SITE_NAME, SITE_URL } from "@/lib/seo";
import { ContactActions } from "@/components/site/ContactActions";
import { trackContact, trackView } from "@/lib/track";
import { useItemView, leadsTable, markSource } from "@/lib/vaie";
import { usePersonal } from "@/lib/vaie-personal";
import { similarTo } from "@/lib/vaie-rank";
import { fetchSearchEverything } from "@/components/site/search-everything";
import { fetchAlsoViewed } from "@/lib/vaie-also";
import { ReferButton } from "@/components/site/ReferButton";
import { ReportButton } from "@/components/site/ReportButton";
import { landingOf, landingPath, landingTitle } from "@/lib/landings";
import { trackMeta } from "@/lib/meta-pixel";

async function fetchProperty(id: string) {
  if (!isUuid(id)) return null;
  // The broker comes in the same request (one database trip less before the page starts). Same columns as
  // PUBLIC_BROKER_COLS, written out so the row stays typed; the brokers row rules still apply to the embed.
  const { data: row, error } = await supabase.from("properties")
    .select("*, broker:brokers!properties_broker_id_fkey(id,slug,name,specialty,bio,photo_url,areas,facebook,is_demo,account_type,show_contact)")
    .eq("id", id).maybeSingle();
  if (error) throw error;
  if (!row) return null;
  const { broker: brokerRow, ...data } = row;
  let broker: PublicBroker | null = null;
  if (data.broker_id && brokerRow) {
    broker = (await withContacts([brokerRow]))[0] as PublicBroker;
  }
  // Mall units: the mall's name and the other units, so the page says something of its own (see UnitInsight).
  let unit: UnitContext | null = null;
  // No photo of its own: show the mall / compound photos (started now, read below; no request if it has one).
  const parentPhotos = parentPhotosFor([data]);
  if (data.category === "mall" && data.mall_id) {
    const [mall, sibs] = await Promise.all([
      supabase.from("malls").select("id, name").eq("id", data.mall_id).maybeSingle(),
      supabase.from("properties").select("id, title, price, size, floor").eq("mall_id", data.mall_id).eq("review_status", "approved").limit(300),
    ]);
    if (mall.data) unit = { mall: mall.data, floor: data.floor, siblings: (sibs.data ?? []).map((s) => ({ ...s, price: Number(s.price), size: Number(s.size) })) };
  }
  return { p: toPropertyWith(data, (await parentPhotos).get(data.id)), broker, unit, sourceUrl: data.source_url, approved: data.review_status === "approved", createdAt: data.created_at,
    coBroke: { share: data.co_broke_share, ownerListing: !data.broker_id && !!data.owner_lead_id } };
}

export const Route = createFileRoute("/properties/$id")({
  loader: ({ params, context }) =>
    context.queryClient.ensureQueryData({ queryKey: ["property", params.id], queryFn: () => fetchProperty(params.id) }),
  head: ({ params, loaderData }) => {
    const path = `/properties/${params.id}`;
    if (!loaderData || !loaderData.approved) return unavailableHead(path, "العقار غير متاح");
    const { p, broker, unit } = loaderData;
    const insight = unit ? unitInsight(p, unit) : null;
    const price = priceText(p.price, p.status);
    const purpose = p.status === "مصيف" ? "للإيجار المصيفي" : `لل${p.status}`;
    const title = unit
      ? `${p.type} ${p.size} م² ${purpose}${unit.floor ? ` بالدور ${unit.floor}` : ""} – ${unit.mall.name}، ${unitPlace(p, unit)}${price ? ` – ${price}` : ""} | ${SITE_NAME}`
      : `${p.title}${p.title.includes(purpose) ? "" : ` ${purpose}`} في ${p.area}${price ? ` – ${price}` : ""} | ${SITE_NAME}`;
    const description = insight?.meta || `${p.type} ${purpose} في ${p.area} بمساحة ${p.size} م²${p.rooms ? `، ${p.rooms} غرف` : ""}${price ? ` بسعر ${price}` : ""}. ${p.description ?? ""}`;
    return pageHead({
      path, title, description, image: p.image, type: "article", noindex: p.isDemo,
      jsonLd: [
        {
          "@context": "https://schema.org", "@type": "RealEstateListing", name: p.title, url: `${SITE_URL}${path}`,
          description: insight?.meta || p.description || undefined, datePosted: loaderData.createdAt,
          ...(p.size > 0 ? { floorSize: { "@type": "QuantitativeValue", value: p.size, unitCode: "MTK" } } : {}),
          image: /^https:/.test(p.image) ? p.image : p.image.startsWith("/") ? `${SITE_URL}${p.image}` : undefined,
          offers: p.price ? { "@type": "Offer", price: p.price, priceCurrency: "EGP" } : undefined,
          address: { "@type": "PostalAddress", addressLocality: p.area, addressCountry: "EG", ...(unit ? { streetAddress: unit.mall.name } : {}) },
          ...(broker ? { provider: { "@type": "RealEstateAgent", name: broker.name, url: `${SITE_URL}/brokers/${broker.slug}` } } : {}),
        },
        breadcrumbs(unit ? [{ name: "الرئيسية", path: "/" }, { name: "المولات", path: "/malls" }, { name: unit.mall.name, path: `/malls/${unit.mall.id}` }, { name: p.title, path }] : (() => { const l = landingOf(p); return [{ name: "الرئيسية", path: "/" }, ...(l ? [{ name: landingTitle(l), path: landingPath(l) }] : []), { name: p.title, path }]; })()),
      ],
    });
  },
  component: PropertyPage,
});

function PropertyPage() {
  useLang();
  const { id } = Route.useParams();
  const initial = Route.useLoaderData();
  const q = useQuery({ queryKey: ["property", id], queryFn: () => fetchProperty(id), initialData: initial });
  const counted = q.data && !q.data.p.isDemo ? q.data.p.id : null;
  useEffect(() => { if (counted) trackView(counted); }, [counted]);
  useItemView("property", counted);
  const verifiedAccounts = useVerifiedAccounts();
  if (q.isLoading) return <PageShell><div className="mx-auto max-w-5xl p-6"><div className="aspect-video animate-pulse rounded-2xl bg-muted" /></div></PageShell>;
  if (!q.data) return <PageShell><div className="mx-auto max-w-md p-10 text-center"><h1 className="text-xl font-bold text-primary">{t("العقار غير متاح")}</h1><Link to="/" className={`${btnOutline} mt-6`}>{t("الرئيسية")}</Link></div></PageShell>;
  const { p, broker, sourceUrl, coBroke } = q.data;
  // «موثّق» (release 82), read apart from the listing so an older database just shows no badge.
  const accountVerified = !!broker && verifiedAccounts.has(broker.id);
  return (
    <PageShell>
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-4 pt-6 md:px-6 lg:grid-cols-[1fr_360px]">
        <div>
          <Gallery images={p.images} title={p.title}>
            <span className={`absolute top-3 right-3 rounded-full px-3 py-1 text-xs font-bold ${p.assignment ? "bg-[#e76f51] text-white" : "bg-primary text-primary-foreground"}`}>{t(p.assignment ? "تنازل" : PURPOSE_LABEL[p.status] ?? p.status)}</span>
            {p.isDemo && <span className="absolute top-3 left-3 rounded-full bg-background/90 px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">{t("إعلان تجريبي")}</span>}
            <AvailabilityBadge p={p} className="absolute top-14 right-3" />
          </Gallery>
          <div className="mt-5 flex items-start justify-between gap-3">
            <h1 className="text-2xl font-extrabold text-primary md:text-3xl">{p.title}</h1>
            <div className="flex shrink-0 gap-2"><CompareButton id={p.id} className="border" /><FavoriteButton id={p.id} className="border" /><ShareButton title={p.title} /></div>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-teal">{p.status === "مصيف" && <span className="text-sm text-muted-foreground">{t("من")} </span>}{p.assignment && <span className="text-sm text-muted-foreground">{t("مبلغ التنازل")} </span>}{formatPrice(p.price)} <span className="text-sm text-muted-foreground">{t("ج.م")}{p.priceUnit ? t(PRICE_UNIT_LABEL[p.priceUnit] ?? "") : ""}</span></p>
          {p.status === "بيع" && !p.assignment && p.price > 0 && p.size > 0 && <p className="mt-1 text-sm font-bold text-muted-foreground">{t("سعر المتر:")} {formatPrice(Math.round(p.price / p.size))} {t("ج.م")}</p>}
          {p.verified && <VerifiedBadge at={p.verified.at} note={p.verified.note} />}
          {p.confirmedAt && <p className="mt-2 text-xs font-bold text-muted-foreground">{t("آخر تأكيد إن الإعلان متاح:")} {formatDate(p.confirmedAt)}</p>}
          {p.highlight && (
            <div className="mt-3 rounded-2xl border-2 border-[#f2b84b]/60 bg-[#f2b84b]/10 p-4">
              <p className="text-sm font-extrabold text-primary">★ {t("ليه ده عرض بسعر مميز؟")}</p>
              <p className="mt-1 text-sm text-foreground/80">{p.highlight.reason}{p.highlight.yield ? ` — ${t("عائد تقريبي")} ${formatPrice(p.highlight.yield)}%` : ""}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">{t("* تقديري ومش ضمان.")}</p>
            </div>
          )}
          {p.code && <p className="mt-1 text-xs font-bold text-muted-foreground">{p.unitNo && <>{t("رقم الوحدة:")} <span dir="ltr" className="text-primary">{p.unitNo}</span> · </>}{t("كود العقار:")} <span dir="ltr" className="text-primary">{p.code}</span></p>}
          {/* Below desktop the side card drops under the description, map and similar listings — contact stays up here. */}
          <div className="lg:hidden">
            {broker
              ? <ContactActions who={broker} message={listingMessage(p)} onContact={() => { if (!p.isDemo) trackContact(p.id); }} />
              : <a href={waLink(WHATSAPP_NUMBER, listingMessage(p))} target="_blank" rel="noreferrer" onClick={() => { if (!p.isDemo) trackContact(p.id); }} className="mt-4 flex h-11 items-center justify-center gap-1.5 rounded-xl bg-whatsapp text-sm font-bold text-primary-foreground hover:brightness-95"><MessageCircle className="size-4" />{t("تواصل واتساب")}</a>}
          </div>
          {p.rent && <RentDetails p={p} />}
          {p.installments && <InstallmentPlan p={p} />}
          {p.assignment && <AssignmentPlan p={p} />}
          <div className="mt-4 flex flex-wrap gap-2 text-sm font-semibold text-primary">
            <span className="rounded-lg bg-secondary px-3 py-1.5">{t(p.type)}</span>
            <span className="flex items-center gap-1 rounded-lg bg-secondary px-3 py-1.5"><MapPin className="size-4 text-teal" />{p.area === p.city ? t(p.city) : `${t(p.area)} / ${t(p.city)}`}</span>
            <span className="flex items-center gap-1 rounded-lg bg-secondary px-3 py-1.5"><Maximize className="size-4 text-teal" />{formatPrice(p.size)} {t("م²")}</span>
            {p.rooms && <span className="flex items-center gap-1 rounded-lg bg-secondary px-3 py-1.5"><BedDouble className="size-4 text-teal" />{formatPrice(p.rooms)} {t("غرف")}</span>}
            {p.baths && <span className="flex items-center gap-1 rounded-lg bg-secondary px-3 py-1.5"><Bath className="size-4 text-teal" />{formatPrice(p.baths)} {t("حمام")}</span>}
            {p.finishing && FINISHING_LABEL[p.finishing] && <span className="rounded-lg bg-secondary px-3 py-1.5">{t(FINISHING_LABEL[p.finishing]!)}</span>}
          </div>
          {(() => {
            // Link to the search page this listing is part of (e.g. «شقق للبيع في برج العرب الجديدة»).
            const l = landingOf(p);
            return l ? <a href={landingPath(l)} className="mt-3 inline-flex text-sm font-bold text-teal hover:underline">{t("كل")} {landingTitle(l)} ←</a> : null;
          })()}
          {p.video && <ListingVideo url={p.video} poster={p.image} title={p.title} />}
          {q.data.unit && <UnitInsight p={p} u={q.data.unit} />}
          <p className="mt-5 leading-relaxed whitespace-pre-line text-foreground/80">{p.description || t("مفيش وصف إضافي.")}</p>
          {sourceUrl && <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className={`${btnOutline} mt-4 gap-1.5`}><ExternalLink className="size-4" />{t("عرض التفاصيل من المصدر")}</a>}
          {p.lat != null && p.lng != null && <PlaceMap lat={p.lat} lng={p.lng} />}
          <p className="mt-3 text-xs text-muted-foreground">{t("آخر تحديث:")} {formatDate(p.updated)}</p>
          <Similar p={p} />
          <AlsoViewed p={p} />
        </div>
        <aside className="h-fit space-y-4 lg:sticky lg:top-20">
          {broker && (
            <div className="rounded-2xl border bg-card p-5">
              <div className="flex items-center gap-3">
                <Avatar name={broker.name} url={broker.photo_url} size="size-12" />
                <div className="min-w-0"><p className="flex min-w-0 items-center gap-1.5 font-bold text-primary"><span className="truncate">{broker.name}</span>{accountVerified && <AccountVerifiedBadge />}</p><span className="text-xs font-bold text-muted-foreground">{t(ACCOUNT_LABEL[broker.account_type] ?? "وسيط عقاري")}</span><Link to="/brokers/$slug" params={{ slug: broker.slug }} className="text-xs font-bold text-teal">{t("عرض الملف")}</Link></div>
              </div>
              {accountVerified && <p className="mt-3 rounded-xl bg-teal-soft/50 px-3 py-2 text-xs text-primary">{t("«موثّق» = فاليو عقار راجعت مستندات الهوية أو الشركة.")}</p>}
              <ContactActions who={broker} message={listingMessage(p)} onContact={() => { if (!p.isDemo) trackContact(p.id); }} />
            </div>
          )}
          {!broker && (
            <a href={waLink(WHATSAPP_NUMBER, listingMessage(p))} target="_blank" rel="noreferrer" onClick={() => { if (!p.isDemo) trackContact(p.id); }} className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-whatsapp text-sm font-bold text-primary-foreground hover:brightness-95"><MessageCircle className="size-4" />{t("تواصل واتساب")}</a>
          )}
          <InquiryForm propertyId={p.id} />
          {coBroke && <ReferButton kind="property" targetId={p.id} share={coBroke.share} ownerId={p.brokerId} ownerListing={coBroke.ownerListing} />}
        </aside>
      </div>
      <ReportButton kind="property" id={p.id} title={p.title} />
    </PageShell>
  );
}

/** «نظام التقسيط» on a sale listing, with a small calculator to try another down payment or term. */
function InstallmentPlan({ p }: { p: Property }) {
  useLang();
  const plan = p.installments!;
  const [down, setDown] = useState(String(plan.down ?? ""));
  const [years, setYears] = useState(String(plan.years ?? ""));
  const d = Number(down || 0), y = Number(years || 0);
  const monthly = monthlyFor(p.price, d, y);
  const clean = (v: string, max: number) => v.replace(ARABIC_DIGITS, latinDigit).replace(/\D/g, "").slice(0, max);
  return (
    <div className="mt-4 rounded-2xl border bg-card p-4">
      <h2 className="flex items-center gap-1.5 text-lg font-extrabold text-primary"><Wallet className="size-5 text-teal" />{t("نظام التقسيط")}</h2>
      <p className="mt-1 text-sm font-semibold text-foreground/80">{t(PAYMENT_LABEL[plan.method])}</p>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-secondary p-2"><p className="text-[11px] font-semibold text-muted-foreground">{t("المقدم")}</p><p className="font-extrabold text-primary">{plan.down != null ? `${formatPrice(plan.down)}` : "—"}</p></div>
        <div className="rounded-xl bg-secondary p-2"><p className="text-[11px] font-semibold text-muted-foreground">{t("المدة")}</p><p className="font-extrabold text-primary">{plan.years ? `${plan.years} ${t("سنين")}` : "—"}</p></div>
        <div className="rounded-xl bg-secondary p-2"><p className="text-[11px] font-semibold text-muted-foreground">{t("القسط الشهري")}</p><p className="font-extrabold text-primary">{plan.monthly ? formatPrice(plan.monthly) : "—"}</p></div>
      </div>
      {plan.note && <p className="mt-2 text-sm text-foreground/80">{plan.note}</p>}
      <div className="mt-4 border-t pt-3">
        <p className="text-sm font-bold text-primary">{t("احسب قسطك")}</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <label className="text-xs font-semibold text-muted-foreground">{t("المقدم (ج.م)")}<input className={`${inputCls} mt-1`} inputMode="numeric" dir="ltr" value={down} onChange={(e) => setDown(clean(e.target.value, 13))} /></label>
          <label className="text-xs font-semibold text-muted-foreground">{t("عدد السنين")}<input className={`${inputCls} mt-1`} inputMode="numeric" dir="ltr" value={years} onChange={(e) => setYears(clean(e.target.value, 2))} /></label>
        </div>
        <p className="mt-2 text-sm font-bold text-teal">{monthly > 0 ? `${t("القسط التقريبي:")} ${formatPrice(monthly)} ${t("ج.م")} ${t("شهريًا")}` : t("اكتب مقدم أقل من السعر وعدد سنين")}</p>
        <p className="mt-1 text-[11px] text-muted-foreground">{t("* حساب تقريبي بدون فوايد، والنظام النهائي بيتحدد مع البايع.")}</p>
      </div>
    </div>
  );
}

function InquiryForm({ propertyId }: { propertyId: string }) {
  useLang();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2 || !cleanPhone(phone)) { toast.error(t("اكتب الاسم ورقم هاتف صحيح")); return; }
    setBusy(true);
    const { error } = await leadsTable().insert({ name: name.trim(), phone: cleanPhone(phone)!, details: details.trim().slice(0, 1000) || null, property_id: propertyId, kind: "inquiry", original_source: "website", utm: getAttribution() });
    if (!error) trackMeta("Lead");
    setBusy(false);
    if (error) { toast.error(t("ماتبعتش، جرّب تاني")); return; }
    setDone(true);
  }
  if (done) return <div className="rounded-2xl bg-teal-soft p-5 text-center font-bold text-primary">{t("استفسارك وصل للوسيط ✓")}</div>;
  return (
    <form onSubmit={submit} className="space-y-2.5 rounded-2xl border bg-card p-5">
      <h2 className="font-bold text-primary">{t("ابعت استفسار")}</h2>
      <input className={inputCls} placeholder={t("الاسم")} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required />
      <input className={inputCls} placeholder={t("رقم الهاتف")} dir="ltr" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} required />
      <textarea className={`${inputCls} h-20 py-2`} placeholder={t("رسالتك (اختياري)")} value={details} onChange={(e) => setDetails(e.target.value)} maxLength={1000} />
      <Button disabled={busy} className={`${btnPrimary} w-full`}>{busy ? t("بيتبعت...") : t("إرسال الاستفسار")}</Button>
    </form>
  );
}

/** Rent terms; summer listings show every price the owner set. */
function RentDetails({ p }: { p: Property }) {
  const { lang } = useLang();
  const r = p.rent!;
  // A fixed language + Cairo time: «undefined» meant the server's English vs the visitor's Arabic, two different texts (React #418).
  const day = (d?: string) => (d ? new Date(d).toLocaleDateString(lang === "en" ? "en-GB" : "ar-EG", { day: "numeric", month: "long", timeZone: "Africa/Cairo" }) : "");
  const prices = p.status === "مصيف" ? ([["night", r.night], ["week", r.week], ["month", r.month], ["season", r.season]] as const).filter(([, v]) => v) : [];
  const facts = [
    r.furnished && t(FURNISHED_LABEL[r.furnished] ?? r.furnished),
    r.minMonths && `${t("أقل مدة:")} ${formatPrice(r.minMonths)} ${t("شهور")}`,
    r.deposit && `${t("التأمين:")} ${formatPrice(r.deposit)} ${t("ج.م")}`,
    r.guests && `${t("يكفي")} ${formatPrice(r.guests)} ${t("أفراد")}`,
    (r.from || r.to) && `${t("متاح")} ${r.from ? `${t("من")} ${day(r.from)}` : ""} ${r.to ? `${t("لحد")} ${day(r.to)}` : ""}`,
  ].filter(Boolean) as string[];
  if (!prices.length && !facts.length) return null;
  return (
    <div className="mt-4 space-y-3 rounded-2xl border bg-card p-4">
      {prices.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {prices.map(([unit, v]) => (
            <div key={unit} className="rounded-xl bg-secondary p-3 text-center">
              <p className="text-lg font-extrabold text-primary">{formatPrice(v!)}</p>
              <p className="text-xs font-semibold text-muted-foreground">{t("ج.م")}{t(PRICE_UNIT_LABEL[unit] ?? "")}</p>
            </div>
          ))}
        </div>
      )}
      {facts.length > 0 && <ul className="flex flex-wrap gap-2 text-sm font-semibold text-primary">{facts.map((f) => <li key={f} className="rounded-lg bg-teal-soft px-3 py-1.5">{f}</li>)}</ul>}
    </div>
  );
}

/** «اللي شافوا ده شافوا كمان» (release 67): units the same visitors also opened, from the cached lists; hidden when none. */
function AlsoViewed({ p }: { p: Property }) {
  useLang();
  const all = useQuery({ queryKey: ["search-everything"], queryFn: fetchSearchEverything });
  const ids = useQuery({ queryKey: ["vaie-also", p.id], queryFn: () => fetchAlsoViewed(p.id), staleTime: 10 * 60_000 });
  const items = useMemo(() => {
    if (!all.data || !ids.data?.length) return [];
    const byId = new Map(all.data.map((x) => [x.id, x]));
    return ids.data.map((id) => byId.get(id)).filter((x): x is Property => !!x && x.id !== p.id && !x.isDemo
      && (x.availability ?? "available") === "available").slice(0, 3);
  }, [all.data, ids.data, p.id]);
  if (!items.length) return null;
  return (
    <section className="mt-8">
      <h2 className="text-lg font-extrabold text-primary">{t("اللي شافوا العقار ده شافوا كمان")}</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{items.map((x) => <div key={x.id} onClickCapture={() => markSource([x.id, x.parentId], "also")}><PropertyCard p={x} /></div>)}</div>
    </section>
  );
}

/** Similar listings: same purpose and city, same type first, price within ±30% preferred; plus "notify me" for more. */
function Similar({ p }: { p: Property }) {
  useLang();
  // Same family of types only (an apartment never suggests land).
  const sameGroup = Object.values(TYPE_GROUPS).find((g) => g.includes(canonicalType(p.type))) ?? [canonicalType(p.type)];
  // From the cached search list: listings, mall units and compound / project units alike, closest first;
  // the visitor's own interests only break ties (and only when personalisation is on).
  const all = useQuery({ queryKey: ["search-everything"], queryFn: fetchSearchEverything });
  const { profile } = usePersonal();
  const q = { data: all.data ? similarTo(p, all.data, sameGroup, profile) : undefined };
  const range = (f: number) => String(Math.round((p.price * f) / 1000) * 1000);
  return (
    <section className="mt-10 border-t pt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-extrabold text-primary">{t("عقارات مشابهة")}</h2>
        <AlertButton filters={{ status: p.status, type: p.type, city: p.city, area: p.area === p.city ? "" : p.area, min: range(0.8), max: range(1.2) }} />
      </div>
      {q.data && q.data.length > 0 ? (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{q.data.map((x) => <div key={x.id} onClickCapture={() => markSource([x.id, x.parentId], "similar")}><PropertyCard p={x} /></div>)}</div>
      ) : q.data ? <p className="mt-3 text-sm text-muted-foreground">{t("مفيش عقارات مشابهة دلوقتي — دوس «نبّهني» ونبلغك أول ما ينزل.")}</p> : null}
    </section>
  );
}

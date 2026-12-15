import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Store, MapPin, Maximize, Layers, MessageCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PageShell, inputCls, btnOutline } from "@/components/site/ui";
import { ContactActions } from "@/components/site/ContactActions";
import { PUBLIC_BROKER_COLS, isMarketer, formatPrice, listingCode, waLink, withContacts, withUnitCode, type PublicBroker } from "@/components/site/data";
import { MALL_UNIT_TYPES, fetchMallUnits, mallImages } from "@/components/site/malls";
import { AvailabilityBadge, availabilityOf, byAvailability } from "@/components/site/availability";
import { pageHead, unavailableHead, breadcrumbs, SITE_NAME, SITE_URL } from "@/lib/seo";
import { Gallery, PlaceMap } from "@/components/site/Gallery";
import { t, useLang } from "@/lib/i18n";
import { useItemView } from "@/lib/vaie";
import { thumb } from "@/lib/images";
import { ReportButton } from "@/components/site/ReportButton";
import { isUuid } from "@/lib/utils";

async function fetchMall(id: string) {
  if (!isUuid(id)) return null;
  const { data, error } = await supabase.from("malls").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data ?? null;
}

/** The office that markets the mall (release 79): shown with the developer's name. */
async function fetchMallMarketer(id: string) {
  const { data } = await supabase.from("brokers").select("id,slug,name,account_type").eq("id", id).maybeSingle();
  return data && isMarketer(data.account_type) ? data : null;
}

export const Route = createFileRoute("/malls/$id")({
  loader: ({ params, context }) =>
    context.queryClient.ensureQueryData({ queryKey: ["mall", params.id], queryFn: () => fetchMall(params.id) }),
  head: ({ params, loaderData: m }) => {
    const path = `/malls/${params.id}`;
    if (!m || !m.is_active) return unavailableHead(path, "المول غير متاح");
    const where = m.location ? ` في ${m.location}` : "";
    const title = `${m.name}${where} – محلات ومكاتب للبيع والإيجار | ${SITE_NAME}`;
    const description = `الوحدات المتاحة للبيع والإيجار داخل ${m.name}${where}. ${m.description ?? ""}`;
    return pageHead({
      path, title, description, image: m.logo_url,
      jsonLd: [
        {
          "@context": "https://schema.org", "@type": "ShoppingCenter", name: m.name, url: `${SITE_URL}${path}`,
          description: m.description || undefined, logo: m.logo_url && /^https:/.test(m.logo_url) ? m.logo_url : undefined,
          address: m.location ? { "@type": "PostalAddress", addressLocality: m.location, addressCountry: "EG" } : undefined,
        },
        breadcrumbs([{ name: "الرئيسية", path: "/" }, { name: "المولات", path: "/malls" }, { name: m.name, path }]),
      ],
    });
  },
  component: MallPage,
});

function MallPage() {
  useLang();
  const { id } = Route.useParams();
  const initial = Route.useLoaderData();
  const mall = useQuery({ queryKey: ["mall", id], queryFn: () => fetchMall(id), initialData: initial });
  useItemView("mall", mall.data ? id : null);
  const units = useQuery({ queryKey: ["mall-units", id], queryFn: () => fetchMallUnits(id) });
  const ownerId = mall.data?.developer_id ?? null;
  const marketer = useQuery({ queryKey: ["mall-marketer", ownerId], enabled: !!ownerId, queryFn: () => fetchMallMarketer(ownerId!) });
  const brokerIds = [...new Set((units.data ?? []).map((u) => u.broker_id).filter(Boolean))] as string[];
  const brokers = useQuery({
    queryKey: ["mall-brokers", brokerIds], enabled: brokerIds.length > 0,
    queryFn: async () => (await withContacts((await supabase.from("brokers").select(PUBLIC_BROKER_COLS).in("id", brokerIds)).data ?? [])) as PublicBroker[],
  });
  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  // Available first; reserved and sold stay visible with a badge.
  const rows = useMemo(() => (units.data ?? []).filter((u) => (!status || u.status === status) && (!type || u.type === type)).sort(byAvailability), [units.data, status, type]);
  const count = (a: string) => rows.filter((u) => availabilityOf(u) === a).length;

  if (mall.isLoading) return <PageShell><div className="mx-auto mt-6 h-60 max-w-6xl animate-pulse rounded-2xl bg-muted" /></PageShell>;
  const m = mall.data;
  if (!m) return <PageShell><div className="mx-auto mt-10 max-w-md p-6 text-center"><p className="font-bold text-primary">{t("المول غير متاح")}</p><Link to="/malls" className={`${btnOutline} mt-4`}>{t("كل المولات")}</Link></div></PageShell>;

  return (
    <PageShell>
      <section className="bg-primary px-4 py-8 text-primary-foreground md:px-6">
        <div className="mx-auto flex max-w-6xl items-center gap-4">
          <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-2xl bg-card md:size-28">
            {m.logo_url ? <img src={m.logo_url} alt={m.name} className="size-full object-cover" /> : <Store className="size-10 text-teal" />}
          </div>
          <div>
            <h1 className="text-2xl font-extrabold md:text-4xl">{m.name}</h1>
            {m.kind === "medical" && <span className="mt-1 inline-block rounded-full bg-teal px-3 py-0.5 text-xs font-bold text-accent-foreground">⚕ {t("مول طبي")}</span>}
            {m.location && <p className="mt-1 flex items-center gap-1 text-sm text-primary-foreground/80"><MapPin className="size-4 text-teal" />{m.location}</p>}
            {(m.developer_name || marketer.data) && (
              <p className="mt-1 text-sm text-primary-foreground/80">
                {m.developer_name && t("المطور: {name}", { name: m.developer_name })}
                {m.developer_name && marketer.data && " · "}
                {marketer.data && <>{t("التسويق الحصري")}: <Link to="/brokers/$slug" params={{ slug: marketer.data.slug }} className="font-bold text-teal hover:underline">{marketer.data.name}</Link></>}
              </p>
            )}
          </div>
        </div>
        {m.description && <p className="mx-auto mt-4 max-w-6xl text-sm whitespace-pre-line text-primary-foreground/80">{m.description}</p>}
      </section>
      <div className="mx-auto max-w-6xl px-4 pt-5 md:px-6">
        {mallImages(m).length > 0 && <div className="mx-auto mb-5 max-w-3xl"><Gallery images={mallImages(m)} title={m.name} /></div>}
        <div className="grid grid-cols-2 gap-2">
          <select aria-label={t("نوع الوحدة")} className={inputCls} value={type} onChange={(e) => setType(e.target.value)}><option value="">{t("كل الوحدات")}</option>{MALL_UNIT_TYPES.map((x) => <option key={x} value={x}>{t(x)}</option>)}</select>
          <select aria-label={t("الغرض")} className={inputCls} value={status} onChange={(e) => setStatus(e.target.value)}><option value="">{t("بيع وإيجار")}</option><option value="بيع">{t("للبيع")}</option><option value="إيجار">{t("للإيجار")}</option></select>
        </div>
        <p className="mt-3 text-sm font-bold text-primary">{units.isLoading ? t("بيحمّل...") : `${formatPrice(count("available"))} ${count("available") === 1 ? t("وحدة") : t("وحدات")} ${t("متاحة")}${count("reserved") ? ` · ${formatPrice(count("reserved"))} ${t("محجوزة")}` : ""}${count("sold") ? ` · ${formatPrice(count("sold"))} ${t("مباعة")}` : ""}`}</p>
        {!units.isLoading && rows.length === 0 && <p className="mt-4 rounded-2xl border border-dashed bg-card p-10 text-center text-sm text-muted-foreground">{t("مفيش وحدات متاحة في المول ده دلوقتي.")}</p>}
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((u) => {
            const b = brokers.data?.find((x) => x.id === u.broker_id);
            // A unit without its own photo shows the mall's cover.
            const photo = u.images?.[0] || u.image_url || mallImages(m)[0];
            return (
              <div key={u.id} className="overflow-hidden rounded-2xl border bg-card shadow-card">
                <div className="relative aspect-[4/3] bg-muted">
                  {photo ? <img src={thumb(photo)} alt={u.title} loading="lazy" className="size-full object-cover" /> : <div className="grid size-full place-items-center"><Store className="size-12 text-muted-foreground" /></div>}
                  <span className="absolute top-3 right-3 rounded-full bg-primary px-3 py-1 text-xs font-bold text-primary-foreground">{t("لل")}{t(u.status)}</span>
                  <AvailabilityBadge p={u} className="absolute top-12 right-3" />
                </div>
                <div className="p-4">
                  <p className="flex items-center justify-between gap-2 text-xs font-bold text-teal">{t(u.type)}{u.listing_no != null && <span className="rounded bg-secondary px-1.5 text-primary" dir="ltr">{listingCode(u.listing_no)}</span>}</p>
                  <h2 className="mt-1 font-extrabold text-primary">{u.title}</h2>
                  <div className="mt-2 flex flex-wrap gap-2 text-xs font-semibold text-primary">
                    <span className="flex items-center gap-1 rounded-lg bg-secondary px-2 py-1"><Maximize className="size-3.5" />{formatPrice(Number(u.size))} {t("م²")}</span>
                    {u.floor && <span className="flex items-center gap-1 rounded-lg bg-secondary px-2 py-1"><Layers className="size-3.5" />{u.floor}</span>}
                  </div>
                  {u.description && <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">{u.description}</p>}
                  <p className="mt-3 text-lg font-extrabold text-primary">{formatPrice(Number(u.price))} <span className="text-xs text-muted-foreground">{t("ج.م")}{u.status === "إيجار" ? t(" / شهريًا") : ""}</span></p>
                  <ContactActions who={b} message={withUnitCode(t("مرحبًا، أستفسر عن وحدة {title} في {name}", { title: u.title, name: m.name }), u.listing_no != null ? listingCode(u.listing_no) : null, `/malls/${m.id}`)} waLabel="استفسر واتساب" className="mt-3" />
                </div>
              </div>
            );
          })}
        </div>
        {m.lat != null && m.lng != null && <PlaceMap lat={m.lat} lng={m.lng} label={t("موقع المول على الخريطة")} />}
      </div>
      <ReportButton kind="mall" id={m.id} title={m.name} />
    </PageShell>
  );
}

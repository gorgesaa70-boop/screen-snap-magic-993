import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Factory, MapPin, Maximize, MessageCircle, Briefcase } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PageShell, Avatar, btnOutline } from "@/components/site/ui";
import { ContactActions } from "@/components/site/ContactActions";
import { PUBLIC_BROKER_COLS, formatPrice, formatDate, listingCode, waLink, withContacts, withUnitCode, type PublicBroker } from "@/components/site/data";
import { pageHead, unavailableHead, breadcrumbs, priceText, SITE_NAME, SITE_URL } from "@/lib/seo";
import { t } from "@/lib/i18n";
import { useItemView } from "@/lib/vaie";
import { PlaceMap } from "@/components/site/Gallery";
import { ReportButton } from "@/components/site/ReportButton";
import { isUuid } from "@/lib/utils";

async function fetchIndustrial(id: string) {
  if (!isUuid(id)) return null;
  const { data: p, error } = await supabase.from("properties").select("*, industrial_activities(name)").eq("id", id).eq("category", "industrial").maybeSingle();
  if (error) throw error;
  if (!p) return null;
  let broker: PublicBroker | null = null;
  if (p.broker_id) { const row = (await supabase.from("brokers").select(PUBLIC_BROKER_COLS).eq("id", p.broker_id).maybeSingle()).data; broker = row ? ((await withContacts([row]))[0] as PublicBroker) : null; }
  return { p, broker };
}

export const Route = createFileRoute("/industrial/$id")({
  loader: ({ params, context }) =>
    context.queryClient.ensureQueryData({ queryKey: ["industrial", params.id], queryFn: () => fetchIndustrial(params.id) }),
  head: ({ params, loaderData }) => {
    const path = `/industrial/${params.id}`;
    if (!loaderData || loaderData.p.review_status !== "approved") return unavailableHead(path, "العقار الصناعي غير متاح");
    const { p, broker } = loaderData;
    const price = priceText(p.price, p.status);
    const where = p.area ? ` في ${p.area}` : "";
    const title = `${p.title} لل${p.status}${where}${price ? ` – ${price}` : ""} | ${SITE_NAME}`;
    const description = `${p.type} صناعي لل${p.status}${where}${p.size ? ` بمساحة ${p.size} م²` : ""}${price ? ` بسعر ${price}` : ""}. ${p.description ?? ""}`;
    return pageHead({
      path, title, description, image: p.image_url, type: "article",
      jsonLd: [
        {
          "@context": "https://schema.org", "@type": "RealEstateListing", name: p.title, url: `${SITE_URL}${path}`,
          description: p.description || undefined, datePosted: p.created_at,
          image: p.image_url && /^https:/.test(p.image_url) ? p.image_url : undefined,
          offers: Number(p.price) ? { "@type": "Offer", price: Number(p.price), priceCurrency: "EGP" } : undefined,
          address: p.area ? { "@type": "PostalAddress", addressLocality: p.area, addressCountry: "EG" } : undefined,
          ...(broker ? { provider: { "@type": "RealEstateAgent", name: broker.name, url: `${SITE_URL}/brokers/${broker.slug}` } } : {}),
        },
        breadcrumbs([{ name: "الرئيسية", path: "/" }, { name: "العقارات الصناعية", path: "/industrial" }, { name: p.title, path }]),
      ],
    });
  },
  component: Page,
});

function Page() {
  const { id } = Route.useParams();
  const initial = Route.useLoaderData();
  const q = useQuery({ queryKey: ["industrial", id], queryFn: () => fetchIndustrial(id), initialData: initial });
  useItemView("property", q.data && !q.data.p?.is_demo ? id : null);
  if (q.isLoading) return <PageShell><div className="mx-auto mt-6 h-80 max-w-6xl animate-pulse rounded-2xl bg-muted" /></PageShell>;
  if (!q.data) return <PageShell><div className="mx-auto mt-10 max-w-md p-6 text-center"><p className="font-bold text-primary">{t("العقار غير متاح")}</p><Link to="/industrial" className={`${btnOutline} mt-4`}>{t("كل العقارات الصناعية")}</Link></div></PageShell>;
  const { p, broker } = q.data;
  const chip = "flex items-center gap-1 rounded-lg bg-secondary px-3 py-1.5";
  const inquiry = withUnitCode(`${t("مرحبًا، أستفسر عن:")} ${p.title}`, p.listing_no != null ? listingCode(p.listing_no) : null, `/industrial/${p.id}`);
  return (
    <PageShell>
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-4 pt-6 md:px-6 lg:grid-cols-[1fr_360px]">
        <div>
          <div className="relative overflow-hidden rounded-2xl bg-muted">
            {p.image_url ? <img src={p.image_url} alt={p.title} className="aspect-[4/3] w-full object-cover md:aspect-video" /> : <div className="grid aspect-video place-items-center"><Factory className="size-16 text-muted-foreground" /></div>}
            <span className="absolute top-3 right-3 rounded-full bg-primary px-3 py-1 text-xs font-bold text-primary-foreground">{t("لل")}{t(p.status)}</span>
          </div>
          <h1 className="mt-5 text-2xl font-extrabold text-primary md:text-3xl">{p.title}</h1>
          <p className="mt-2 text-2xl font-extrabold text-teal">{formatPrice(Number(p.price))} <span className="text-sm text-muted-foreground">{t("ج.م")}{p.status === "إيجار" ? t(" / شهريًا") : ""}</span></p>
          {/* Below desktop the side card drops under the description and map — contact stays up here. */}
          {broker && <div className="lg:hidden"><ContactActions who={broker} message={inquiry} /></div>}
          <div className="mt-4 flex flex-wrap gap-2 text-sm font-semibold text-primary">
            <span className={chip}><Factory className="size-4 text-teal" />{t(p.type)}</span>
            <span className={chip}><MapPin className="size-4 text-teal" />{p.area}</span>
            {p.industrial_activities?.name && <span className={chip}><Briefcase className="size-4 text-teal" />{p.industrial_activities.name}</span>}
            {p.land_size != null && <span className={chip}><Maximize className="size-4 text-teal" />{t("مساحة الأرض")} {formatPrice(Number(p.land_size))} {t("م²")}</span>}
            {p.built_size != null && <span className={chip}><Maximize className="size-4 text-teal" />{t("المساحة المبنية")} {formatPrice(Number(p.built_size))} {t("م²")}</span>}
          </div>
          {p.address && <p className="mt-3 text-sm text-muted-foreground">{t("الموقع التفصيلي:")} {p.address}</p>}
          <p className="mt-5 leading-relaxed whitespace-pre-line text-foreground/80">{p.description || t("مفيش وصف إضافي.")}</p>
          {p.video_urls.length > 0 && (
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {p.video_urls.map((v) => <video key={v} src={v} controls preload="metadata" className="aspect-video w-full rounded-2xl bg-muted" />)}
            </div>
          )}
          {p.lat != null && p.lng != null && <PlaceMap lat={p.lat} lng={p.lng} />}
          <p className="mt-3 text-xs text-muted-foreground">{t("آخر تحديث:")} {formatDate(p.updated_at)}</p>
        </div>
        <aside className="h-fit space-y-4 lg:sticky lg:top-20">
          {broker && (
            <div className="rounded-2xl border bg-card p-5">
              <p className="mb-3 text-xs font-bold text-muted-foreground">{t("الوسيط المسؤول")}</p>
              <div className="flex items-center gap-3">
                <Avatar name={broker.name} url={broker.photo_url} size="size-12" />
                <div className="min-w-0"><p className="truncate font-bold text-primary">{broker.name}</p><Link to="/brokers/$slug" params={{ slug: broker.slug }} className="text-xs font-bold text-teal">{t("عرض الملف")}</Link></div>
              </div>
              <ContactActions who={broker} message={inquiry} />
            </div>
          )}
          <Link to="/industrial" className={`${btnOutline} w-full`}>{t("كل العقارات الصناعية")}</Link>
        </aside>
      </div>
      <ReportButton kind="industrial" id={p.id} title={p.title} />
    </PageShell>
  );
}

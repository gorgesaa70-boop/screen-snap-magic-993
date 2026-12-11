import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Navbar, MobileBar } from "@/components/site/Navbar";
import { CompareBar } from "@/components/site/CompareBar";
import { emptyFilters, TYPE_GROUPS, type Filters } from "@/components/site/search";
import { Hero } from "@/components/site/Hero";
import { PersonalStrips } from "@/components/site/PersonalStrips";
import { usePersonal } from "@/lib/vaie-personal";
import { sectionOrder } from "@/lib/vaie-rank";
import { Categories, FeaturedProperties, PurposeStrip, InvestmentsStrip, HighlightsStrip, MallsStrip, RequestCTA, Brokers, BrokerServices, Footer } from "@/components/site/Sections";

export const Route = createFileRoute("/")({
  head: () => ({
    links: [{ rel: "canonical", href: "https://valueaqar.com/" }],
    scripts: [{ type: "application/ld+json", children: JSON.stringify({"@context":"https://schema.org","@graph":[{"@type":"RealEstateAgent","@id":"https://valueaqar.com/#org","name":"فاليو عقار","alternateName":"Value Aqar","url":"https://valueaqar.com/","telephone":"+201011125243","areaServed":["برج العرب","الساحل الشمالي"],"address":{"@type":"PostalAddress","streetAddress":"عمارات المستثمرين","addressLocality":"برج العرب","addressRegion":"الإسكندرية","postalCode":"5221680","addressCountry":"EG"},"geo":{"@type":"GeoCoordinates","latitude":30.8900541,"longitude":29.5776898},"hasMap":"https://maps.google.com/?cid=6237911875878729662","sameAs":["https://www.facebook.com/profile.php?id=61595136777685","https://www.instagram.com/valueaqar","https://www.tiktok.com/@value.aqar","https://maps.google.com/?cid=6237911875878729662"]},{"@type":"WebSite","name":"فاليو عقار","url":"https://valueaqar.com/","inLanguage":"ar"}]}) }],
    meta: [
      { title: "فاليو عقار | عقارات برج العرب والساحل الشمالي للبيع والإيجار" },
      { name: "description", content: "اكتشف شقق وفلل وأراضي ومحلات في برج العرب والساحل الشمالي، وتواصل مع الوسيط المناسب بسهولة." },
      { property: "og:title", content: "فاليو عقار | عقارات برج العرب والساحل الشمالي للبيع والإيجار" },
      { property: "og:url", content: "https://valueaqar.com/" },
      { property: "og:description", content: "منصة عقارية لعرض العقارات وربط العملاء بالوسطاء في برج العرب والساحل الشمالي." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  validateSearch: (s: Record<string, unknown>): { cat?: string } =>
    typeof s["cat"] === "string" && s["cat"] in TYPE_GROUPS ? { cat: s["cat"] } : {},
  component: Index,
});

function Index() {
  const { cat } = Route.useSearch();
  const [draft, setDraft] = useState<Filters>(emptyFilters);
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const go = () => setTimeout(() => document.getElementById("properties")?.scrollIntoView({ behavior: "smooth" }), 0);
  const clear = () => { setDraft(emptyFilters); setFilters(emptyFilters); };
  const pick = (f: Partial<Filters>) => { const n = { ...emptyFilters, ...f }; setDraft(n); setFilters(n); go(); };
  // Header category links land here as /?cat=residential
  useEffect(() => { if (cat) pick({ group: cat }); }, [cat]); // eslint-disable-line react-hooks/exhaustive-deps
  // Returning visitors: the sections they care about come first (same order as before for everyone else).
  const { profile } = usePersonal();
  const strips = {
    highlights: <HighlightsStrip />,
    malls: <MallsStrip />,
    invest: <InvestmentsStrip />,
    rent: <PurposeStrip status="إيجار" eyebrow="شهري" title="أحدث عقارات للإيجار" onAll={() => pick({ status: "إيجار" })} />,
    summer: <PurposeStrip status="مصيف" eyebrow="الساحل الشمالي" title="مصيف الساحل — شاليهات وفيلات" onAll={() => pick({ status: "مصيف" })} />,
  };
  const order = sectionOrder<keyof typeof strips>([
    { id: "highlights" }, { id: "malls", kind: "mall" }, { id: "invest", kind: "opportunity" },
    { id: "rent", purpose: "إيجار" }, { id: "summer", purpose: "مصيف" },
  ], profile);
  return (
    <div className="min-h-screen">
      <Navbar />
      <main>
        {/* A hero search by type replaces any category group picked before. */}
        <Hero draft={draft} setDraft={setDraft} onSearch={() => { setFilters(draft.type ? { ...draft, group: "" } : draft); go(); }} onClear={clear} onSmart={pick} />
        <Categories onPick={pick} status={draft.status} />
        <PersonalStrips />
        <FeaturedProperties filters={filters} onClear={clear} />
        {order.map((id) => <div key={id} className="contents">{strips[id]}</div>)}
        <RequestCTA />
        <Brokers />
        <BrokerServices />
      </main>
      <Footer />
      <CompareBar />
      <MobileBar />
    </div>
  );
}

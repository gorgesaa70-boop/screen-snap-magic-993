import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { BedDouble, Check, MapPin, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { t, useLang } from "@/lib/i18n";
import { pageHead, unavailableHead, breadcrumbs, SITE_NAME, SITE_URL } from "@/lib/seo";
import { PageShell } from "@/components/site/ui";
import { Gallery } from "@/components/site/Gallery";
import { SHARED_GENDER, SHARED_INCLUDES, SHARED_KIND, formatPrice } from "@/components/site/data";
import { SharedRequestForm } from "@/components/site/SharedRequestForm";

async function fetchSharedUnit(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await supabase.rpc("shared_unit_public", { _id: id });
  if (error) throw error;
  return data?.[0] ?? null;
}

export const Route = createFileRoute("/shared-housing/$id")({
  loader: ({ params, context }) =>
    context.queryClient.ensureQueryData({ queryKey: ["shared-unit", params.id], queryFn: () => fetchSharedUnit(params.id) }),
  head: ({ params, loaderData: u }) => {
    const path = `/shared-housing/${params.id}`;
    if (!u) return unavailableHead(path, "السكن غير متاح");
    const where = [u.area, u.near && `قريب من ${u.near}`].filter(Boolean).join(" · ");
    const kind = SHARED_KIND[u.kind] ?? "سكن";
    const title = `${u.title} – ${kind} ${SHARED_GENDER[u.gender] ?? ""} ${formatPrice(Number(u.monthly_price))} ج.م/شهر | ${SITE_NAME}`;
    const description = `${kind} ${SHARED_GENDER[u.gender] ?? ""}${where ? ` في ${where}` : ""} بـ ${formatPrice(Number(u.monthly_price))} ج.م في الشهر. ${u.description ?? ""}`.slice(0, 300);
    return pageHead({
      path, title, description, image: u.photos[0] ?? null,
      jsonLd: [
        {
          "@context": "https://schema.org", "@type": "Accommodation", name: u.title, url: `${SITE_URL}${path}`,
          description: u.description || undefined, image: u.photos.length ? u.photos : undefined,
          address: u.area ? { "@type": "PostalAddress", addressLocality: u.area, addressCountry: "EG" } : undefined,
          offers: { "@type": "Offer", price: Number(u.monthly_price), priceCurrency: "EGP" },
        },
        breadcrumbs([{ name: "الرئيسية", path: "/" }, { name: "سكن مشترك", path: "/shared-housing" }, { name: u.title, path }]),
      ],
    });
  },
  component: SharedUnitPage,
});

/** One shared housing listing: all its photos, the price, the deposit, what's included, and the request form.
 *  The address and the owner's number stay hidden: the request goes through Value Aqar. */
function SharedUnitPage() {
  useLang();
  const { id } = Route.useParams();
  // Start from what the server loaded, so the first draft in the browser matches the server's (React #418).
  const initial = Route.useLoaderData();
  const q = useQuery({ queryKey: ["shared-unit", id], queryFn: () => fetchSharedUnit(id), initialData: initial });
  const u = q.data;

  if (!u) {
    return (
      <PageShell>
        <div className="mx-auto max-w-3xl px-4 py-16 text-center md:px-6">
          <BedDouble className="mx-auto size-12 text-muted-foreground" />
          <h1 className="mt-4 text-xl font-extrabold text-primary">{t("السكن ده مش متاح دلوقتي")}</h1>
          <Link to="/shared-housing" className="mt-4 inline-block font-bold text-teal underline">{t("شوف باقي السكن المتاح")}</Link>
        </div>
      </PageShell>
    );
  }
  const free = u.free_places > 0;
  return (
    <PageShell>
      <div className="mx-auto max-w-5xl px-4 py-6 md:px-6 md:py-10">
        <nav className="mb-4 text-xs text-muted-foreground"><Link to="/shared-housing" className="hover:underline">{t("سكن مشترك")}</Link> / <span>{u.title}</span></nav>
        <div className="grid gap-6 md:grid-cols-[1fr_360px]">
          <div className="space-y-5">
            {u.photos.length > 0 ? <Gallery images={u.photos} title={u.title} /> : <div className="grid h-56 place-items-center rounded-2xl bg-secondary text-primary"><BedDouble className="size-14" /></div>}
            <div>
              <div className="flex flex-wrap gap-1.5 text-xs font-bold">
                <span className="rounded-full bg-primary px-3 py-1 text-primary-foreground">{t(SHARED_GENDER[u.gender] ?? "")}</span>
                <span className="rounded-full bg-secondary px-3 py-1 text-primary">{t(SHARED_KIND[u.kind] ?? "")}</span>
                <span className={`rounded-full px-3 py-1 ${free ? "bg-teal/15 text-primary" : "bg-muted text-muted-foreground"}`}>{free ? t("فاضي {n} مكان", { n: formatPrice(u.free_places) }) : t("كامل العدد")}</span>
              </div>
              <h1 className="mt-3 text-2xl font-extrabold text-primary md:text-3xl">{u.title}</h1>
              {(u.area || u.near) && <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground"><MapPin className="size-4 shrink-0" />{[u.area, u.near && `${t("قريب من")} ${u.near}`].filter(Boolean).join(" · ")}</p>}
            </div>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border bg-card p-4"><dt className="text-xs text-muted-foreground">{t("الإيجار الشهري")}</dt><dd className="mt-1 font-extrabold text-teal">{formatPrice(Number(u.monthly_price))} {t("ج.م")}</dd></div>
              <div className="rounded-2xl border bg-card p-4"><dt className="text-xs text-muted-foreground">{t("التأمين")}</dt><dd className="mt-1 font-extrabold text-primary">{u.deposit != null ? (Number(u.deposit) > 0 ? `${formatPrice(Number(u.deposit))} ${t("ج.م")}` : t("من غير تأمين")) : t("اسأل صاحب السكن")}</dd></div>
              <div className="rounded-2xl border bg-card p-4"><dt className="text-xs text-muted-foreground">{t("عدد الأماكن")}</dt><dd className="mt-1 flex items-center gap-1 font-extrabold text-primary"><Users className="size-4" />{formatPrice(u.total_places)}</dd></div>
            </dl>
            {u.includes.length > 0 && (
              <div>
                <h2 className="font-extrabold text-primary">{t("داخل في الإيجار")}</h2>
                <ul className="mt-2 flex flex-wrap gap-2">{u.includes.map((k) => <li key={k} className="flex items-center gap-1 rounded-full border bg-card px-3 py-1 text-sm font-bold text-primary"><Check className="size-4 text-teal" />{t(SHARED_INCLUDES[k] ?? k)}</li>)}</ul>
              </div>
            )}
            {u.description && <div><h2 className="font-extrabold text-primary">{t("التفاصيل")}</h2><p className="mt-2 whitespace-pre-line text-sm leading-7 text-foreground/80">{u.description}</p></div>}
            <p className="rounded-2xl bg-secondary p-4 text-xs text-muted-foreground">{t("فاليو عقار منصة إعلانية: السكن معروض من صاحبه، والاتفاق بيكون مع صاحب السكن. بتبعت طلبك وبتتكلم مع صاحب السكن من خلال فاليو عقار، من غير ما حد يشوف رقم التاني.")}</p>
          </div>
          <div className="md:sticky md:top-24 md:self-start">
            <SharedRequestForm open unit={{ id: u.id, title: u.title, gender: u.gender }} />
          </div>
        </div>
      </div>
    </PageShell>
  );
}

import { cleanPhone } from "@/lib/phone";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { MapPin, CalendarClock, Wallet, CheckCircle2 } from "lucide-react";
import { getAttribution } from "@/lib/attribution";
import { supabase } from "@/integrations/supabase/client";
import { PageShell, Avatar, inputCls, btnPrimary, btnOutline } from "@/components/site/ui";
import { Gallery, PlaceMap } from "@/components/site/Gallery";
import { formatPrice, unitCodeOf, waLink, withUnitCode } from "@/components/site/data";
import { UNIT_STATUS, fetchProject, projectCover, type UnitRow } from "@/components/site/projects";
import { InstallmentCalc, ShareButton } from "@/components/site/CustomerTools";
import { pageHead, unavailableHead, breadcrumbs, SITE_NAME, SITE_URL } from "@/lib/seo";
import { amenitiesLabel, t, useLang } from "@/lib/i18n";
import { focusUnit, trackCurrent, useItemView, leadsTable } from "@/lib/vaie";
import { ContactActions, contactNumber, pickScroll } from "@/components/site/ContactActions";
import { ReferButton } from "@/components/site/ReferButton";
import { ReportButton } from "@/components/site/ReportButton";
import { trackMeta } from "@/lib/meta-pixel";

export const Route = createFileRoute("/projects/$id")({
  loader: ({ params, context }) =>
    context.queryClient.ensureQueryData({ queryKey: ["project", params.id], queryFn: () => fetchProject(params.id) }),
  head: ({ params, loaderData }) => {
    const path = `/projects/${params.id}`;
    if (!loaderData || loaderData.project.review_status !== "approved") return unavailableHead(path, "المشروع غير متاح");
    const { project: p, developer } = loaderData;
    const where = p.area === p.city ? p.city : `${p.area}، ${p.city}`;
    return pageHead({
      path,
      title: `${p.name} في ${where} – الوحدات والأسعار | ${SITE_NAME}`,
      description: `${p.name}${developer ? ` من ${developer.name}` : ""} في ${where}. ${p.delivery_date ? `التسليم ${p.delivery_date}. ` : ""}${p.description ?? ""}`,
      image: projectCover(p),
      jsonLd: [
        {
          "@context": "https://schema.org", "@type": "Residence", name: p.name, url: `${SITE_URL}${path}`,
          description: p.description || undefined,
          address: { "@type": "PostalAddress", addressLocality: where, addressCountry: "EG" },
        },
        breadcrumbs([{ name: "الرئيسية", path: "/" }, { name: "المشروعات", path: "/projects" }, { name: p.name, path }]),
      ],
    });
  },
  component: ProjectPage,
});

function ProjectPage() {
  useLang();
  const { id } = Route.useParams();
  const initial = Route.useLoaderData();
  const q = useQuery({ queryKey: ["project", id], queryFn: () => fetchProject(id), initialData: initial });
  const [status, setStatus] = useState("available");
  const [picked, setPicked] = useState<UnitRow | null>(null);
  useItemView("project", q.data ? id : null);
  useEffect(() => { focusUnit("project_unit", picked?.id); }, [picked]);
  const units = useMemo(() => (q.data?.units ?? []).filter((u) => !status || u.status === status), [q.data, status]);

  if (!q.data) return <PageShell><div className="mx-auto max-w-md p-10 text-center"><h1 className="text-xl font-bold text-primary">{t("المشروع غير متاح")}</h1><Link to="/projects" className={`${btnOutline} mt-6`}>{t("كل المشروعات")}</Link></div></PageShell>;
  const { project: p, developer } = q.data;
  const images = p.images.length ? p.images : [projectCover(p)];
  const prices = q.data.units.filter((u) => u.status === "available" && u.price != null).map((u) => Number(u.price));
  const cheapest = prices.length ? Math.min(...prices) : null;

  return (
    <PageShell>
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-4 pt-6 md:px-6 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0">
          <Gallery images={images} title={p.name} />
          <div className="mt-5 flex items-start justify-between gap-3">
            <h1 className="text-2xl font-extrabold text-primary md:text-3xl">{p.name}</h1>
            <ShareButton title={p.name} />
          </div>
          <div className="mt-3 flex flex-wrap gap-2 text-sm font-semibold text-primary">
            <span className="flex items-center gap-1 rounded-lg bg-secondary px-3 py-1.5"><MapPin className="size-4 text-teal" />{p.area === p.city ? t(p.city) : `${t(p.area)} / ${t(p.city)}`}</span>
            {p.delivery_date && <span className="flex items-center gap-1 rounded-lg bg-secondary px-3 py-1.5"><CalendarClock className="size-4 text-teal" />{t("التسليم:")} {p.delivery_date}</span>}
          </div>
          {p.address && <p className="mt-2 text-sm text-muted-foreground">{p.address}</p>}
          {p.description && <p className="mt-5 leading-relaxed whitespace-pre-line text-foreground/80">{p.description}</p>}
          {p.payment_plans && (
            <div className="mt-6 rounded-2xl border bg-card p-4">
              <h2 className="flex items-center gap-1.5 text-lg font-extrabold text-primary"><Wallet className="size-5 text-teal" />{t("أنظمة التقسيط")}</h2>
              <p className="mt-2 text-sm leading-relaxed whitespace-pre-line text-foreground/80">{p.payment_plans}</p>
            </div>
          )}
          <InstallmentCalc price={picked?.price != null ? Number(picked.price) : cheapest} />
          {p.amenities.length > 0 && (
            <div className="mt-6">
              <h2 className="text-lg font-extrabold text-primary">{amenitiesLabel()}</h2>
              <div className="mt-2 flex flex-wrap gap-2">
                {p.amenities.map((a) => <span key={a} className="flex items-center gap-1 rounded-full bg-teal-soft px-3 py-1 text-xs font-bold text-primary"><CheckCircle2 className="size-3.5" />{t(a)}</span>)}
              </div>
            </div>
          )}

          <div className="mt-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold text-primary">{t("الوحدات")}</h2>
              <select aria-label={t("حالة الوحدة")} className={`${inputCls} h-10 w-auto`} value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="">{t("كل الوحدات")}</option>
                {Object.entries(UNIT_STATUS).map(([k, v]) => <option key={k} value={k}>{t(v.label)}</option>)}
              </select>
            </div>
            {units.length === 0 ? (
              <p className="mt-3 rounded-2xl border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">{t("مفيش وحدات بالحالة دي دلوقتي.")}</p>
            ) : (
              <div className="mt-3 overflow-x-auto rounded-2xl border bg-card">
                <table className="w-full min-w-[560px] text-sm">
                  <thead className="bg-secondary text-primary">
                    <tr>{["النوع", "المساحة", "الغرف", "الدور", "السعر", "الحالة", ""].map((h, i) => <th key={i} className="p-3 text-start font-bold">{h && t(h)}</th>)}</tr>
                  </thead>
                  <tbody>
                    {units.map((u) => (
                      <tr key={u.id} className="border-t">
                        <td className="p-3 font-bold text-primary">{t(u.unit_type)}{u.code && <span className="ms-1 text-xs text-muted-foreground" dir="ltr">({u.code})</span>}{unitCodeOf("VP", u) && <span className="ms-1 rounded bg-secondary px-1.5 text-[11px]" dir="ltr">{unitCodeOf("VP", u)}</span>}</td>
                        <td className="p-3">{formatPrice(Number(u.size))} {t("م²")}</td>
                        <td className="p-3">{u.rooms ?? "—"}</td>
                        <td className="p-3">{u.floor ?? "—"}</td>
                        <td className="p-3 font-bold text-primary">{u.price != null ? `${formatPrice(Number(u.price))} ${t("ج.م")}` : t("اسأل عن السعر")}</td>
                        <td className="p-3"><span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${UNIT_STATUS[u.status]?.cls}`}>{t(UNIT_STATUS[u.status]?.label ?? u.status)}</span></td>
                        <td className="p-3">{u.status === "available" && <button type="button" onClick={() => { setPicked(u); pickScroll(); }} className="text-xs font-bold text-teal hover:underline">{t("استفسر واحسب القسط")}</button>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          {p.lat != null && p.lng != null && <PlaceMap lat={p.lat} lng={p.lng} label={t("موقع المشروع على الخريطة")} />}
        </div>
        <aside className="h-fit space-y-4 lg:sticky lg:top-20">
          {developer && (
            <div className="rounded-2xl border bg-card p-5">
              <div className="flex items-center gap-3">
                <Avatar name={developer.name} url={developer.photo_url} size="size-12" />
                <div className="min-w-0"><p className="truncate font-bold text-primary">{developer.name}</p><span className="text-xs font-bold text-muted-foreground">{t("شركة تطوير")}</span></div>
              </div>
              {contactNumber(developer) && <ContactActions who={developer} message={unitInquiry(p.name, p.id, picked)} />}
            </div>
          )}
          <div id="unit-inquiry" className="scroll-mt-20"><ProjectInquiry project={p.name} projectId={p.id} unit={picked} onClearUnit={() => setPicked(null)} /></div>
          <ReferButton kind="project" targetId={p.id} share={p.co_broke_share} ownerId={p.developer_id} />
        </aside>
      </div>
      <ReportButton kind="project" id={p.id} title={p.name} />
    </PageShell>
  );
}

/** WhatsApp text about the project, or the picked unit with its code so the bot hands the chat to the developer. */
function unitInquiry(project: string, projectId: string, unit: UnitRow | null) {
  const msg = unit ? t("مرحبًا، أستفسر عن وحدة {title} في {name}", { title: t(unit.unit_type), name: project }) : t("مرحبًا، أستفسر عن مشروع {name}", { name: project });
  return withUnitCode(msg, unit ? unitCodeOf("VP", unit) : null, `/projects/${projectId}`);
}

/** Inquiries go to Value Aqar as a lead — the developer's contact details show only if the admin opened them up. */
function ProjectInquiry({ project, projectId, unit, onClearUnit }: { project: string; projectId: string; unit: UnitRow | null; onClearUnit: () => void }) {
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
    const about = `مشروع: ${project}${unit ? ` — وحدة${unitCodeOf("VP", unit) ? ` ${unitCodeOf("VP", unit)}` : ""}: ${unit.unit_type}${unit.code ? ` (${unit.code})` : ""}، ${unit.size} م²` : ""}`;
    const { error } = await leadsTable().insert({
      name: name.trim(), phone: cleanPhone(phone)!, kind: "request", original_source: "website",
      // Linked to the project (and unit) so the request is traceable, not only written in the details.
      project_id: projectId, project_unit_id: unit?.id ?? null,
      property_type: unit?.unit_type ?? null, budget: unit?.price ?? null,
      details: [about, details.trim()].filter(Boolean).join("\n").slice(0, 1000), utm: getAttribution(),
    });
    if (!error) { trackMeta("Lead"); trackCurrent("contact"); }
    setBusy(false);
    if (error) { toast.error(t("ماتبعتش، جرّب تاني")); return; }
    setDone(true);
  }
  if (done) return <div className="rounded-2xl bg-teal-soft p-5 text-center font-bold text-primary">{t("استفسارك وصل، وفريق فاليو عقار هيكلمك ✓")}</div>;
  return (
    <form onSubmit={submit} className="space-y-2.5 rounded-2xl border bg-card p-5">
      <h2 className="font-bold text-primary">{t("استفسر عن المشروع")}</h2>
      {unit && (
        <p className="flex items-center justify-between gap-2 rounded-xl bg-secondary px-3 py-2 text-xs font-bold text-primary">
          <span>{t(unit.unit_type)} · {formatPrice(Number(unit.size))} {t("م²")}{unit.code ? ` · ${unit.code}` : ""}{unitCodeOf("VP", unit) ? ` · ${unitCodeOf("VP", unit)}` : ""}</span>
          <button type="button" onClick={onClearUnit} className="text-muted-foreground hover:text-destructive" aria-label={t("إلغاء اختيار الوحدة")}>✕</button>
        </p>
      )}
      <input className={inputCls} placeholder={t("الاسم")} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required />
      <input className={inputCls} placeholder={t("رقم الهاتف")} dir="ltr" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} required />
      <textarea className={`${inputCls} h-20 py-2`} placeholder={t("رسالتك (اختياري)")} value={details} onChange={(e) => setDetails(e.target.value)} maxLength={600} />
      <button disabled={busy} className={`${btnPrimary} w-full`}>{busy ? t("بيتبعت...") : t("إرسال الاستفسار")}</button>
      <a href={waLink(null, unitInquiry(project, projectId, unit))} target="_blank" rel="noreferrer" className="block text-center text-xs font-bold text-whatsapp hover:underline">{t("أو اسأل على واتساب")}</a>
    </form>
  );
}

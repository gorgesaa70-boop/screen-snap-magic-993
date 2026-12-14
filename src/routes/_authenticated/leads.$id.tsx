import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Phone, MessageCircle, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { dbx } from "@/lib/dbx";
import type { TablesUpdate } from "@/integrations/supabase/types";
import { useMe } from "@/hooks/useAuth";
import { DashShell } from "@/components/dash/DashShell";
import { ContactOutcome, OUTCOME_LABEL, Timeline, logActivity } from "@/components/dash/LeadsBoard";
import { IntentBox } from "@/components/dash/IntentBadge";
import { DeadlineBadge } from "@/components/dash/Deadline";
import { MEMBER_ROLES } from "@/components/dash/CompanyTeam";
import { Field, inputCls, btnOutline, btnPrimary } from "@/components/site/ui";
import { stageLabel, LEAD_KINDS, LEAD_SOURCES, STAGES, formatDate, formatPrice, leadNo, waLink, leadKindLabel } from "@/components/site/data";
import { staffDirectory } from "@/lib/admin.functions";
import { DealPanel, PipelineSteps, StageChanger } from "@/components/dash/LeadPipeline";
import { ReferralProof } from "@/components/dash/ReferralProof";
import { LeadTasks } from "@/components/dash/Tasks";
import { ResponseStatus } from "@/components/dash/ResponseStatus";
import { LeadChat } from "@/components/site/LeadChat";
import { adminDelete } from "@/components/dash/ManageActions";
import { cleanPhone } from "@/lib/phone";

/** Admin corrects a customer's details or deletes the request (refused by the server when it has a deal). */
function LeadAdminEdit({ lead, onSaved, onDeleted }: { lead: { id: string; name: string; phone: string; details: string | null; area: string | null; property_type: string | null; budget: number | null }; onSaved: () => void; onDeleted: () => void }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: lead.name, phone: lead.phone, details: lead.details ?? "", area: lead.area ?? "", property_type: lead.property_type ?? "", budget: lead.budget?.toString() ?? "" });
  const [busy, setBusy] = useState(false);
  async function save() {
    const phone = cleanPhone(f.phone);
    if (f.name.trim().length < 2 || !phone) { toast.error("اكتب الاسم ورقم صحيح"); return; }
    setBusy(true);
    const { error } = await supabase.from("leads").update({ name: f.name.trim().slice(0, 100), phone, details: f.details.trim().slice(0, 1000) || null, area: f.area.trim().slice(0, 60) || null, property_type: f.property_type.trim().slice(0, 40) || null, budget: f.budget ? Number(f.budget.replace(/[^\d]/g, "")) || null : null }).eq("id", lead.id);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("اتحفظت بيانات العميل"); setOpen(false); onSaved();
  }
  if (!open) return (
    <div className="flex flex-wrap gap-2">
      <button className={btnOutline} onClick={() => setOpen(true)}>تعديل البيانات</button>
      <button className="inline-flex h-11 items-center rounded-xl border border-destructive/40 px-3 text-sm font-bold text-destructive hover:bg-destructive/5" onClick={async () => { if (await adminDelete("lead", lead.id, lead.name, { extra: "المهام والرسايل وسجل التواصل بتاعه هيتمسحوا معاه." })) onDeleted(); }}>حذف العميل</button>
    </div>
  );
  const field = (k: keyof typeof f, label: string, ltr = false) => <Field label={label}><input dir={ltr ? "ltr" : undefined} className={inputCls} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></Field>;
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {field("name", "الاسم")}
      {field("phone", "الموبايل", true)}
      {field("property_type", "نوع العقار")}
      {field("area", "المنطقة")}
      {field("budget", "الميزانية", true)}
      <div className="sm:col-span-2"><Field label="التفاصيل"><textarea className={`${inputCls} h-20 py-2`} value={f.details} onChange={(e) => setF({ ...f, details: e.target.value })} /></Field></div>
      <div className="flex gap-2 sm:col-span-2"><button disabled={busy} className={btnPrimary} onClick={save}>{busy ? "..." : "حفظ"}</button><button className="h-11 px-4 text-sm font-bold text-muted-foreground" onClick={() => setOpen(false)}>إلغاء</button></div>
    </div>
  );
}

export const Route = createFileRoute("/_authenticated/leads/$id")({
  validateSearch: (s: Record<string, unknown>): { stage?: string } => (typeof s["stage"] === "string" ? { stage: s["stage"] } : {}),
  head: () => ({ meta: [{ title: "تفاصيل العميل | فاليو عقار" }, { name: "robots", content: "noindex" }] }),
  component: LeadPage,
});

type Patch = TablesUpdate<"leads">;
const toLocalInput = (iso?: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

function LeadPage() {
  const { id } = Route.useParams();
  const { stage: wanted } = Route.useSearch();
  const { me, user, loading } = useMe();
  const q = useQuery({
    queryKey: ["lead", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("leads").select("*, properties!leads_property_id_fkey(title), projects(name), project_units(unit_type, code)").eq("id", id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const l = q.data;
  const seeAll = !!me?.isAdmin || !!me?.isStaff;
  const canTeam = me?.memberRole === "owner" || me?.memberRole === "manager";
  const companyId = l?.assigned_broker_id ?? null;

  const brokers = useQuery({
    queryKey: ["lead-brokers"], enabled: seeAll,
    queryFn: async () => (await supabase.from("brokers").select("id, name, is_active").order("name")).data ?? [],
  });
  const companyName = useQuery({
    queryKey: ["broker-name", companyId], enabled: !!companyId && !seeAll,
    queryFn: async () => (await supabase.from("brokers").select("name").eq("id", companyId!).maybeSingle()).data?.name ?? null,
  });
  const team = useQuery({
    queryKey: ["lead-team", companyId], enabled: !!companyId && (seeAll || canTeam),
    queryFn: async () => (await dbx.from("company_members").select("id, name, role, is_active").eq("company_id", companyId!).order("name")).data ?? [],
  });
  // Release 77: a request waiting for one of a group of the company's accounts («كذا حساب مع بعض»).
  const pool = ((l as { route_pool?: string[] | null } | undefined)?.route_pool ?? null);
  const myMember = useQuery({
    queryKey: ["my-member-id", user?.id], enabled: !!pool && !l?.assigned_member_id && !!me?.memberRole && !canTeam,
    queryFn: async () => ((await dbx.rpc("my_member_id")).data ?? null) as string | null,
  });
  const canClaim = !!pool && !l?.assigned_member_id && !!myMember.data && pool.includes(myMember.data);
  async function claim() {
    const { error } = await dbx.rpc("claim_routed_lead" as never, { _lead: id } as never);
    if (error) { toast.error(error.message); q.refetch(); return; }
    toast.success("الطلب بقى معاك"); q.refetch();
  }
  const listStaff = useServerFn(staffDirectory);
  const staff = useQuery({
    queryKey: ["staff-directory"], enabled: seeAll,
    queryFn: async () => { const r = await listStaff(); return r.ok ? r.staff : []; },
  });
  const dups = useQuery({
    queryKey: ["lead-dups", l?.phone_norm, id], enabled: !!l?.phone_norm,
    queryFn: async () => (await supabase.from("leads").select("id, lead_no, name, stage, created_at").eq("phone_norm", l!.phone_norm!).neq("id", id).order("created_at")).data ?? [],
  });

  const [notes, setNotes] = useState<string | null>(null);
  const [fu, setFu] = useState<string | null>(null);
  const [src, setSrc] = useState<{ source: string; note: string } | null>(null);

  async function upd(patch: Patch, msg = "تم التحديث") {
    const { error } = await supabase.from("leads").update(patch).eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success(msg); q.refetch();
  }

  if (loading || q.isLoading) return <DashShell title="تفاصيل العميل"><div className="h-40 animate-pulse rounded-2xl bg-muted" /></DashShell>;
  if (!l) return (
    <DashShell title="تفاصيل العميل" isAdmin={!!me?.isAdmin}>
      <p className="max-w-lg rounded-2xl border bg-card p-6 text-sm text-muted-foreground">العميل ده مش موجود أو مش مسموح لك تشوفه. <Link to="/inquiries" className="font-bold text-primary underline">كل الطلبات</Link></p>
    </DashShell>
  );

  const card = "rounded-2xl border bg-card p-4 md:p-5";
  const h2 = "mb-3 font-extrabold text-primary";
  return (
    <DashShell title={`${leadNo(l.lead_no)} · ${l.name}`} isAdmin={!!me?.isAdmin}>
      <Link to="/inquiries" className="mb-3 inline-block text-xs font-bold text-muted-foreground hover:text-primary">→ كل الطلبات</Link>
      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="space-y-4">
          <section className={card}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xl font-extrabold text-primary">{l.name}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  <span dir="ltr">{leadNo(l.lead_no)}</span> · {leadKindLabel(l)} · {formatDate(l.created_at)}
                </p>
              </div>
              <span className="rounded-full bg-primary px-3 py-1 text-xs font-bold text-primary-foreground">{stageLabel(l.stage, l.purpose)}</span>
            </div>
            <div className="mt-3"><PipelineSteps stage={l.stage} purpose={l.purpose} /></div>
            <IntentBox l={l} />
            <div className="mt-3 flex flex-wrap gap-2">
              <a onClick={() => logActivity(l.id, "call", "اتصال بالعميل")} href={`tel:${l.phone}`} className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-secondary px-3 text-sm font-bold text-primary" dir="ltr"><Phone className="size-4" />{l.phone}</a>
              <a onClick={() => logActivity(l.id, "whatsapp", "رسالة واتساب")} href={waLink(l.phone, `مرحبًا ${l.name}، معك فريق فاليو عقار`)} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-whatsapp px-3 text-sm font-bold text-primary-foreground"><MessageCircle className="size-4" />واتساب</a>
            </div>
            <div className="mt-3">
              {l.admin_queue_at && <p className="mb-2 rounded-xl bg-destructive/10 px-3 py-2 text-xs font-bold text-destructive">في طابور الإدارة من {new Date(l.admin_queue_at).toLocaleString("ar-EG", { dateStyle: "short", timeStyle: "short" })} — {l.admin_queue_reason ?? "محتاج إسناد"}</p>}
              {l.transfer_deadline_at && !l.first_response_at && <div className="mb-2"><DeadlineBadge at={l.transfer_deadline_at} /></div>}
              {l.first_response_at
                ? <p className="text-xs font-bold text-teal">✓ اتواصل معاه {new Date(l.first_response_at).toLocaleString("ar-EG", { dateStyle: "short", timeStyle: "short" })}{l.first_response_outcome && OUTCOME_LABEL[l.first_response_outcome] ? ` — ${OUTCOME_LABEL[l.first_response_outcome]}` : ""}</p>
                : <ContactOutcome leadId={l.id} onDone={() => q.refetch()} />}
            </div>
            <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              {l.properties?.title && <Row k="العقار" v={l.properties.title} />}
              {l.projects?.name && <Row k="المشروع" v={l.project_units ? `${l.projects.name} — ${l.project_units.unit_type}${l.project_units.code ? ` (${l.project_units.code})` : ""}` : l.projects.name} />}
              {l.property_type && <Row k="نوع العقار" v={l.property_type} />}
              {l.area && <Row k="المنطقة" v={l.area} />}
              {l.budget != null && <Row k="الميزانية" v={`${formatPrice(Number(l.budget))} ج.م`} />}
              {l.kind === "listing" && <Row k="الغرض" v={l.purpose === "rent" ? "إيجار" : "بيع"} />}
              {l.asking_price != null && <Row k="السعر المطلوب" v={`${formatPrice(Number(l.asking_price))} ج.م`} />}
              {l.size_m2 != null && <Row k="المساحة" v={`${formatPrice(Number(l.size_m2))} م²`} />}
              {l.kind === "listing" && <Row k="الرقم" v={l.phone_verified ? "✓ مؤكَّد بكود واتساب" : "غير مؤكَّد"} />}
            </dl>
            {l.details && <p className="mt-3 whitespace-pre-line rounded-xl bg-secondary/60 p-3 text-sm text-foreground/80">{l.details}</p>}
          </section>

          {(dups.data?.length ?? 0) > 0 && (
            <section className="rounded-2xl border border-destructive/40 bg-destructive/5 p-4">
              <p className="flex items-center gap-1.5 font-bold text-destructive"><Users className="size-4" />نفس رقم التليفون موجود في {dups.data!.length} طلب تاني</p>
              <p className="mt-1 text-xs text-muted-foreground">مفيش دمج تلقائي — راجعهم وقرّر.</p>
              <ul className="mt-2 space-y-1 text-sm">
                {dups.data!.map((d) => (
                  <li key={d.id}><Link to="/leads/$id" params={{ id: d.id }} className="font-bold text-primary underline" dir="ltr">{leadNo(d.lead_no)}</Link> · {d.name} · {STAGES[d.stage] ?? d.stage} · {formatDate(d.created_at)}</li>
                ))}
              </ul>
            </section>
          )}

          {(l.kind === "request" || l.kind === "inquiry") && !(l.details ?? "").startsWith("دليل الخدمات") && (
            <section id="messages" className={`${card} scroll-mt-24`}>
              <h2 className={h2}>الرسايل مع العميل</h2>
              <LeadChat leadId={l.id} closed={!!l.chat_closed_at} stage={l.stage} />
            </section>
          )}

          {me?.isAdmin && (
            <section className={card}>
              <h2 className={h2}>بيانات العميل (للإدارة)</h2>
              <LeadAdminEdit lead={l} onSaved={() => q.refetch()} onDeleted={() => { window.location.assign("/inquiries"); }} />
            </section>
          )}

          <section className={card}>
            <h2 className={h2}>مسار العميل</h2>
            <StageChanger lead={l} initial={wanted} isAdmin={!!me?.isAdmin} onChanged={() => q.refetch()} />
          </section>

          <section className={card}>
            <h2 className={h2}>الصفقة (الحجز والعقد والبيع)</h2>
            <DealPanel lead={l} isAdmin={!!me?.isAdmin} onChanged={() => q.refetch()} />
          </section>

          <section className={card}>
            <h2 className={h2}>المتابعة</h2>
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-sm font-bold text-primary" htmlFor="fu">موعد المتابعة</label>
              <input id="fu" type="datetime-local" className={`${inputCls} h-10 w-auto`} value={fu ?? toLocalInput(l.follow_up_at)} onChange={(e) => setFu(e.target.value)} />
              <button className={btnOutline} onClick={() => { upd({ follow_up_at: fu ? new Date(fu).toISOString() : (fu === "" ? null : l.follow_up_at) }, "تم حفظ الموعد"); setFu(null); }}>حفظ الموعد</button>
            </div>
            <div className="mt-3 flex gap-2">
              <input className={inputCls} placeholder="ملاحظات المتابعة" value={notes ?? l.notes ?? ""} onChange={(e) => setNotes(e.target.value)} maxLength={1000} />
              <button className={btnOutline} onClick={() => { if (notes !== null) upd({ notes }, "تم حفظ الملاحظة"); setNotes(null); }}>حفظ</button>
            </div>
          </section>

          <section className={card}>
            <h2 className={h2}>المهام</h2>
            <LeadTasks leadId={l.id} me={user?.id} />
          </section>

          <section className={card}>
            <h2 className={h2}>سجل النشاط</h2>
            <Timeline leadId={l.id} />
          </section>
        </div>

        <aside className="space-y-4">
          {seeAll && (
            <section className={card}>
              <h2 className={h2}>إثبات مصدر العميل</h2>
              <ReferralProof lead={l} brokerNames={new Map((brokers.data ?? []).map((b) => [b.id, b.name]))} />
            </section>
          )}
          <section className={card}>
            <h2 className={h2}>المصدر</h2>
            <dl className="space-y-1.5 text-sm">
              <Row k="المصدر الحالي" v={LEAD_SOURCES[l.source] ?? l.source} />
              <Row k="المصدر الأصلي" v={`${LEAD_SOURCES[l.original_source] ?? l.original_source} (ثابت)`} />
              {l.source_note && <Row k="تفاصيل" v={l.source_note} />}
              {l.campaign && <Row k="الحملة" v={l.campaign} />}
            </dl>
            {me?.isAdmin && (src ? (
              <div className="mt-3 space-y-2 border-t pt-3">
                <select aria-label="المصدر" className={inputCls} value={src.source} onChange={(e) => setSrc({ ...src, source: e.target.value })}>
                  {Object.entries(LEAD_SOURCES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <input className={inputCls} placeholder="سبب التغيير / اسم الحملة أو المُرشِّح" value={src.note} onChange={(e) => setSrc({ ...src, note: e.target.value })} maxLength={200} />
                <div className="flex gap-2">
                  <button className={btnPrimary} onClick={() => { if (!src.note.trim()) { toast.error("اكتب سبب التغيير"); return; } upd({ source: src.source, source_note: src.note.trim() }, "تم تغيير المصدر وتسجيله"); setSrc(null); }}>حفظ</button>
                  <button className={btnOutline} onClick={() => setSrc(null)}>إلغاء</button>
                </div>
              </div>
            ) : <button className={`${btnOutline} mt-3`} onClick={() => setSrc({ source: l.source, note: "" })}>تغيير المصدر</button>)}
          </section>

          <section className={card}>
            <h2 className={h2}>المسؤول</h2>
            <ResponseStatus lead={l} seeAll={seeAll} assignSelectId="assign-broker" />
            {seeAll ? (
              <div className="space-y-3">
                <Field label="الشركة / الوسيط">
                  <select id="assign-broker" className={inputCls} value={l.assigned_broker_id ?? ""} onChange={(e) => upd({ assigned_broker_id: e.target.value || null }, "تم الإسناد")}>
                    <option value="">غير مُسند</option>
                    {(brokers.data ?? []).filter((b) => b.is_active || b.id === l.assigned_broker_id).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                </Field>
                <Field label="موظف فاليو عقار">
                  <select className={inputCls} value={l.assigned_staff_id ?? ""} onChange={(e) => upd({ assigned_staff_id: e.target.value || null }, "تم الإسناد")}>
                    <option value="">بدون</option>
                    {(staff.data ?? []).map((s) => <option key={s.userId} value={s.userId}>{s.name}</option>)}
                  </select>
                </Field>
              </div>
            ) : (
              <p className="text-sm"><span className="text-muted-foreground">الشركة: </span><span className="font-bold text-primary">{companyName.data ?? "—"}</span></p>
            )}
            {companyId && (seeAll || canTeam) && (
              <div className="mt-3">
                <Field label="عضو الفريق المسؤول">
                  <select className={inputCls} value={l.assigned_member_id ?? ""} onChange={(e) => upd({ assigned_member_id: e.target.value || null }, "تم الإسناد")}>
                    <option value="">كل فريق الشركة (المدير والمالك)</option>
                    {(team.data ?? []).filter((m) => m.is_active || m.id === l.assigned_member_id).map((m) => <option key={m.id} value={m.id}>{m.name} — {MEMBER_ROLES[m.role]?.label ?? m.role}</option>)}
                  </select>
                </Field>
                {team.data?.length === 0 && <p className="mt-1 text-xs text-muted-foreground">الشركة ملهاش فريق مسجّل.</p>}
                {pool && !l.assigned_member_id && <p className="mt-2 rounded-xl bg-[#f2b84b]/20 p-2 text-xs font-bold text-primary">مستني حد يستلمه من: {pool.map((x) => team.data?.find((m) => m.id === x)?.name ?? "—").join("، ")}</p>}
              </div>
            )}
            {canClaim && (
              <div className="mt-3 rounded-xl bg-[#f2b84b]/20 p-3">
                <p className="mb-2 text-sm font-bold text-primary">الطلب ده وصل ليك ولزمايلك — أول واحد يستلمه بيبقى معاه.</p>
                <button type="button" onClick={claim} className={btnPrimary}>استلم الطلب</button>
              </div>
            )}
          </section>
        </aside>
      </div>
    </DashShell>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex gap-2"><dt className="shrink-0 text-muted-foreground">{k}:</dt><dd className="font-semibold text-foreground/90">{v}</dd></div>;
}

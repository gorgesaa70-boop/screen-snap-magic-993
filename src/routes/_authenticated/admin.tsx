import { createFileRoute, Link } from "@tanstack/react-router";
import type { TablesUpdate } from "@/integrations/supabase/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Check, X, Star, Phone, Pencil, Trash2, Users, BadgeCheck, Mail, MessageCircle, ArrowLeft, Eye, EyeOff, CirclePause } from "lucide-react";
import { cn } from "@/lib/utils";
import { CompanyTeam } from "@/components/dash/CompanyTeam";
import { MessageRouting } from "@/components/dash/MessageRouting";
import { AvailabilitySelect, DeleteButton } from "@/components/dash/ManageActions";
import { PropertyForm } from "@/components/dash/PropertyForm";
import { MallUnitForm } from "@/components/dash/MallUnitForm";
import { IndustrialForm } from "@/components/dash/IndustrialForm";
import { supabase } from "@/integrations/supabase/client";
import { fetchAll } from "@/lib/fetch-all";

import { dbx } from "@/lib/dbx";
import { useMe } from "@/hooks/useAuth";
import { DashShell } from "@/components/dash/DashShell";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { WhatsAppMark } from "@/components/site/FloatingWhatsApp";
import { AdminToday } from "@/components/dash/AdminToday";
import { Stat, Tabs, Field, inputCls, btnPrimary, btnOutline, Avatar } from "@/components/site/ui";
import { STAGES_WITH_DATA, PRICE_UNIT_LABEL, ACCOUNT_LABEL, LEAD_KINDS, REVIEW, STAGES, formatPrice, formatDate, waLink, type BrokerRow, type PlanRow, type PropertyRow, leadKindLabel, PUBLIC_BROKER_COLS, uploadImage } from "@/components/site/data";
import { can, hasAny } from "@/lib/permissions";
import type { Database } from "@/integrations/supabase/types";

type AdminBroker = Database["public"]["Functions"]["admin_brokers"]["Returns"][number];
import { AreaPicker } from "@/components/site/AreaPicker";
import { MallsAdmin } from "@/components/dash/MallsAdmin";
import { CompoundsAdmin } from "@/components/dash/CompoundsAdmin";
import { ServicesAdmin } from "@/components/dash/ServicesAdmin";
import { ReferralsAdmin } from "@/components/dash/ReferralsAdmin";
import { MapPicker, type LatLng } from "@/components/site/MapPicker";
import { ProjectsAdmin } from "@/components/dash/ProjectsAdmin";
import { LocationsAdmin } from "@/components/dash/LocationsAdmin";
import { AccountsAdmin } from "@/components/dash/AccountsAdmin";
import { VerificationAdmin } from "@/components/dash/VerificationAdmin";
import { StaffAdmin } from "@/components/dash/StaffAdmin";
import { AppSettingsAdmin } from "@/components/dash/AppSettingsAdmin";
import { AnnouncementAdmin } from "@/components/dash/AnnouncementAdmin";
import { HomeAdsAdmin } from "@/components/dash/HomeAdsAdmin";
import { NewsAdmin } from "@/components/dash/NewsAdmin";
import { AppStats } from "@/components/dash/AppStats";
import { AiControl } from "@/components/dash/AiControl";
import { SharedHousingAdmin } from "@/components/dash/SharedHousingAdmin";
import { WantedAdmin } from "@/components/dash/WantedAdmin";
import { AssignmentDocs } from "@/components/dash/AssignmentDocs";
import { PlanMoney } from "@/components/dash/PlanMoney";
import { SiteClosedAdmin } from "@/components/dash/SiteClosedAdmin";
import { WhatsappSettingsAdmin } from "@/components/dash/WhatsappSettingsAdmin";
import { WhatsappInbox } from "@/components/dash/WhatsappInbox";
import { SocialAutopostAdmin } from "@/components/dash/SocialAutopostAdmin";
import { ValunivoAdmin } from "@/components/dash/ValunivoAdmin";
import { AssistantSettingsAdmin } from "@/components/dash/AssistantSettingsAdmin";
import { LeadAlerts } from "@/components/dash/LeadAlerts";
import { AuditLog } from "@/components/dash/AuditLog";
import { SystemHealth } from "@/components/dash/SystemHealth";
import { DirectMessageButton } from "@/components/site/DirectMessageButton";
import { InvestmentsAdmin } from "@/components/dash/InvestmentsAdmin";
import { RoutingRules } from "@/components/dash/RoutingRules";
import { Reports as ReportsDashboard } from "@/components/dash/Reports";
import { IndustrialAdmin } from "@/components/dash/IndustrialAdmin";
import { AdminNotifications } from "@/components/dash/AdminNotifications";
import { ContentReportsAdmin } from "@/components/dash/ContentReportsAdmin";
import { PlansAdmin, AccountPlan } from "@/components/dash/PlansAdmin";
import { createBrokerAccount, deleteAccountAsAdmin, notifySearchEnginesSoon, setBrokerActive } from "@/lib/admin.functions";
import { ARABIC_DIGITS, latinDigit } from "@/lib/digits";
import { cleanPhone } from "@/lib/phone";
import { thumb } from "@/lib/images";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({ meta: [{ title: "لوحة الإدارة | فاليو عقار" }, { name: "robots", content: "noindex" }] }),
  component: AdminPage,
});

type Tab = "today" | "reports" | "ai" | "content_reports" | "review_alerts" | "alerts" | "brokers" | "staff" | "review" | "leads" | "plans" | "projects" | "industrial" | "malls" | "compounds" | "svc_requests" | "svc_providers" | "svc_plans" | "svc_reviews" | "referrals" | "app" | "announce" | "home_ads" | "closed" | "wa" | "audit" | "health" | "routing" | "investments" | "locations" | "accounts" | "wa_inbox" | "assistant" | "social" | "plan_money" | "news" | "app_stats" | "shared_units" | "shared_requests" | "shared_residents" | "wanted" | "valunivo" | "verify";
const ALL_TABS: Tab[] = ["today", "reports", "app_stats", "ai", "content_reports", "leads", "wanted", "wa_inbox", "review", "svc_requests", "review_alerts", "routing", "referrals", "locations", "projects", "investments", "malls", "compounds", "industrial", "svc_providers", "svc_plans", "svc_reviews", "shared_requests", "shared_units", "shared_residents", "brokers", "verify", "accounts", "staff", "plan_money", "plans", "assistant", "news", "announce", "home_ads", "closed", "wa", "social", "valunivo", "app", "health", "alerts", "audit"];

// Each section loads only what it shows, when it's opened — the panel used to pull every listing and every lead on open.
// All keys start with "admin-data", so one invalidate refreshes whatever is on screen.
const ADMIN_KEY = "admin-data";
const OWNER_EMBED = "*, owner:leads!properties_owner_lead_id_fkey(id, name, phone, phone_verified)";

function useAdminBrokers(enabled: boolean, isAdmin: boolean) {
  return useQuery({
    queryKey: [ADMIN_KEY, "brokers", isAdmin], enabled,
    queryFn: async () => {
      // Employees (release 38) don't get the admin's account list with contacts; the public columns are enough to assign.
      const r = isAdmin ? await supabase.rpc("admin_brokers")
        : await supabase.from("brokers").select(PUBLIC_BROKER_COLS).eq("is_active", true).order("name").then((x) => ({ ...x, data: x.data as unknown as AdminBroker[] | null }));
      if (r.error) throw r.error;
      // Accounts deleted from the admin but kept for money records (release 31) leave every list.
      return (r.data ?? []).filter((x) => !x.deleted_at);
    },
  });
}

function usePlans(enabled: boolean) {
  return useQuery({
    queryKey: [ADMIN_KEY, "plans"], enabled,
    queryFn: async () => { const r = await supabase.from("plans").select("*").order("audience").order("sort_order"); if (r.error) throw r.error; return r.data; },
  });
}

/** Listings for one admin section: review (by status, "" = all), or one category's units. */
function useAdminProperties(scope: { status: string } | { category: "mall" | "industrial" }) {
  return useQuery({
    queryKey: [ADMIN_KEY, "properties", scope],
    queryFn: () => fetchAll((a, b) => {
      let q = supabase.from("properties").select(OWNER_EMBED);
      if ("category" in scope) q = q.eq("category", scope.category);
      else if (scope.status) q = q.eq("review_status", scope.status as PropertyRow["review_status"]);
      return q.order("updated_at", { ascending: false }).order("id").range(a, b);
    }),
  });
}

/** Cheap counts for the section labels (head requests: no rows travel). */
function useCount(key: string, enabled: boolean, run: () => PromiseLike<{ count: number | null }>) {
  return useQuery({ queryKey: [ADMIN_KEY, "count", key], enabled, queryFn: async () => (await run()).count ?? 0 }).data ?? 0;
}

function AdminPage() {
  const { me, loading } = useMe();
  // Notifications can open a section directly (e.g. /admin?tab=locations); the open section stays in the address,
  // so a refresh comes back to it. With none, the panel opens on «المطلوب النهارده».
  const [rawTab, setRawTab] = useState<Tab>(() => {
    const t = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("tab");
    return t && (ALL_TABS as string[]).includes(t) ? (t as Tab) : "today";
  });
  const setTab = (t: Tab) => {
    setRawTab(t);
    const u = new URL(window.location.href); u.searchParams.set("tab", t); window.history.replaceState(window.history.state, "", u);
  };
  // The admin sees everything; an employee only the sections granted in «فريق فاليو عقار» (release 38).
  const perms = me?.perms;
  const allowed = !!me?.isAdmin || (!!me?.isStaff && hasAny(perms));
  // «فريق فاليو عقار» and the social auto-post switch are the admin's alone; «المطلوب النهارده» only counts what you may open.
  const visible = (id: Tab) => (id === "today" ? allowed : id === "staff" || id === "social" || id === "valunivo" ? !!me?.isAdmin : can(perms, id === "wanted" ? "leads" : id === "plan_money" ? "plans" : id.startsWith("shared_") ? "shared" : id === "app_stats" ? "reports" : id === "verify" ? "verification" : id));
  // A section that isn't granted opens the first one that is.
  const tab: Tab = visible(rawTab) ? rawTab : (ALL_TABS.find(visible) ?? rawTab);
  const qc = useQueryClient();
  const reload = () => { void qc.invalidateQueries({ queryKey: [ADMIN_KEY] }); };
  // Full account rows (status, contacts) for the admin and employees holding «الحسابات والشركات». Small: always loaded.
  const brokersQ = useAdminBrokers(allowed, !!me?.isAdmin || can(perms, "brokers"));
  const plansQ = usePlans(allowed && (tab === "brokers" || tab === "plans"));
  const pendingPlaces = useCount("locations", allowed && can(perms, "locations"), () => supabase.from("locations").select("id", { count: "exact", head: true }).eq("status", "pending"));
  // Account verification requests waiting (release 82); 0 on a database without the table.
  const pendingVerify = useCount("verify", allowed && can(perms, "verification"), () => supabase.from("account_verifications").select("id", { count: "exact", head: true }).eq("status", "pending").then((r) => ({ count: r.error ? 0 : r.count })));
  const pending = useCount("review", allowed && can(perms, "review"), () => supabase.from("properties").select("id", { count: "exact", head: true }).eq("review_status", "pending"));
  if (loading) return <DashShell title="لوحة الإدارة"><div className="h-40 animate-pulse rounded-2xl bg-muted" /></DashShell>;
  if (!allowed) return <DashShell title="لوحة الإدارة"><p className="rounded-2xl border bg-card p-6 text-sm">{me?.isStaff ? "لسه مافيش أقسام متاحة ليك. اطلب من الأدمن يحددلك صلاحياتك." : "ليست لديك صلاحية الوصول."} <Link to="/dashboard" className="font-bold text-primary underline">لوحتي</Link></p></DashShell>;
  const viewOnly = tab !== "today" && !me?.isAdmin && !can(perms, tab === "wanted" ? "leads" : tab === "verify" ? "verification" : tab, "edit");
  const brokers = brokersQ.data;
  const pendingAccounts = brokers?.filter((b) => accountStatus(b) === "pending").length ?? 0;
  // Sections that need the account list wait for it; the rest load their own data.
  const needsBrokers: Tab[] = ["brokers", "review", "leads", "plans", "projects", "malls", "compounds", "industrial"];
  const ready = visible(tab) && (!needsBrokers.includes(tab) || (!!brokers && (!(tab === "brokers" || tab === "plans") || !!plansQ.data)));
  return (
    <DashShell title={me?.isAdmin ? "لوحة الإدارة" : "لوحة العمل"} isAdmin={!!me?.isAdmin} wide={tab === "brokers"}>
      {/* Sections grouped (UX review): pick a group, then a section inside it. */}
      {(() => {
        const labels: Record<Tab, string> = {
          today: "المطلوب النهارده", reports: "التقارير", ai: "محرك الذكاء", content_reports: "البلاغات", review_alerts: "تنبيهات المراجعة", alerts: "الإشعارات الإدارية", brokers: `الحسابات والشركات${pendingAccounts ? ` (${pendingAccounts})` : ""}`, staff: "فريق فاليو عقار", accounts: "كل الحسابات", verify: `طلبات التوثيق${pendingVerify ? ` (${pendingVerify})` : ""}`,
          wa_inbox: "محادثات الواتساب", assistant: "المساعد والزرار العايم", review: `كل العقارات${pending ? ` (${pending} للمراجعة)` : ""}`, leads: "طلبات العملاء", wanted: "صفحة المطلوب", routing: "قواعد التوزيع", plans: "إعدادات الباقات", plan_money: "المشتركين والتحصيل", app_stats: "أداء التطبيق", shared_requests: "طلبات السكن", shared_units: "إعلانات السكن", shared_residents: "الساكنين والإيجار", news: "شريط الأخبار", projects: "المشروعات", investments: "الفرص الاستثمارية",
          industrial: "الصناعي", malls: "المولات", compounds: "الكمبوندات", locations: `المناطق${pendingPlaces ? ` (${pendingPlaces})` : ""}`, svc_requests: "متابعة الشغل", svc_providers: "مقدمين الخدمة", svc_plans: "باقات الخدمات", svc_reviews: "التقييمات", referrals: "الإحالات بين الوسطاء", app: "التطبيق", announce: "رسالة التثبيت", home_ads: "إعلانات الرئيسية", closed: "غلق الموقع", wa: "رقم الواتساب العائم", social: "النشر على السوشيال", valunivo: "الربط مع VALUNIVO", audit: "سجل التدقيق", health: "الصيانة والنسخ الاحتياطي",
        };
        const groups: { id: string; label: string; tabs: Tab[] }[] = ([
          { id: "today", label: "المطلوب النهارده", tabs: ["today"] },
          { id: "reports", label: "التقارير والتنبيهات", tabs: ["reports", "app_stats", "ai", "content_reports", "alerts", "audit"] },
          { id: "customers", label: "العملاء", tabs: ["leads", "wanted", "wa_inbox", "review_alerts", "routing", "referrals"] },
          { id: "listings", label: `العقارات${pending + pendingPlaces ? ` (${pending + pendingPlaces})` : ""}`, tabs: ["review", "locations", "projects", "investments", "malls", "compounds", "industrial"] },
          { id: "services", label: "الخدمات", tabs: ["svc_requests", "svc_providers", "svc_plans", "svc_reviews"] },
          { id: "shared", label: "السكن المشترك", tabs: ["shared_requests", "shared_units", "shared_residents"] },
          { id: "accounts", label: `الحسابات${pendingAccounts + pendingVerify ? ` (${pendingAccounts + pendingVerify})` : ""}`, tabs: ["brokers", "verify", "accounts", "staff"] },
          { id: "plans", label: "الباقات", tabs: ["plan_money", "plans"] },
          { id: "settings", label: "الإعدادات", tabs: ["assistant", "news", "announce", "home_ads", "closed", "wa", "social", "valunivo", "app", "health"] },
        ] as { id: string; label: string; tabs: Tab[] }[]).map((g) => ({ ...g, tabs: g.tabs.filter(visible) })).filter((g) => g.tabs.length);
        const group = groups.find((g) => g.tabs.includes(tab)) ?? groups[0]!;
        return (
          <>
            <Tabs<string> value={group.id} onChange={(id) => setTab(groups.find((g) => g.id === id)!.tabs[0]!)} tabs={groups.map((g) => ({ id: g.id, label: g.label }))} />
            {group.tabs.length > 1 && (
              <div className="-mt-3 mb-5 flex flex-wrap gap-2">
                {group.tabs.map((id) => (
                  <button key={id} type="button" onClick={() => setTab(id)} aria-pressed={tab === id}
                    className={`h-10 rounded-full border px-4 text-sm font-bold transition ${tab === id ? "border-primary bg-primary text-primary-foreground" : "bg-card text-primary hover:border-teal"}`}>{labels[id]}</button>
                ))}
              </div>
            )}
          </>
        );
      })()}
      {viewOnly && visible(tab) && (
        <p className="mb-4 rounded-xl border border-teal/40 bg-teal-soft px-4 py-2 text-sm font-bold text-primary">👁️ القسم ده عندك «عرض بس»؛ أي تعديل محتاج صلاحية من الأدمن.</p>
      )}
      {!ready ? <div className="h-40 animate-pulse rounded-2xl bg-muted" /> : (
        // «يشوف بس»: every button and field inside is disabled (the database refuses the change anyway).
        <fieldset disabled={viewOnly} className="m-0 min-w-0 border-0 p-0">
          {tab === "today" && <AdminToday visible={visible} go={setTab} isAdmin={!!me?.isAdmin} pending={pending} pendingPlaces={pendingPlaces} pendingAccounts={pendingAccounts} />}
          {tab === "reports" && <ReportsDashboard scope={{ seeAll: true, isAdmin: !!me?.isAdmin, companyId: null }} />}
          {tab === "content_reports" && <ContentReportsAdmin />}
          {tab === "alerts" && <AdminNotifications />}
          {tab === "staff" && <StaffAdmin />}
          {tab === "review_alerts" && <LeadAlerts />}
          {tab === "app" && <AppSettingsAdmin />}
          {tab === "announce" && <AnnouncementAdmin />}
          {tab === "home_ads" && <HomeAdsAdmin viewOnly={viewOnly} />}
          {tab === "news" && <NewsAdmin canEdit={!viewOnly} />}
          {tab === "app_stats" && <AppStats canEdit={!viewOnly} />}
          {tab === "ai" && <AiControl isAdmin={!!me?.isAdmin} />}
          {(tab === "shared_requests" || tab === "shared_units" || tab === "shared_residents") && <SharedHousingAdmin tab={tab} canEdit={!viewOnly} />}
          {tab === "wanted" && <WantedAdmin canEdit={!viewOnly} />}
          {tab === "plan_money" && <PlanMoney canEdit={!viewOnly} />}
          {tab === "closed" && <SiteClosedAdmin />}
          {tab === "wa" && <WhatsappSettingsAdmin />}
          {tab === "wa_inbox" && <WhatsappInbox />}
          {tab === "social" && <SocialAutopostAdmin />}
          {tab === "valunivo" && <ValunivoAdmin />}
          {tab === "assistant" && <AssistantSettingsAdmin />}
          {tab === "investments" && <InvestmentsAdmin isAdmin={can(perms, "investments", "edit")} />}
          {tab === "audit" && <AuditLog />}
          {tab === "health" && <SystemHealth />}
          {tab === "routing" && <RoutingRules />}
          {tab === "referrals" && <ReferralsAdmin />}
          {brokers && <>
            {tab === "brokers" && plansQ.data && <BrokersAdmin brokers={brokers} plans={plansQ.data} reload={reload} />}
            {tab === "review" && <ReviewAdmin brokers={brokers} reload={reload} />}
            {tab === "leads" && <LeadsAdmin brokers={brokers} />}
            {tab === "plans" && plansQ.data && <PlansAdmin plans={plansQ.data} reload={reload} canEdit={!viewOnly} />}
            {tab === "projects" && <ProjectsAdmin brokers={brokers} />}
            {tab === "malls" && <CategoryAdmin category="mall" brokers={brokers} reload={reload} />}
            {tab === "compounds" && <CompoundsAdmin brokers={brokers} />}
            {tab === "industrial" && <CategoryAdmin category="industrial" brokers={brokers} reload={reload} />}
          </>}
          {tab === "locations" && <LocationsAdmin />}
          {tab === "accounts" && <AccountsAdmin />}
          {tab === "verify" && <VerificationAdmin canEdit={!viewOnly} />}
          {(tab === "svc_requests" || tab === "svc_providers" || tab === "svc_plans" || tab === "svc_reviews") && <ServicesAdmin tab={tab} />}
        </fieldset>
      )}
    </DashShell>
  );
}

/** Malls / industrial: that category's units only (they used to filter the whole listings table in the browser). */
function CategoryAdmin({ category, brokers, reload }: { category: "mall" | "industrial"; brokers: AdminBroker[]; reload: () => void }) {
  const q = useAdminProperties({ category });
  if (!q.data) return <div className="h-40 animate-pulse rounded-2xl bg-muted" />;
  return category === "mall"
    ? <MallsAdmin properties={q.data} brokers={brokers} reload={reload} />
    : <IndustrialAdmin properties={q.data} brokers={brokers} reload={reload} />;
}

type AdminProperty = NonNullable<ReturnType<typeof useAdminProperties>["data"]>[number];

const ACCOUNT_STATUS = {
  pending: { label: "بانتظار المراجعة", cls: "bg-teal-soft text-primary" },
  approved: { label: "معتمد", cls: "bg-primary text-primary-foreground" },
  rejected: { label: "مرفوض", cls: "bg-destructive/10 text-destructive" },
  suspended: { label: "موقوف", cls: "bg-destructive text-primary-foreground" },
} as const;
type AccountStatus = keyof typeof ACCOUNT_STATUS;
function accountStatus(b: BrokerRow): AccountStatus {
  if (b.suspended_at) return "suspended";
  if (b.is_active) return "approved";
  return b.rejected_at ? "rejected" : "pending";
}

function BrokersAdmin({ brokers, plans, reload }: { brokers: BrokerRow[]; plans: PlanRow[]; reload: () => void }) {
  const toggle = useServerFn(setBrokerActive);
  const removeLogin = useServerFn(deleteAccountAsAdmin);
  const [showNew, setShowNew] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [teamOf, setTeamOf] = useState<string | null>(null);
  // edit / team open in a dialog (portalled outside the page fieldset), so carry its «view only» lock in
  const listRef = useRef<HTMLDivElement>(null);
  const viewOnly = () => !!listRef.current?.closest("fieldset:disabled");
  /** Deletes the whole account: its login first (if any), then the broker / company itself. */
  async function removeAccount(b: BrokerRow) {
    if (!confirm(`متأكد إنك عايز تمسح حساب «${b.name}»؟\nإعلاناته هتتمسح، واللي عليه عملاء أو صفقات هيفضل في السجلات بس.`)) return;
    if (!confirm("تأكيد أخير: الحذف نهائي ومش هيرجع.")) return;
    if (b.user_id) {
      const r = await removeLogin({ data: { userId: b.user_id } }).catch((e: Error) => ({ ok: false as const, error: e.message }));
      if (!r.ok) { toast.error(r.error); return; }
    }
    const { data, error } = await supabase.rpc("admin_delete_broker", { _id: b.id });
    if (error) { toast.error(error.code === "PGRST202" ? "حذف الحسابات محتاج تحديث قاعدة البيانات (إصدار 31)" : error.message); reload(); return; }
    toast.success(data === "hidden" ? "الحساب اتمسح من القوايم — اتساب في السجلات بس عشان عليه صفقات أو اتفاقيات" : "الحساب اتمسح");
    reload();
  }
  const [status, setStatus] = useState<AccountStatus | "">("");
  const [type, setType] = useState("");
  const team = useQuery({
    queryKey: ["admin-team-counts"],
    queryFn: async () => ((await dbx.from("company_members").select("company_id, is_active")).data ?? []),
  });
  const list = brokers.filter((b) => (!status || accountStatus(b) === status) && (!type || b.account_type === type));
  const activate = async (b: BrokerRow, active: boolean) => {
    const r = await toggle({ data: { brokerId: b.id, active } });
    if (!r.ok) toast.error(r.error); else { toast.success(active ? "تم اعتماد الحساب" : "تم إيقاف الحساب"); reload(); }
  };
  return (
    <div className="space-y-3">
      <button onClick={() => setShowNew(!showNew)} className={btnPrimary}>{showNew ? "إغلاق" : "إضافة حساب"}</button>
      {showNew && <NewBroker onDone={() => { setShowNew(false); reload(); }} />}
      <div className="flex flex-wrap gap-2">
        <select aria-label="الحالة" className={cn(inputCls, "w-48")} value={status} onChange={(e) => setStatus(e.target.value as AccountStatus | "")}>
          <option value="">كل الحالات</option>{Object.entries(ACCOUNT_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        <select aria-label="نوع الحساب" className={cn(inputCls, "w-48")} value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">كل الأنواع</option>{Object.entries(ACCOUNT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      {list.length === 0 && <p className="rounded-2xl border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">لا توجد حسابات.</p>}
      {/* 4 cards per row on a PC (3 laptop, 2 tablet, 1 phone); every card the same size, rows equal. */}
      <div ref={listRef} className="grid auto-rows-fr gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {list.map((b) => {
        const st = accountStatus(b);
        const members = (team.data ?? []).filter((m) => m.company_id === b.id);
        return (
          <div key={b.id} className="flex min-w-0 flex-col">
          <div className="@container flex flex-1 flex-col gap-4 rounded-3xl border bg-card p-4 shadow-sm">
            {/* Who: round logo, name, status + type, contacts (the approved mockup) */}
            <div className="flex min-w-0 items-center gap-4">
              <Avatar name={b.name} url={b.photo_url} size="size-16 rounded-full!" />
              <div className="min-w-0 flex-1 space-y-2">
                <p className="truncate text-xl font-extrabold text-foreground">{b.name} {b.is_demo && <span className="text-xs font-bold text-muted-foreground">(تجريبي)</span>}</p>
                <div className="flex flex-wrap gap-2">
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold ${ACCOUNT_STATUS[st].cls}`}>{st === "approved" && <BadgeCheck className="size-4 fill-white text-primary" />}{ACCOUNT_STATUS[st].label}</span>
                  <span className={`inline-block rounded-full px-3 py-1 text-sm font-bold ${["developer", "company"].includes(b.account_type) ? "bg-teal text-primary" : "bg-secondary text-primary"}`}>{ACCOUNT_LABEL[b.account_type] ?? b.account_type}</span>
                  {members.length > 0 && <span className="inline-block rounded-full bg-secondary px-3 py-1 text-sm font-bold text-primary">الفريق: {members.filter((m) => m.is_active).length}</span>}
                </div>
                {b.phone && <p className="flex items-center gap-2 text-base text-muted-foreground"><Phone className="size-4 shrink-0" /><span dir="ltr">+{b.phone.replace(/^\+/, "")}</span></p>}
                {b.email && <p className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground"><Mail className="size-4 shrink-0" /><span className="truncate" dir="ltr">{b.email}</span></p>}
                {(b.contact_person || b.commercial_register || b.address) && (
                  <p className="text-xs text-muted-foreground">{[b.contact_person ? `المسؤول: ${b.contact_person}` : null, b.commercial_register ? `س.ت: ${b.commercial_register}` : null, b.address].filter(Boolean).join(" · ")}</p>
                )}
                {!b.phone && !b.email && !b.user_id && <p className="text-xs text-muted-foreground">بدون حساب دخول</p>}
                {st === "rejected" && b.review_note && <p className="text-xs text-destructive">سبب الرفض: {b.review_note}</p>}
                {b.show_contact && !b.phone && !b.whatsapp && <p className="text-xs font-bold text-destructive">⚠️ التواصل ظاهر بس مفيش رقم متسجّل، فمش هيظهر رقم للعملاء. دوس «تعديل» واكتب الموبايل أو الواتساب.</p>}
              </div>
            </div>
            {/* Welcome message on WhatsApp */}
            {st === "approved" && (b.whatsapp || b.phone) && !b.is_demo && (
              <a href={waLink(b.whatsapp || b.phone, welcomeMessage(b.name, b.account_type))} target="_blank" rel="noreferrer"
                className="flex items-center gap-2 rounded-2xl border border-teal/60 bg-teal-soft/50 px-3 py-3 transition hover:bg-teal-soft">
                <WhatsAppMark className="size-6 shrink-0 text-[#25D366]" />
                <span className="flex-1 text-[13px] font-extrabold leading-snug text-foreground @[26rem]:text-sm">ابعت رسالة الترحيب على واتساب</span>
                <span className="flex shrink-0 items-center gap-1 text-sm font-bold text-teal"><Mail className="hidden size-4 @[26rem]:block" />إرسال<ArrowLeft className="size-4" /></span>
              </a>
            )}
            {st === "approved" && !b.is_demo && <AccountPlan b={b} plans={plans} reload={reload} />}
            {/* Actions at the bottom: narrow card = equal tiles two per row; wide card = the mockup's two rows */}
            <div className="mt-auto grid grid-cols-2 gap-2 @[26rem]:flex @[26rem]:flex-col">
              <div className="contents @[26rem]:flex @[26rem]:gap-2">
                {!b.is_demo && <DirectMessageButton brokerId={b.id} className={tile()}><MessageCircle className="size-4" />راسل</DirectMessageButton>}
                {st === "approved" && (
                  <button className={tile(b.show_contact)} title="رقم التليفون والواتساب والإيميل يظهروا للعملاء (حسب الاتفاقية)" onClick={async () => {
                    const { error } = await supabase.from("brokers").update({ show_contact: !b.show_contact }).eq("id", b.id);
                    if (error) toast.error(error.message); else { toast.success(b.show_contact ? "بيانات التواصل اتخفت عن العملاء" : "بيانات التواصل بقت ظاهرة للعملاء"); reload(); }
                  }}>{b.show_contact ? <><Eye className="size-4" />التواصل ظاهر</> : <><EyeOff className="size-4" />التواصل مخفي</>}</button>
                )}
                {st === "approved" ? (
                  <button className={tile()} onClick={() => activate(b, false)}><CirclePause className="size-4" />إيقاف</button>
                ) : (
                  <button className={tile(true)} onClick={() => activate(b, true)}><Check className="size-4" />{st === "suspended" ? "إعادة تفعيل" : "اعتماد"}</button>
                )}
                {st === "pending" && (
                  <button className={tile()} onClick={async () => {
                    const note = prompt("سبب الرفض (هيظهر لصاحب الطلب):"); if (note === null) return;
                    const { error } = await supabase.from("brokers").update({ rejected_at: new Date().toISOString(), review_note: note.trim().slice(0, 500) || null }).eq("id", b.id);
                    if (error) toast.error(error.message); else { toast.success("تم رفض الطلب"); reload(); }
                  }}><X className="size-4" />رفض</button>
                )}
              </div>
              <div className="contents @[26rem]:flex @[26rem]:gap-2">
                <button className={cn(tile(), "border-destructive/70 text-destructive hover:bg-destructive/5")} onClick={() => removeAccount(b)}><Trash2 className="size-4" />حذف الحساب</button>
                <button className={tile(editing === b.id)} onClick={() => setEditing(editing === b.id ? null : b.id)}><Pencil className="size-4" />تعديل</button>
                {["office", "company", "developer"].includes(b.account_type) && (
                  <button className={tile(teamOf === b.id)} aria-expanded={teamOf === b.id} onClick={() => setTeamOf(teamOf === b.id ? null : b.id)}><Users className="size-4" />الفريق ومين يستلم</button>
                )}
              </div>
            </div>
          </div>
          </div>
        );
      })}
      </div>
      {/* edit / team open over the page, so the cards keep one size */}
      {(() => { const b = list.find((x) => x.id === editing); return (
        <Dialog open={!!b} onOpenChange={(o) => { if (!o) setEditing(null); }}>
          <DialogContent dir="rtl" className="max-h-[90vh] max-w-3xl overflow-y-auto text-right">
            <DialogTitle className="pr-8 leading-snug text-primary">تعديل «{b?.name}»</DialogTitle><DialogDescription className="sr-only">بيانات الحساب</DialogDescription>
            {b && <fieldset disabled={viewOnly()} className="m-0 min-w-0 border-0 p-0"><BrokerEdit b={b} onDone={() => { setEditing(null); reload(); }} /></fieldset>}
          </DialogContent>
        </Dialog>); })()}
      {(() => { const b = list.find((x) => x.id === teamOf); return (
        <Dialog open={!!b} onOpenChange={(o) => { if (!o) setTeamOf(null); }}>
          <DialogContent dir="rtl" className="max-h-[90vh] max-w-3xl overflow-y-auto text-right">
            <DialogTitle className="pr-8 leading-snug text-primary">فريق «{b?.name}»</DialogTitle><DialogDescription className="sr-only">الفريق ومين يستلم الرسايل</DialogDescription>
            {b && <fieldset disabled={viewOnly()} className="m-0 min-w-0 space-y-5 border-0 p-0"><CompanyTeam companyId={b.id} /><div><h3 className="mb-2 font-extrabold text-primary">مين يستلم الرسايل</h3><MessageRouting companyId={b.id} /></div></fieldset>}
          </DialogContent>
        </Dialog>); })()}
    </div>
  );
}

/** An action tile on the account cards (label width + an equal share of its row); `on` marks the open / switched-on one. */
const tile = (on = false) => cn("inline-flex h-12 min-w-0 flex-auto items-center justify-center gap-1.5 rounded-xl border-2 px-1.5 text-center text-[13px] font-bold leading-tight @[26rem]:whitespace-nowrap @[26rem]:px-2 transition active:scale-[0.98] disabled:opacity-60",
  on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground hover:bg-secondary");

/** The account's logo / photo (shown wherever the account appears). Optional: without it the account shows its initial. */
function LogoPicker({ name, url, onChange }: { name: string; url: string | null; onChange: (url: string | null) => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
      <Avatar name={name.trim() || "؟"} url={url} size="size-16" />
      <label className={`${btnOutline} cursor-pointer`}>
        {busy ? "بيترفع…" : url ? "تغيير اللوجو" : "رفع اللوجو / صورة الحساب"}
        <input type="file" accept="image/*" className="hidden" disabled={busy} onChange={async (e) => {
          const file = e.target.files?.[0]; e.target.value = ""; if (!file) return;
          setBusy(true);
          try { onChange(await uploadImage(file)); } catch (err) { toast.error((err as Error).message); }
          setBusy(false);
        }} />
      </label>
      {url && !busy && <button type="button" onClick={() => onChange(null)} className="text-sm font-bold text-destructive hover:underline">شيل الصورة</button>}
      <span className="text-xs text-muted-foreground">اختياري — بيظهر مكان أول حرف من الاسم.</span>
    </div>
  );
}

/** Admin corrects an account's details (name, type, contact details, register, logo). */
function BrokerEdit({ b, onDone }: { b: BrokerRow; onDone: () => void }) {
  const [f, setF] = useState({ name: b.name, account_type: b.account_type, phone: b.phone ? "+" + b.phone : "", whatsapp: b.whatsapp ? "+" + b.whatsapp : "", email: b.email ?? "", contact_person: b.contact_person ?? "", address: b.address ?? "", commercial_register: b.commercial_register ?? "" });
  const [photo, setPhoto] = useState<string | null>(b.photo_url ?? null);
  const [busy, setBusy] = useState(false);
  // Stored like the rest of the accounts: country code + number, digits only.
  const digits = (v: string) => { if (!v.trim()) return null; const c = cleanPhone(v); return c ? (c.startsWith("+") ? c.slice(1) : "20" + c.slice(1)) : undefined; };
  async function save() {
    const phone = digits(f.phone), whatsapp = digits(f.whatsapp);
    if (f.name.trim().length < 2) { toast.error("اكتب الاسم"); return; }
    if (phone === undefined || whatsapp === undefined) { toast.error("رقم الموبايل أو الواتساب مش صحيح"); return; }
    setBusy(true);
    const { error } = await supabase.from("brokers").update({ name: f.name.trim().slice(0, 120), photo_url: photo, account_type: f.account_type, phone, whatsapp, email: f.email.trim() || null, contact_person: f.contact_person.trim() || null, address: f.address.trim() || null, commercial_register: f.commercial_register.trim() || null }).eq("id", b.id);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("اتحفظت بيانات الحساب"); onDone();
  }
  const input = (k: keyof typeof f, label: string, ltr = false) => <Field label={label}><input dir={ltr ? "ltr" : undefined} className={inputCls} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></Field>;
  return (
    <div className="grid gap-2 rounded-2xl border bg-secondary/40 p-4 sm:grid-cols-2">
      <LogoPicker name={f.name} url={photo} onChange={setPhoto} />
      {input("name", "اسم الحساب")}
      <Field label="نوع الحساب"><select className={inputCls} value={f.account_type} onChange={(e) => setF({ ...f, account_type: e.target.value })}>{Object.entries(ACCOUNT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
      {input("phone", "الموبايل", true)}
      {input("whatsapp", "واتساب", true)}
      {input("email", "الإيميل", true)}
      {input("contact_person", "المسؤول")}
      {input("commercial_register", "السجل التجاري")}
      {input("address", "العنوان")}
      <div className="flex gap-2 sm:col-span-2"><button disabled={busy} onClick={save} className={btnPrimary}>{busy ? "..." : "حفظ"}</button><button onClick={onDone} className="h-11 px-4 text-sm font-bold text-muted-foreground">إلغاء</button></div>
    </div>
  );
}

function NewBroker({ onDone }: { onDone: () => void }) {
  const create = useServerFn(createBrokerAccount);
  const [f, setF] = useState({ name: "", accountType: "developer" as "individual" | "office" | "company" | "developer" | "owner", email: "", phone: "", specialty: "", password: "", mode: "phone" as "invite" | "password" | "phone", planId: "", areas: [] as string[], photoUrl: null as string | null });
  const byPhone = f.mode === "phone";
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (f.name.trim().length < 2) { toast.error("اكتب الاسم (حرفين على الأقل)"); return; }
    if ((byPhone || f.phone.trim()) && !cleanPhone(f.phone)) { toast.error("رقم الموبايل مش صحيح — اكتبه كده 01xxxxxxxxx"); return; }
    if (f.mode === "password" && f.password.length < 8) { toast.error("كلمة المرور لازم تكون 8 أحرف على الأقل"); return; }
    setBusy(true);
    try {
      const r = await create({ data: { ...f, email: byPhone ? f.email.trim() || undefined : f.email, planId: f.planId || undefined, photoUrl: f.photoUrl || undefined, password: f.mode === "password" ? f.password : undefined, phone: f.phone || undefined, specialty: f.specialty || undefined, redirectTo: `${window.location.origin}/reset-password` } });
      if (!r.ok) toast.error(r.error); else { toast.success(f.mode === "invite" ? "تم إرسال الدعوة للبريد" : byPhone ? "تم إنشاء الحساب — اعتمده، وبعدها يدخل برقمه بكود واتساب" : "تم إنشاء الحساب"); onDone(); }
    } catch (err) { toast.error((err as Error)?.message?.includes("غير مصرح") ? "مش مسموح لك تضيف حسابات" : "حصلت مشكلة في الحفظ، جرّب تاني"); }
    setBusy(false);
  }
  return (
    <form onSubmit={submit} className="grid gap-3 rounded-2xl border bg-card p-4 sm:grid-cols-2 md:p-6">
      <LogoPicker name={f.name} url={f.photoUrl} onChange={(photoUrl) => setF({ ...f, photoUrl })} />
      <Field label="نوع الحساب"><select className={inputCls} value={f.accountType} onChange={(e) => setF({ ...f, accountType: e.target.value as typeof f.accountType })}>{(["developer", "company", "office", "individual", "owner"] as const).map((k) => <option key={k} value={k}>{ACCOUNT_LABEL[k]}</option>)}</select></Field>
      <Field label={f.accountType === "developer" ? "اسم شركة التطوير" : f.accountType === "individual" ? "اسم الوسيط" : f.accountType === "owner" ? "اسم المالك" : "اسم الشركة / المكتب"}><input required className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={100} /></Field>
      <Field label="طريقة الدخول"><select className={inputCls} value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value as "invite" | "password" | "phone" })}><option value="phone">برقم الموبايل (كود واتساب)</option><option value="invite">إرسال دعوة بالبريد</option><option value="password">إيميل وكلمة مرور</option></select></Field>
      <Field label={byPhone ? "رقم الموبايل اللي هيدخل بيه" : "الهاتف"}><input required={byPhone} dir="ltr" inputMode="tel" placeholder="01xxxxxxxxx" className={inputCls} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} maxLength={20} /></Field>
      <Field label={byPhone ? "البريد الإلكتروني (اختياري)" : "البريد الإلكتروني"}><input required={!byPhone} type="email" dir="ltr" className={inputCls} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
      <Field label="التخصص"><input className={inputCls} value={f.specialty} onChange={(e) => setF({ ...f, specialty: e.target.value })} maxLength={120} /></Field>
      <p className="self-end pb-2 text-xs text-muted-foreground">الحساب بياخد أول شهر مجانًا على الباقة الوسطى أول ما يتعتمد، وبعدها تفعّل باقته من هنا.{f.accountType === "developer" && " بعد الاعتماد اضغط «الفريق ومين يستلم» تحت الحساب علشان تضيف فريقه."}</p>
      {f.mode === "password" && <Field label="كلمة المرور المؤقتة"><input dir="ltr" minLength={8} required className={inputCls} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>}
      <div className="sm:col-span-2"><AreaPicker small value={f.areas} onChange={(areas) => setF({ ...f, areas })} /></div>
      <button disabled={busy} className={`${btnPrimary} sm:col-span-2`}>{busy ? "..." : "حفظ"}</button>
    </form>
  );
}

const CATEGORY_LABEL: Record<string, string> = { "": "كل الأنواع", residential: "سكني وتجاري", mall: "وحدات المولات", industrial: "صناعي" };
const PAGE = 50;

/** «كل العقارات»: every listing, filtered by kind, review status, purpose, account and area, plus a search; each one editable. */
function ReviewAdmin({ brokers, reload }: { brokers: AdminBroker[]; reload: () => void }) {
  const [status, setStatus] = useState("pending");
  const [category, setCategory] = useState("");
  const [f, setF] = useState({ purpose: "", account: "", area: "", q: "" });
  const [shown, setShown] = useState(PAGE);
  const [locFor, setLocFor] = useState<string | null>(null);
  const [editing, setEditing] = useState<AdminProperty | null>(null);
  const q = useAdminProperties({ status });
  const pingEngines = useServerFn(notifySearchEnginesSoon);
  const brokerName = (id: string | null) => brokers.find((b) => b.id === id)?.name ?? "—";
  const active = brokers.filter((b) => b.is_active).map((b) => ({ id: b.id, name: b.name }));
  if (editing) {
    const done = () => { setEditing(null); reload(); };
    const owner = <OwnerPanel p={editing} brokers={brokers} onSaved={reload} />;
    if (editing.category === "mall") return <div className="space-y-3">{owner}<MallUnitForm brokers={active} initial={editing} onCancel={() => setEditing(null)} onDone={done} /></div>;
    if (editing.category === "industrial") return <div className="space-y-3">{owner}<IndustrialForm brokers={active} initial={editing} onCancel={() => setEditing(null)} onDone={done} /></div>;
    return <div className="space-y-3">{owner}<PropertyForm admin brokerId={editing.broker_id ?? ""} initial={editing} onCancel={() => setEditing(null)} onDone={done} /></div>;
  }
  const all = q.data ?? [];
  const needle = f.q.trim().replace(ARABIC_DIGITS, latinDigit).replace(/^va-?/i, "").toLowerCase();
  const list = all.filter((p) =>
    (!category || p.category === category)
    && (!f.purpose || p.status === f.purpose)
    && (!f.account || (f.account === "owners" ? !p.broker_id && !!p.owner_lead_id : p.broker_id === f.account))
    && (!f.area || p.area === f.area)
    && (!needle || [p.title, p.listing_no?.toString(), p.owner?.name, p.owner?.phone, brokerName(p.broker_id)].some((x) => x?.toLowerCase().includes(needle))));
  const areas = [...new Set(all.map((p) => p.area).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ar"));
  const accounts = [...new Set(all.map((p) => p.broker_id).filter((x): x is string => !!x))].map((id) => ({ id, name: brokerName(id) })).sort((a, b) => a.name.localeCompare(b.name, "ar"));
  const set = (patch: Partial<typeof f>) => { setF({ ...f, ...patch }); setShown(PAGE); };
  const upd = async (id: string, patch: TablesUpdate<"properties">, msg: string) => {
    const { error } = await supabase.from("properties").update(patch).eq("id", id);
    if (error) toast.error(error.message);
    else {
      toast.success(msg); reload();
      // A newly approved listing: Bing / Yandex hear about it right away (Google reads the sitemap).
      if (patch.review_status === "approved") void pingEngines().catch(() => {});
    }
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {Object.entries(CATEGORY_LABEL).map(([k, v]) => (
          <button key={k} type="button" aria-pressed={category === k} onClick={() => { setCategory(k); setShown(PAGE); }}
            className={`h-9 rounded-full border px-3 text-xs font-bold ${category === k ? "border-teal bg-teal text-accent-foreground" : "bg-card text-primary"}`}>{v}</button>
        ))}
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <input aria-label="بحث" className={inputCls} placeholder="بحث: العنوان، الكود، المالك، الرقم" value={f.q} onChange={(e) => set({ q: e.target.value })} />
        <select aria-label="الحالة" className={inputCls} value={status} onChange={(e) => { setStatus(e.target.value); setShown(PAGE); }}>
          <option value="">كل الحالات</option>{Object.entries(REVIEW).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        <select aria-label="الغرض" className={inputCls} value={f.purpose} onChange={(e) => set({ purpose: e.target.value })}>
          <option value="">بيع وإيجار ومصيف</option>{["بيع", "إيجار", "مصيف"].map((x) => <option key={x} value={x}>{x}</option>)}
        </select>
        <select aria-label="الحساب" className={inputCls} value={f.account} onChange={(e) => set({ account: e.target.value })}>
          <option value="">كل الحسابات</option><option value="owners">عروض الملاك (بدون وسيط)</option>{accounts.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        <select aria-label="المنطقة" className={inputCls} value={f.area} onChange={(e) => set({ area: e.target.value })}>
          <option value="">كل المناطق</option>{areas.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
      </div>
      {!q.data ? <div className="h-40 animate-pulse rounded-2xl bg-muted" /> : <p className="text-xs font-bold text-muted-foreground">{formatPrice(list.length)} عقار</p>}
      {q.data && list.length === 0 && <p className="rounded-2xl border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">{status === "pending" ? <>مفيش عقارات قيد المراجعة. <button className="font-bold text-primary underline" onClick={() => { setStatus(""); setShown(PAGE); }}>عرض كل الحالات</button></> : "لا توجد عقارات."}</p>}
      {list.slice(0, shown).map((p) => (
        <div key={p.id} className="rounded-2xl border bg-card">
        <div className="flex flex-col gap-3 p-3 md:flex-row md:items-center">
          <a href={p.images[0] || p.image_url || "/demo/p1.jpg"} target="_blank" rel="noreferrer" className="relative shrink-0">
            <img src={thumb(p.images[0] || p.image_url) || "/demo/p1.jpg"} alt="" loading="lazy" className="h-28 w-full rounded-xl object-cover md:h-20 md:w-28" />
            {p.images.length > 1 && <span className="absolute bottom-1 left-1 rounded-full bg-background/90 px-2 py-0.5 text-[10px] font-bold text-primary">{p.images.length} صور</span>}
          </a>
          <div className="min-w-0 flex-1">
            <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${REVIEW[p.review_status].cls}`}>{REVIEW[p.review_status].label}</span>
            {p.category !== "residential" && <span className="ms-1.5 rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-bold text-primary">{CATEGORY_LABEL[p.category] ?? p.category}</span>}
            {p.owner_lead_id && !p.broker_id && <span className="ms-1.5 rounded-full bg-primary px-2.5 py-0.5 text-[11px] font-bold text-primary-foreground">عرض مالك</span>}
            {p.is_assignment && <span className="ms-1.5 rounded-full bg-[#e76f51] px-2.5 py-0.5 text-[11px] font-bold text-white">تنازل{p.asg_doc_checked_at ? " · العقد متراجع" : ""}</span>}
            {p.listing_no != null && <span className="ms-1.5 text-[11px] font-bold text-muted-foreground" dir="ltr">VA-{p.listing_no}</span>}
            <p className="mt-1 truncate font-bold text-primary"><a href={`/properties/${p.id}`} target="_blank" rel="noreferrer" className="hover:underline">{p.title}</a></p>
            <p className="text-sm text-muted-foreground">{formatPrice(Number(p.price))} ج.م{PRICE_UNIT_LABEL[p.price_unit ?? ""] ?? ""} · {p.status} · {p.type} · {p.area === p.city ? p.city : `${p.area}، ${p.city}`} · {!p.broker_id && p.owner_lead_id ? "بدون وسيط" : brokerName(p.broker_id)}</p>
            {p.is_assignment && <p className="text-xs font-semibold text-[#e76f51]">{p.asg_developer ?? "—"} · عقد {p.asg_contract_price != null ? formatPrice(Number(p.asg_contract_price)) : "—"} · مدفوع {p.asg_paid != null ? formatPrice(Number(p.asg_paid)) : "—"} · باقي {p.asg_remaining != null ? formatPrice(Number(p.asg_remaining)) : "—"}{p.asg_months ? ` على ${p.asg_months} شهر` : ""}</p>}
            {(p.payment_method === "installment" || p.payment_method === "both") && <p className="text-xs font-semibold text-teal">{p.payment_method === "both" ? "كاش أو تقسيط" : "تقسيط"}{p.down_payment != null ? ` · مقدم ${formatPrice(Number(p.down_payment))}` : ""}{p.installment_years ? ` · ${p.installment_years} سنين` : ""}{p.monthly_installment != null ? ` · قسط ${formatPrice(Number(p.monthly_installment))}` : ""}</p>}
            {p.owner && (
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <span className="font-bold text-primary">المالك: {p.owner.name}</span>
                <a href={`tel:+${p.owner.phone}`} dir="ltr" className="font-semibold text-primary underline">+{p.owner.phone}</a>
                <a href={waLink(p.owner.phone, `مرحبًا ${p.owner.name}، معك فريق فاليو عقار بخصوص إعلانك: ${p.title}`)} target="_blank" rel="noreferrer" className="font-bold text-whatsapp">واتساب</a>
                <span className={`text-xs font-bold ${p.owner.phone_verified ? "text-teal" : "text-muted-foreground"}`}>{p.owner.phone_verified ? "✓ رقم مؤكَّد" : "رقم غير مؤكَّد"}</span>
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {p.review_status !== "approved" && <button className={btnPrimary} onClick={() => upd(p.id, { review_status: "approved", review_note: null }, "تم الاعتماد")}><Check className="size-4" />اعتماد</button>}
            {p.is_assignment && <AssignmentDocs propertyId={p.id} />}
            <AvailabilitySelect p={p} onChanged={reload} />
            <button className={btnOutline} onClick={() => setEditing(p)}><Pencil className="size-4" />تعديل</button>
            <DeleteButton kind="property" id={p.id} name={p.title} onDone={reload} />
            <button className={p.is_highlight ? btnPrimary : btnOutline} title={p.highlight_requested_at ? "الشركة طالبة ترشيحه" : "عرض بسعر مميز"} onClick={async () => {
              if (p.is_highlight) { await upd(p.id, { is_highlight: false }, "اتشال من العروض المميزة"); return; }
              const reason = prompt("ليه ده عرض بسعر مميز؟ (سطر واحد بيظهر للناس)", p.highlight_reason ?? ""); if (!reason?.trim()) return;
              const y = prompt("عائد سنوي تقريبي % (اختياري — سيبه فاضي لو مفيش)", p.highlight_yield?.toString() ?? "");
              await upd(p.id, { is_highlight: true, highlight_reason: reason.trim().slice(0, 160), highlight_yield: y && Number(y) > 0 ? Number(y) : null }, "اتضاف للعروض المميزة");
            }}>{p.is_highlight ? "★ سعر مميز" : p.highlight_requested_at ? "★ مطلوب ترشيحه" : "☆ سعر مميز"}</button>
            <button className={p.verified_at ? btnPrimary : btnOutline} title="فريق فاليو عقار عاين العقار على الطبيعة" onClick={async () => {
              if (p.verified_at) { if (confirm("تشيل علامة «متحقق منه»؟")) await upd(p.id, { verified_at: null }, "اتشالت علامة متحقق منه"); return; }
              const note = prompt("ملاحظة المعاينة (اختياري — بتظهر للناس، مثلاً: عاينه أحمد ومطابق للصور)", ""); if (note === null) return;
              await upd(p.id, { verified_at: new Date().toISOString(), verified_note: note.trim().slice(0, 160) || null }, "اتعلّم «متحقق منه»");
            }}>{p.verified_at ? "✓ متحقق منه" : "متحقق منه؟"}</button>
            {p.review_status !== "rejected" && <button className={btnOutline} onClick={() => { const note = prompt(p.review_status === "approved" ? "سبب الإخفاء (يظهر للوسيط)" : "سبب الرفض (يظهر للوسيط)"); if (note === null) return; upd(p.id, { review_status: "rejected", review_note: note.slice(0, 500) || null }, p.review_status === "approved" ? "تم إخفاء العقار" : "تم الرفض"); }}><X className="size-4" />{p.review_status === "approved" ? "إخفاء" : "رفض"}</button>}
            <button title="الموقع على الخريطة" onClick={() => setLocFor(locFor === p.id ? null : p.id)} className={`grid size-11 place-items-center rounded-xl border ${p.lat != null ? "text-teal" : "text-muted-foreground"}`} aria-label="الموقع على الخريطة">📍</button>
            <button aria-label="تمييز" className={`grid size-11 place-items-center rounded-xl border ${p.is_featured ? "bg-teal text-accent-foreground" : "text-primary"}`} onClick={() => upd(p.id, { is_featured: !p.is_featured }, p.is_featured ? "أُلغي التمييز" : "تم التمييز")}><Star className="size-4" /></button>
          </div>
        </div>
        {locFor === p.id && <LocationEditor id={p.id} initial={p.lat != null && p.lng != null ? { lat: p.lat, lng: p.lng } : null} onDone={() => { setLocFor(null); reload(); }} />}
        </div>
      ))}
      {list.length > shown && <button className={`${btnOutline} w-full`} onClick={() => setShown(shown + PAGE)}>عرض المزيد ({formatPrice(list.length - shown)})</button>}
    </div>
  );
}

/**
 * «صاحب العقار» above the edit form: the admin moves a listing to another account (or back to its private owner) and
 * corrects the private owner's name and phone; the account itself opens for editing right here.
 */
function OwnerPanel({ p, brokers, onSaved }: { p: AdminProperty; brokers: AdminBroker[]; onSaved: () => void }) {
  const { me } = useMe();
  const [account, setAccount] = useState(p.broker_id ?? "");
  const [owner, setOwner] = useState({ name: p.owner?.name ?? "", phone: p.owner?.phone ? "+" + p.owner.phone : "" });
  const [editAccount, setEditAccount] = useState(false);
  const [busy, setBusy] = useState(false);
  const current = brokers.find((b) => b.id === p.broker_id);
  async function save() {
    setBusy(true);
    try {
      if (p.owner_lead_id && p.owner) {
        const phone = cleanPhone(owner.phone);
        if (owner.name.trim().length < 2 || !phone) { toast.error("اكتب اسم المالك ورقم صحيح"); return; }
        const digits = phone.startsWith("+") ? phone.slice(1) : "20" + phone.slice(1);
        if (owner.name.trim() !== p.owner.name || digits !== p.owner.phone) {
          const { error } = await supabase.from("leads").update({ name: owner.name.trim().slice(0, 100), phone: digits }).eq("id", p.owner_lead_id);
          if (error) { toast.error(error.message); return; }
        }
      }
      if ((account || null) !== p.broker_id) {
        if (!account && !p.owner_lead_id) { toast.error("العقار ده مالوش مالك مسجّل — اختار حساب"); return; }
        const { error } = await supabase.from("properties").update({ broker_id: account || null }).eq("id", p.id);
        if (error) { toast.error(error.message); return; }
      }
      toast.success("اتحفظت بيانات صاحب العقار"); onSaved();
    } finally { setBusy(false); }
  }
  return (
    <div className="space-y-3 rounded-2xl border bg-card p-4">
      <p className="font-bold text-primary">صاحب العقار</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <Field label="الحساب اللي العقار تبعه">
          {/* Only the admin moves listings between accounts (the database keeps an employee's change out). */}
          <select className={inputCls} value={account} disabled={!me?.isAdmin} onChange={(e) => setAccount(e.target.value)}>
            {p.owner_lead_id ? <option value="">المالك نفسه (بدون وسيط)</option> : !p.broker_id && <option value="">—</option>}
            {brokers.filter((b) => b.is_active || b.id === p.broker_id).map((b) => <option key={b.id} value={b.id}>{b.name} · {ACCOUNT_LABEL[b.account_type] ?? b.account_type}</option>)}
          </select>
        </Field>
        {p.owner_lead_id && p.owner && <>
          <Field label="اسم المالك"><input className={inputCls} value={owner.name} onChange={(e) => setOwner({ ...owner, name: e.target.value })} maxLength={100} /></Field>
          <Field label="رقم المالك"><input dir="ltr" className={inputCls} value={owner.phone} onChange={(e) => setOwner({ ...owner, phone: e.target.value })} maxLength={20} /></Field>
        </>}
      </div>
      <div className="flex flex-wrap gap-2">
        <button disabled={busy} onClick={save} className={btnPrimary}>{busy ? "..." : "حفظ صاحب العقار"}</button>
        {current && me?.isAdmin && <button type="button" onClick={() => setEditAccount(!editAccount)} className={btnOutline}><Pencil className="size-4" />{editAccount ? "إغلاق" : `تعديل حساب «${current.name}»`}</button>}
      </div>
      {editAccount && current && <BrokerEdit b={current} onDone={() => { setEditAccount(false); onSaved(); }} />}
    </div>
  );
}

/** Admin sets or corrects a listing's map pin (owners can't search addresses, so they may pin roughly). */
function LocationEditor({ id, initial, onDone }: { id: string; initial: LatLng | null; onDone: () => void }) {
  const [loc, setLoc] = useState<LatLng | null>(initial);
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    const { error } = await supabase.from("properties").update({ lat: loc?.lat ?? null, lng: loc?.lng ?? null }).eq("id", id);
    setBusy(false);
    if (error) toast.error(error.message); else { toast.success(loc ? "اتحفظ الموقع" : "اتشال الموقع"); onDone(); }
  }
  return (
    <div className="space-y-2 border-t p-3">
      <MapPicker value={loc} onChange={setLoc} />
      <button disabled={busy} onClick={save} className={btnPrimary}>حفظ الموقع</button>
    </div>
  );
}

function LeadsAdmin({ brokers }: { brokers: AdminBroker[] }) {
  const [filter, setFilter] = useState<"unassigned" | "all">("unassigned");
  // Unassigned is the daily view: only those rows come down; «كل الطلبات» loads the rest when asked.
  const q = useQuery({
    queryKey: [ADMIN_KEY, "leads", filter],
    queryFn: () => fetchAll((a, b) => {
      let x = supabase.from("leads").select("*, properties!leads_property_id_fkey(title)");
      if (filter === "unassigned") x = x.is("assigned_broker_id", null);
      return x.order("created_at", { ascending: false }).order("id").range(a, b);
    }),
  });
  const [shown, setShown] = useState(PAGE);
  const list = q.data ?? [];
  const upd = async (id: string, patch: TablesUpdate<"leads">) => {
    const { error } = await supabase.from("leads").update(patch).eq("id", id);
    if (error) toast.error(error.message); else { toast.success("تم التحديث"); void q.refetch(); }
  };
  return (
    <div className="space-y-3">
      <select className={`${inputCls} w-auto`} value={filter} onChange={(e) => { setFilter(e.target.value as "unassigned" | "all"); setShown(PAGE); }}>
        <option value="unassigned">غير موزعة</option><option value="all">كل الطلبات</option>
      </select>
      {!q.data && <div className="h-40 animate-pulse rounded-2xl bg-muted" />}
      {q.data && list.length === 0 && <p className="rounded-2xl border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">لا توجد طلبات.</p>}
      <div className="grid gap-3 lg:grid-cols-2">
        {list.slice(0, shown).map((l) => (
          <div key={l.id} className="rounded-2xl border bg-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-bold text-primary"><Link to="/leads/$id" params={{ id: l.id }} className="hover:underline">{l.name}</Link> <span className="text-xs text-muted-foreground">· {leadKindLabel(l)} · {STAGES[l.stage]}</span></p>
                <p className="text-xs text-muted-foreground">{formatDate(l.created_at)}</p>
              </div>
              <a href={`tel:${l.phone}`} dir="ltr" className="inline-flex h-9 items-center gap-1 rounded-lg bg-secondary px-3 text-sm font-bold text-primary"><Phone className="size-3.5" />{l.phone}</a>
            </div>
            <p className="mt-2 text-sm text-foreground/80">{[l.properties?.title, l.property_type, l.area, l.budget ? `${formatPrice(Number(l.budget))} ج.م` : null].filter(Boolean).join(" · ")}</p>
            {l.details && <p className="mt-1 text-sm text-foreground/70">{l.details}</p>}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <select aria-label="إسناد لوسيط" className={inputCls} value={l.assigned_broker_id ?? ""} onChange={(e) => upd(l.id, { assigned_broker_id: e.target.value || null })}>
                <option value="">غير مُسند</option>{brokers.filter((b) => b.is_active).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <select aria-label="المرحلة" className={inputCls} value={l.stage} onChange={(e) => upd(l.id, { stage: e.target.value as NonNullable<TablesUpdate<"leads">["stage"]> })}>
                {Object.entries(STAGES).filter(([k]) => k === l.stage || !STAGES_WITH_DATA.includes(k)).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
          </div>
        ))}
      </div>
      {list.length > shown && <button className={`${btnOutline} w-full`} onClick={() => setShown(shown + PAGE)}>عرض المزيد ({formatPrice(list.length - shown)})</button>}
    </div>
  );
}

/** Item 32: ready welcome text for a newly approved company or broker, sent from the admin's own WhatsApp. */
function welcomeMessage(name: string, type: string) {
  const company = ["company", "developer", "office"].includes(type);
  return [
    `أهلاً ${name} 👋`,
    "حسابك على فاليو عقار اتفعّل ✓",
    "",
    "1) ادخل من هنا برقم موبايلك: https://valueaqar.com/auth",
    company ? "2) من «عقاراتي» ضيف عقاراتك واحد واحد، أو ارفعهم مرة واحدة من «رفع من Excel» (فيه نموذج جاهز)." : "2) من «عقاراتي» ضيف عقاراتك بالصور.",
    company ? "3) من تاب «الفريق» ضيف فريقك (مديرين ومبيعات) بأرقام موبايلاتهم." : "3) العملاء المهتمين هيوصلوك في «العملاء والطلبات» ومعاهم إشعار.",
    "",
    "أي سؤال إحنا معاك هنا على واتساب.",
  ].join("\n");
}

import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Star } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { dbx } from "@/lib/dbx";
import { REVIEW, formatPrice, isMarketer, ownerChoices, type BrokerRow } from "@/components/site/data";
import { projectCover } from "@/components/site/projects";
import { btnPrimary, btnOutline } from "@/components/site/ui";
import { useState } from "react";
import { FileSpreadsheet, CheckCheck, Pencil } from "lucide-react";
import { ProjectForm } from "@/components/dash/ProjectForm";
import { DeleteButton } from "@/components/dash/ManageActions";
import { ProjectsImport } from "@/components/dash/ProjectsImport";
import { ProjectUnits } from "@/components/dash/ProjectUnits";
import { CardBoard, BoardDetail, unitCounts, unitFigures, type BoardItem } from "@/components/dash/CardBoard";

/** Admin view of every project: approve hidden ones, hide with a note, or feature. */
export function ProjectsAdmin({ brokers }: { brokers: BrokerRow[] }) {
  const q = useQuery({
    queryKey: ["admin-projects"],
    queryFn: async () => {
      const { data, error } = await dbx.from("projects").select("*, project_units(status)").order("updated_at", { ascending: false });
      if (error) throw error; return data;
    },
  });
  const upd = async (id: string, patch: { review_status?: "approved" | "rejected"; review_note?: string | null; is_featured?: boolean }, msg: string) => {
    const { error } = await dbx.from("projects").update(patch).eq("id", id);
    if (error) toast.error(error.message); else { toast.success(msg); q.refetch(); }
  };
  const list = q.data ?? [];
  const [importing, setImporting] = useState(false);
  const [editing, setEditing] = useState<(typeof list)[number] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const developers = ownerChoices(brokers);
  if (editing) return <ProjectForm developerId={editing.developer_id} marketer={isMarketer(brokers.find((b) => b.id === editing.developer_id)?.account_type)} initial={editing} onCancel={() => setEditing(null)} onDone={() => { setEditing(null); q.refetch(); }} />;
  if (importing) return <ProjectsImport developers={developers} onCancel={() => setImporting(false)} onDone={() => { setImporting(false); q.refetch(); }} />;
  const importBtn = developers.length > 0 && <button onClick={() => setImporting(true)} className={btnOutline}><FileSpreadsheet className="size-4" />رفع كمبوندات من Excel</button>;
  const waiting = list.filter((p) => p.review_status === "pending");
  async function approveAll() {
    if (!confirm(`نشر ${waiting.length} مشروع مرة واحدة؟ هيظهروا كلهم على الموقع.`)) return;
    const { data, error } = await dbx.from("projects").update({ review_status: "approved", review_note: null }).eq("review_status", "pending").select("id");
    if (error) { toast.error(error.message); return; }
    toast.success(`اتنشر ${data?.length ?? 0} مشروع`); q.refetch();
  }
  const item = (p: (typeof list)[number]): BoardItem => {
    const dev = brokers.find((b) => b.id === p.developer_id);
    return {
      id: p.id, name: p.name, sub: `المطور: ${dev?.name ?? "—"}${p.area ? ` · ${p.area}` : ""}`, img: projectCover(p), at: p.updated_at, keys: [p.area, p.city, dev?.name],
      badges: [{ label: "مشروع" }, p.review_status === "approved" ? { label: "منشور", tone: "ok" } : { label: p.review_status === "rejected" ? "مخفي" : REVIEW[p.review_status].label, tone: "warn" },
        ...(p.is_featured ? [{ label: "مميز", tone: "ok" as const }] : [])],
      ...unitFigures(unitCounts(p.project_units.map((u) => u.status))),
    };
  };
  const opened = open ? list.find((p) => p.id === open) : undefined;
  if (opened) {
    const p = opened;
    return (
      <BoardDetail item={item(p)} onBack={() => setOpen(null)} actions={<>
        <Link to="/projects/$id" params={{ id: p.id }} className={btnOutline}>صفحة المشروع</Link>
        <button aria-label={p.is_featured ? "إلغاء التمييز" : "تمييز"} title={p.is_featured ? "إلغاء التمييز" : "تمييز"} onClick={() => upd(p.id, { is_featured: !p.is_featured }, p.is_featured ? "تم إلغاء التمييز" : "تم تمييز المشروع")} className={`grid size-11 place-items-center rounded-xl border ${p.is_featured ? "bg-teal text-accent-foreground" : "text-primary hover:bg-secondary"}`}><Star className="size-4" /></button>
        {p.review_status === "approved" ? (
          <button className={btnOutline} onClick={() => { const note = prompt("سبب الإخفاء (هيظهر لشركة التطوير):"); if (note === null) return; upd(p.id, { review_status: "rejected", review_note: note.trim().slice(0, 500) || null }, "تم إخفاء المشروع"); }}>إخفاء</button>
        ) : (
          <button className={btnPrimary} onClick={() => upd(p.id, { review_status: "approved", review_note: null }, "تم نشر المشروع")}>نشر</button>
        )}
        <button className={btnOutline} onClick={() => setEditing(p)}><Pencil className="size-4" />تعديل</button>
        <DeleteButton kind="project" id={p.id} name={p.name} extra={p.project_units.length ? `وحداته (${p.project_units.length}) هتتمسح معاه.` : undefined} onDone={() => { setOpen(null); void q.refetch(); }} />
      </>}>
        {p.review_note && <p className="text-xs text-destructive">{p.review_note}</p>}
        <ProjectUnits project={p} onBack={() => { setOpen(null); void q.refetch(); }} />
      </BoardDetail>
    );
  }
  return (
    <CardBoard title="المشروعات" count={`${formatPrice(list.length)} مشروع`} loading={q.isLoading} searchHint="دوّر على مشروع أو مطور" onOpen={setOpen} items={list.map(item)}
      empty="لا توجد مشروعات بعد. شركات التطوير المعتمدة تضيف مشروعاتها من لوحتها."
      actions={<>
        {importBtn}
        {waiting.length > 0 && <button onClick={approveAll} className={btnPrimary}><CheckCheck className="size-4" />انشر كل المستني ({waiting.length})</button>}
      </>}
    />
  );
}

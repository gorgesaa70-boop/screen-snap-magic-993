import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

type Group = { devices: number; views: number; saves: number; contacts: number; leads: number };
type Report = { running: false } | { running: true; name: string; started: string; b: Record<string, number>; groups: { A: Group; B: Group } };

/** Ready-made tests: what group B changes in the ranking weights (group A keeps the current ones). */
const PRESETS: { name: string; b: Record<string, number>; hint: string }[] = [
  { name: "الأحدث أهم", b: { fresh: 15, interest: 20 }, hint: "الوحدات الجديدة تطلع لفوق أكتر" },
  { name: "اهتمامات العميل أهم", b: { interest: 35, behavior: 15, quality: 5 }, hint: "ترتيب شخصي أقوى" },
  { name: "الأشهر والجودة أهم", b: { quality: 20, interest: 20 }, hint: "الوحدات الكاملة والمطلوبة تطلع لفوق" },
];

/** «تجربة الترتيب (A/B)» (release 67): admin starts / stops; admin and staff read the results. Hidden before the release. */
export function AbTestCard({ canEdit }: { canEdit: boolean }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["vaie-ab"],
    queryFn: async () => { const { data, error } = await supabase.rpc("vaie_ab_report"); return error ? null : (data as unknown as Report); },
  });
  const r = q.data;
  if (!r) return null;

  async function set(name: string | null, b?: Record<string, number>) {
    if (!name && !confirm("توقف التجربة؟ كل الزوار هيرجعوا للترتيب العادي.")) return;
    const { error } = await supabase.rpc("vaie_ab_set", { _name: name as string, _b: b ?? {} } /* null stops the test */);
    if (error) { toast.error(error.message); return; }
    toast.success(name ? "التجربة بدأت" : "التجربة وقفت");
    void qc.invalidateQueries({ queryKey: ["vaie-ab"] });
  }

  const rate = (n: number, d: number) => (d ? `${((100 * n) / d).toFixed(1)}%` : "—");
  return (
    <div className="rounded-2xl border bg-card p-4 lg:col-span-2">
      <p className="font-bold text-primary">تجربة الترتيب (A/B)</p>
      {!r.running ? (
        <>
          <p className="mt-1 text-xs text-muted-foreground">نص الزوار بيفضلوا على الترتيب الحالي (A)، والنص التاني بياخد ترتيب مختلف (B). وبعدها نقارن مين فتح وحفظ وتواصل أكتر. الزائر بيفضل في نفس المجموعة طول التجربة.</p>
          {canEdit ? (
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              {PRESETS.map((p) => (
                <button key={p.name} type="button" onClick={() => set(p.name, p.b)} className="rounded-xl border p-3 text-start hover:border-teal">
                  <span className="block text-sm font-bold text-primary">ابدأ: {p.name}</span>
                  <span className="block text-xs text-muted-foreground">{p.hint}</span>
                </button>
              ))}
            </div>
          ) : <p className="mt-2 text-sm text-muted-foreground">مفيش تجربة شغالة دلوقتي.</p>}
        </>
      ) : (
        <>
          <p className="mt-1 text-sm">شغالة: <b>{r.name}</b> · من {new Date(r.started).toLocaleDateString("ar-EG")}</p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-xs text-muted-foreground">
                <th className="p-2 text-start">المجموعة</th><th className="p-2">زوار</th><th className="p-2">فتح وحدات لكل زائر</th>
                <th className="p-2">حفظ</th><th className="p-2">تواصل</th><th className="p-2">ليدز</th><th className="p-2">نسبة الليدز</th>
              </tr></thead>
              <tbody>
                {(["A", "B"] as const).map((g) => {
                  const x = r.groups[g];
                  return (
                    <tr key={g} className="border-t text-center">
                      <td className="p-2 text-start font-bold">{g === "A" ? "A (الحالي)" : "B (التجربة)"}</td>
                      <td className="p-2">{x.devices}</td><td className="p-2">{x.devices ? (x.views / x.devices).toFixed(1) : "—"}</td>
                      <td className="p-2">{x.saves}</td><td className="p-2">{x.contacts}</td><td className="p-2">{x.leads}</td>
                      <td className="p-2 font-bold text-primary">{rate(x.leads, x.devices)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {Math.min(r.groups.A.devices, r.groups.B.devices) < 200 && (
            <p className="mt-2 text-xs text-muted-foreground">لسه بدري نحكم: محتاجين حوالي 200 زائر على الأقل في كل مجموعة.</p>
          )}
          {canEdit && <button type="button" onClick={() => set(null)} className="mt-3 h-9 rounded-full border px-4 text-sm font-bold text-destructive">وقّف التجربة</button>}
        </>
      )}
    </div>
  );
}

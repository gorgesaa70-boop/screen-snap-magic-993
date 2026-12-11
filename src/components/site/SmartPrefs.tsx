import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSessionUser } from "@/hooks/useAuth";

/**
 * «اقتراحات ذكية» (release 67): price drops of saved units, saved units back on offer, new developer units that fit.
 * At most one a day and four a week, never at night. Hidden until the database has the switch.
 */
export function SmartPrefs() {
  const { user } = useSessionUser();
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const uid = user?.id;
  useEffect(() => {
    if (!uid) return;
    void supabase.from("notification_preferences").select("smart_enabled").eq("user_id", uid).maybeSingle()
      .then(({ data, error }) => setOn(error ? null : data?.smart_enabled ?? true));
  }, [uid]);
  if (!user || on === null) return null;

  async function toggle() {
    if (!user) return;
    setBusy(true);
    const next = !on;
    const { error } = await supabase.from("notification_preferences").upsert({ user_id: user.id, smart_enabled: next });
    setBusy(false);
    if (error) { toast.error("ماتحفظش، جرّب تاني"); return; }
    setOn(next);
    toast.success(next ? "هنبلغك بالاقتراحات الذكية" : "مش هنبعتلك اقتراحات ذكية تاني");
  }

  return (
    <section className="mb-4 rounded-2xl border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2">
          <Sparkles className="mt-0.5 size-5 shrink-0 text-teal" />
          <div>
            <p className="font-bold text-primary">اقتراحات ذكية</p>
            <p className="text-xs text-muted-foreground">لو سعر عقار في مفضلتك نزل، أو وحدة حفظتها رجعت متاحة، أو نزلت وحدة جديدة تناسب اللي بتدور عليه. إشعار واحد في اليوم بالكتير، و4 في الأسبوع، ومفيش إشعارات بالليل.</p>
          </div>
        </div>
        <button type="button" role="switch" aria-checked={on} disabled={busy} onClick={toggle}
          className={`h-9 rounded-full px-4 text-sm font-bold ${on ? "bg-teal text-white" : "border text-primary"}`}>{on ? "شغالة" : "مقفولة"}</button>
      </div>
    </section>
  );
}

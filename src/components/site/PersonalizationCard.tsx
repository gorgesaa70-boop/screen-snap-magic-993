import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Sparkles } from "lucide-react";
import { t, useLang } from "@/lib/i18n";
import { personalizationOn, setPersonalization } from "@/lib/vaie";

/**
 * «خصّص تجربتي»: on = the site learns from what you open, save and search to suggest what suits you.
 * Off deletes what was recorded on this device (and the signed-in account) and stops recording.
 */
export function PersonalizationCard({ className = "" }: { className?: string }) {
  useLang();
  const [on, setOn] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setOn(personalizationOn()); }, []);
  async function flip() {
    const next = !on;
    if (!next && !window.confirm(t("هنمسح نشاطك المسجّل ومش هنسجّل تاني لحد ما تفتحها. متأكد؟"))) return;
    setBusy(true);
    try {
      await setPersonalization(next);
      setOn(next);
      toast.success(next ? t("التخصيص اشتغل") : t("التخصيص اتقفل ونشاطك اتمسح"));
    } catch {
      toast.error(t("حصلت مشكلة، جرّب تاني"));
    }
    setBusy(false);
  }
  return (
    <div className={`rounded-2xl border bg-card p-5 md:p-6 ${className}`}>
      <div className="flex items-start gap-3">
        <Sparkles className="mt-0.5 size-5 shrink-0 text-teal" />
        <div className="min-w-0 flex-1">
          <p className="font-extrabold text-primary">{t("خصّص تجربتي")}</p>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            {t("بنتعلم من العقارات اللي بتفتحها وتحفظها وتدور عليها عشان نرشّحلك المناسب. مش بنبيع البيانات دي ولا بنستخدمها في إعلانات جهات تانية، وبتتمسح بعد 90 يوم.")}
          </p>
        </div>
        <button type="button" role="switch" aria-checked={on} aria-label={t("خصّص تجربتي")} disabled={busy} onClick={flip}
          className={`relative h-7 w-12 shrink-0 rounded-full transition disabled:opacity-60 ${on ? "bg-teal" : "bg-muted-foreground/30"}`}>
          <span className={`absolute top-1 size-5 rounded-full bg-background shadow transition-all ${on ? "start-6" : "start-1"}`} />
        </button>
      </div>
    </div>
  );
}

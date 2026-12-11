import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { formatPrice } from "@/components/site/data";

type Funnel = {
  days: number; visitors: number; interested: number; leads: number; contacted: number; qualified: number;
  viewing: number; reservation: number; sale: number; intent: { high: number; medium: number; low: number; none: number };
};

/**
 * «من الزيارة للبيع» (release 66): site visitors → interested → leads → each stage reached, plus the leads by
 * buying intent. Admin and staff only (the database refuses everyone else; the card then stays hidden).
 */
export function VisitFunnel() {
  const [days, setDays] = useState(30);
  const q = useQuery({
    queryKey: ["vaie-funnel", days],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("vaie_funnel", { _days: days });
      if (error) return null;
      return data as unknown as Funnel;
    },
  });
  const f = q.data;
  if (!f) return null;
  const steps: [string, number][] = [
    ["زوار الموقع", f.visitors], ["مهتمين", f.interested], ["طلبوا تواصل (ليد)", f.leads], ["اتواصلنا", f.contacted],
    ["مؤهلين", f.qualified], ["معاينة", f.viewing], ["حجز", f.reservation], ["بيع", f.sale],
  ];
  const top = Math.max(1, ...steps.map(([, n]) => n));
  return (
    <div className="rounded-2xl border bg-card p-4 lg:col-span-2">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="font-bold text-primary">من الزيارة للبيع</p>
        <div className="flex gap-1" role="group" aria-label="الفترة">
          {[7, 30, 90].map((d) => (
            <button key={d} type="button" onClick={() => setDays(d)} aria-pressed={days === d}
              className={`h-8 rounded-full border px-3 text-xs font-bold ${days === d ? "border-primary bg-primary text-primary-foreground" : "text-primary"}`}>{d} يوم</button>
          ))}
        </div>
      </div>
      <ol className="space-y-1.5">
        {steps.map(([label, n], i) => {
          const prev = i > 0 ? steps[i - 1]![1] : 0;
          return (
            <li key={label} className="grid grid-cols-[8.5rem_1fr_4.5rem] items-center gap-2 text-xs">
              <span className="font-bold text-foreground/80">{label}</span>
              <span className="h-5 rounded-md bg-secondary"><span className="block h-5 rounded-md bg-teal" style={{ width: `${Math.max(n ? 2 : 0, (100 * n) / top)}%` }} /></span>
              <span className="text-end font-bold text-primary">{formatPrice(n)}{i > 0 && prev > 0 && n <= prev && <span className="ms-1 font-normal text-muted-foreground">{formatPrice(Math.round((100 * n) / prev))}٪</span>}</span>
            </li>
          );
        })}
      </ol>
      <p className="mt-3 text-xs text-muted-foreground">
        نية الليدز: <b className="text-destructive">عالية {f.intent.high}</b> · متوسطة {f.intent.medium} · قليلة {f.intent.low} · من غير نشاط على الموقع {f.intent.none}
      </p>
      <p className="mt-1 text-[11px] text-muted-foreground">«مهتمين» = حفظ أو قارن أو تواصل أو قعد دقيقة على عقار أو فتح 3 عقارات. الليد اللي اتقفل (اتلغى أو اتأجل) بيتحسب ليد بس. الليدز ممكن تكون أكتر من الزوار، لأن فيه ليدز بتيجي من واتساب أو Excel أو من زوار قبل ما التتبع يبدأ.</p>
    </div>
  );
}

import { Flame } from "lucide-react";

/** Buying intent on a lead (release 66): 0–100 from what the same visitor did on the site, with the reasons. */
export type LeadIntent = { intent_score?: number | null; intent_confidence?: string | null; intent_reasons?: unknown };

const CONF: Record<string, string> = { high: "ثقة عالية", medium: "ثقة متوسطة", low: "ثقة قليلة" };
export const intentLevel = (s: number) => (s >= 75 ? "high" : s >= 50 ? "medium" : "low");
const LEVEL: Record<string, { label: string; cls: string }> = {
  high: { label: "نية عالية", cls: "bg-destructive/10 text-destructive" },
  medium: { label: "نية متوسطة", cls: "bg-amber-500/15 text-amber-700 dark:text-amber-400" },
  low: { label: "نية قليلة", cls: "bg-muted text-muted-foreground" },
};
const reasonsOf = (l: LeadIntent) => (Array.isArray(l.intent_reasons) ? (l.intent_reasons as unknown[]).filter((x): x is string => typeof x === "string") : []);

/** Small pill: «نية عالية 82». Nothing when the lead has no score (no site activity, or switched off). */
export function IntentPill({ l }: { l: LeadIntent }) {
  if (l.intent_score == null) return null;
  const lv = LEVEL[intentLevel(l.intent_score)]!;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${lv.cls}`} title={reasonsOf(l).join("، ")}>
      <Flame className="size-3" />{lv.label} {l.intent_score}
    </span>
  );
}

/** The box on a lead card / page: score, confidence and the reasons, in plain words. */
export function IntentBox({ l }: { l: LeadIntent }) {
  if (l.intent_score == null) return null;
  const lv = LEVEL[intentLevel(l.intent_score)]!;
  const reasons = reasonsOf(l);
  return (
    <div className={`mt-3 rounded-xl px-3 py-2 text-xs ${lv.cls}`}>
      <p className="flex items-center gap-1.5 font-bold"><Flame className="size-3.5" />نية الشراء: {l.intent_score}/100 · {lv.label}{l.intent_confidence ? ` · ${CONF[l.intent_confidence] ?? ""}` : ""}</p>
      {reasons.length > 0 && <ul className="mt-1 list-disc space-y-0.5 ps-5 text-foreground/80">{reasons.slice(0, 5).map((r) => <li key={r}>{r}</li>)}</ul>}
      <p className="mt-1 text-[10px] opacity-80">من نشاط العميل على الموقع قبل وبعد ما طلب التواصل.</p>
    </div>
  );
}

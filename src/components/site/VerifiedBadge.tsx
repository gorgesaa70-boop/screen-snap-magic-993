import { BadgeCheck } from "lucide-react";
import { t } from "@/lib/i18n";

/** «موثّق ✓»: Value Aqar checked this account's ID or company papers (release 82). */
export function VerifiedBadge({ size = "sm", long = false, className = "" }: { size?: "xs" | "sm"; long?: boolean; className?: string }) {
  const text = long ? t("موثّق من فاليو عقار") : t("موثّق");
  return (
    <span title={t("فاليو عقار راجعت مستندات الهوية أو الشركة")}
      className={`inline-flex shrink-0 items-center gap-1 rounded-full bg-teal-soft font-bold text-primary ${size === "xs" ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-0.5 text-[11px]"} ${className}`}>
      <BadgeCheck className={size === "xs" ? "size-3" : "size-3.5"} aria-hidden="true" />{text}
    </span>
  );
}

import { MessageCircle, Phone } from "lucide-react";
import { t } from "@/lib/i18n";
import { trackCurrent } from "@/lib/vaie";
import { waLink } from "@/components/site/data";
import { ARABIC_DIGITS, latinDigit } from "@/lib/digits";

/** A saved number as people dial it: Egyptian mobiles as 01XXXXXXXXX (saved 20…/+20… too), others as +<digits>. */
function dialable(raw: string) {
  const d = raw.replace(ARABIC_DIGITS, latinDigit).replace(/\D/g, "").replace(/^00/, "");
  const eg = d.match(/^(?:20|0)?(1[0125]\d{8})$/);
  if (eg) return "0" + eg[1];
  return d ? (d.startsWith("0") ? d : "+" + d) : null;
}

/** The number customers can reach an account on: its phone, or its WhatsApp when no phone is saved. */
export const contactNumber = (c?: { phone?: string | null; whatsapp?: string | null } | null) => {
  const raw = c?.phone || c?.whatsapp;
  return raw ? dialable(raw) : null;
};

/** Below desktop a page's inquiry form (#unit-inquiry) sits under the units table — bring it into view when a unit is picked. */
export function pickScroll() {
  if (window.matchMedia("(max-width: 1023px)").matches)
    requestAnimationFrame(() => document.getElementById("unit-inquiry")?.scrollIntoView({ behavior: "smooth", block: "start" }));
}

/**
 * WhatsApp button for an account, plus the number and a call button when the database returned it
 * (an account the admin opened up). Without a number WhatsApp goes to Value Aqar's number (see waLink).
 */
export function ContactActions({ who, message, waLabel = "تواصل واتساب", className = "mt-4", onContact }: {
  who: { phone?: string | null; whatsapp?: string | null } | null | undefined;
  message: string;
  waLabel?: string;
  className?: string;
  /** Called when WhatsApp or call is pressed (listing statistics). */
  onContact?: (() => void) | undefined;
}) {
  const num = contactNumber(who);
  // Listing pages pass onContact (it records the contact); elsewhere it goes to the item on screen.
  const contacted = onContact ?? (() => trackCurrent("contact"));
  return (
    <div className={`space-y-2 ${className}`}>
      <a href={waLink(who?.whatsapp || who?.phone, message)} target="_blank" rel="noreferrer" onClick={contacted} className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-whatsapp text-sm font-bold text-primary-foreground hover:brightness-95"><MessageCircle className="size-4" />{t(waLabel)}</a>
      {num && (
        <a href={`tel:${num}`} onClick={contacted} className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-teal text-sm font-bold text-accent-foreground hover:brightness-95">
          <Phone className="size-4" />{t("اتصال")} <span dir="ltr">{num}</span>
        </a>
      )}
    </div>
  );
}

// Who is behind a project / compound / mall: the developer, and the real-estate office that markets it exclusively (release 79).
import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Building2 } from "lucide-react";
import { Avatar } from "@/components/site/ui";
import { isMarketer, type PublicBroker } from "@/components/site/data";
import { t } from "@/lib/i18n";

/** An office owner shows as «التسويق الحصري» under the developer's name (which needs no account); a developer shows as itself. */
export function OwnerCard({ owner, developerName, devLabel = "المطور", contact }: { owner: PublicBroker | null; developerName: string | null; devLabel?: string; contact?: ReactNode }) {
  const marketer = !!owner && isMarketer(owner.account_type);
  const devName = owner && !marketer ? owner.name : developerName;
  if (!owner && !devName) return null;
  return (
    <div className="space-y-3 rounded-2xl border bg-card p-5">
      {devName && (!owner || marketer) && (
        <div className="flex items-center gap-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-full bg-secondary"><Building2 className="size-6 text-teal" /></span>
          <div className="min-w-0"><p className="truncate font-bold text-primary">{devName}</p><span className="text-xs font-bold text-muted-foreground">{t(devLabel)}</span></div>
        </div>
      )}
      {owner && (
        <div className={`flex items-center gap-3 ${marketer && devName ? "border-t pt-3" : ""}`}>
          <Avatar name={owner.name} url={owner.photo_url} size="size-12" />
          <div className="min-w-0">
            <Link to="/brokers/$slug" params={{ slug: owner.slug }} className="block truncate font-bold text-primary hover:text-teal">{owner.name}</Link>
            <span className="text-xs font-bold text-muted-foreground">{t(marketer ? "التسويق الحصري" : devLabel)}</span>
          </div>
        </div>
      )}
      {contact}
    </div>
  );
}

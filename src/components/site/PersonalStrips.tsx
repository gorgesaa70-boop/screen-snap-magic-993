import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { PropertyCard, SectionHead } from "./Sections";
import { fetchSearchEverything } from "./search-everything";
import type { Property } from "./data";
import { t as tr, useLang } from "@/lib/i18n";
import { usePersonal } from "@/lib/vaie-personal";
import { markSource, type RecSource } from "@/lib/vaie";
import { continueExploring, popularIn, rankForYou } from "@/lib/vaie-rank";

/**
 * Home strips from the intelligence engine: «مختار ليك», «كمّل من حيث وقفت», «الأكثر طلبًا في منطقتك».
 * Only for visitors with enough activity and with «خصّص تجربتي» on; everyone else sees the home page as before.
 */
export function PersonalStrips() {
  useLang();
  const { pub, profile } = usePersonal();
  const all = useQuery({ queryKey: ["search-everything"], queryFn: fetchSearchEverything, enabled: !!profile });
  const strips = useMemo(() => {
    if (!profile || !all.data) return null;
    const ctx = { weights: pub.weights, popularity: pub.popular };
    const forYou = rankForYou(all.data, profile, ctx, 6);
    const again = continueExploring(all.data, profile, 6);
    const shown = new Set([...forYou.map((s) => s.p.id), ...again.map((p) => p.id)]);
    const pop = popularIn(all.data.filter((p) => !shown.has(p.id)), pub.popular, profile, 6);
    return { forYou, again, pop };
  }, [profile, all.data, pub]);
  if (!strips) return null;
  return (
    <>
      {strips.forYou.length >= 2 && (
        <Strip src="for_you" eyebrow={tr("على حسب اهتماماتك")} title={tr("مختار ليك")} items={strips.forYou.map((s) => ({ p: s.p, why: s.reasons }))} />
      )}
      {strips.again.length >= 1 && <Strip src="continue" eyebrow={tr("اللي فتحته قبل كده")} title={tr("كمّل من حيث وقفت")} items={strips.again.map((p) => ({ p }))} />}
      {strips.pop.items.length >= 3 && (
        <Strip src="popular" eyebrow={tr("آخر أسبوعين")} title={strips.pop.area ? `${tr("الأكثر طلبًا في")} ${tr(strips.pop.area)}` : tr("الأكثر طلبًا")} items={strips.pop.items.map((p) => ({ p }))} />
      )}
    </>
  );
}

function Strip({ src, eyebrow, title, items }: { src: RecSource; eyebrow: string; title: string; items: { p: Property; why?: string[] }[] }) {
  return (
    <section className="mx-auto max-w-7xl px-4 pt-12 md:px-6 md:pt-20">
      <SectionHead eyebrow={eyebrow} title={title} />
      <div className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0">
        {items.map(({ p, why }) => (
          <div key={p.id} onClickCapture={() => markSource([p.id, p.parentId], src)} className="flex w-[85%] shrink-0 snap-start flex-col gap-2 sm:w-[45%] md:w-auto">
            {why && why.length > 0 && (
              <p className="flex items-center gap-1.5 text-xs font-bold text-teal"><Sparkles className="size-3.5 shrink-0" />{why.map((w) => tr(w)).join(" · ")}</p>
            )}
            <PropertyCard p={p} />
          </div>
        ))}
      </div>
    </section>
  );
}

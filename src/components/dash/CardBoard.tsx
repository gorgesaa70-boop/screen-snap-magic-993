import { useState, type ReactNode } from "react";
import { ChevronLeft, LayoutGrid, List, Search, ArrowRight, Building2 } from "lucide-react";
import { formatPrice } from "@/components/site/data";
import { thumb } from "@/lib/images";
import { inputCls, btnOutline } from "@/components/site/ui";

/**
 * The admin sections' card design (after VALUNIVO's projects screen, no commissions): a header with the section's
 * name, its count and its add buttons; a search, «الأحدث / الاسم» and grid / list; a card per item (picture with
 * its kind and status, name, developer, three figures and a «sold» bar). Tapping a card opens it.
 */
export type Tone = "ok" | "warn" | "bad" | "plain";
export type BoardItem = {
  id: string;
  name: string;
  sub?: string | null | undefined;
  img?: string | null | undefined;
  badges?: { label: string; tone?: Tone | undefined }[];
  tiles: { label: string; value: string; tone?: Tone | undefined }[];
  /** e.g. sold out of all: «٣/٢٤ اتباع» */
  meter?: { done: number; total: number; label: string } | undefined;
  at?: string | null | undefined;
  /** extra words the search matches (code, city…) */
  keys?: (string | null | undefined)[];
};

const BADGE: Record<Tone, string> = {
  ok: "text-[oklch(0.85_0.12_172)]", warn: "text-amber-300", bad: "text-red-300", plain: "text-white",
};
const TILE: Record<Tone, string> = { ok: "text-teal", warn: "text-amber-700", bad: "text-destructive", plain: "text-primary" };

export function CardBoard({ title, count, actions, items, loading, empty, toolbar, onOpen, searchHint = "دوّر بالاسم" }: {
  title: string; count: string; actions?: ReactNode; items: BoardItem[]; loading?: boolean; empty: string;
  toolbar?: ReactNode; onOpen: (id: string) => void; searchHint?: string;
}) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"new" | "name">("new");
  const [grid, setGrid] = useState(true);
  const needle = q.trim().toLowerCase();
  const shown = items
    .filter((i) => !needle || [i.name, i.sub, ...(i.keys ?? [])].some((x) => x?.toLowerCase().includes(needle)))
    .sort((a, b) => sort === "name" ? a.name.localeCompare(b.name, "ar", { numeric: true }) : (b.at ?? "").localeCompare(a.at ?? ""));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl font-extrabold text-primary md:text-3xl">{title}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{loading ? "..." : count}</p>
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {toolbar}
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute start-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input aria-label="بحث" className={`${inputCls} rounded-full ps-10`} placeholder={searchHint} value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <Seg value={sort} onChange={setSort} options={[["new", "الأحدث"], ["name", "الاسم"]]} />
        <Seg value={grid ? "g" : "l"} onChange={(v) => setGrid(v === "g")} options={[["g", <LayoutGrid key="g" className="size-4" aria-label="كروت" />], ["l", <List key="l" className="size-4" aria-label="قايمة" />]]} />
      </div>
      {loading && <div className="h-48 animate-pulse rounded-2xl bg-muted" />}
      {!loading && shown.length === 0 && <p className="rounded-2xl border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">{q ? "مفيش نتايج بالبحث ده." : empty}</p>}
      {grid ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {shown.map((i) => (
            <button key={i.id} type="button" onClick={() => onOpen(i.id)} className="rounded-[20px] border bg-card p-2 text-start shadow-sm transition hover:border-teal hover:shadow-md">
              <Cover item={i} className="aspect-[1.6] w-full rounded-[14px]" />
              <div className="px-2 pb-1.5 pt-3">
                <p className="truncate font-extrabold text-primary">{i.name}</p>
                <p className="truncate text-xs text-muted-foreground">{i.sub || "—"}</p>
                <Tiles item={i} />
                <Meter item={i} />
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {shown.map((i) => (
            <button key={i.id} type="button" onClick={() => onOpen(i.id)} className="flex w-full items-center gap-3 rounded-[20px] border bg-card p-2 text-start shadow-sm transition hover:border-teal">
              <Cover item={i} className="size-20 shrink-0 rounded-xl" small />
              <div className="min-w-0 flex-1">
                <p className="truncate font-extrabold text-primary">{i.name}</p>
                <p className="truncate text-xs text-muted-foreground">{i.sub || "—"}</p>
                <p className="mt-1 truncate text-xs font-bold text-primary">{i.tiles.map((t) => `${t.label}: ${t.value}`).join("  ·  ")}</p>
                <Meter item={i} />
              </div>
              <ChevronLeft className="size-5 shrink-0 text-muted-foreground" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** The top of an opened item: back, its picture, name, sub line and figures; the item's own tools go under it. */
export function BoardDetail({ item, onBack, actions, children }: { item: BoardItem; onBack: () => void; actions?: ReactNode; children?: ReactNode }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-[20px] border bg-card p-3">
        <button type="button" onClick={onBack} className={btnOutline}><ArrowRight className="size-4" />رجوع</button>
        <Cover item={item} className="size-16 shrink-0 rounded-xl" small />
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-extrabold text-primary">{item.name}</p>
          <p className="truncate text-xs text-muted-foreground">{item.sub || "—"}</p>
          <p className="mt-0.5 text-xs font-bold text-primary">{item.tiles.map((t) => `${t.label} ${t.value}`).join(" · ")}</p>
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  );
}

/** A unit inside an opened mall / compound / project: its number big on the side, then its details and tools. */
export function UnitRow({ no, title, sub, status, children }: { no: string; title: string; sub?: string; status?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border bg-card p-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="grid h-14 min-w-[4.5rem] shrink-0 place-items-center rounded-xl bg-primary px-2 text-base font-extrabold text-primary-foreground" dir="ltr">{no}</span>
        <div className="min-w-0">
          <p className="truncate font-bold text-primary">{title}</p>
          {sub && <p className="truncate text-xs text-muted-foreground">{sub}</p>}
        </div>
        {status}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

/** «G5» when a unit's name is its number (short, no Arabic words); otherwise the listing code. */
export const unitNumber = (title: string, fallback: string) => {
  const t = title.trim();
  return t.length <= 15 && /^[A-Za-z0-9٠-٩][A-Za-z0-9٠-٩\-/. ]*$/.test(t) ? t : fallback;
};
export const byNumber = (a: string, b: string) => a.localeCompare(b, "ar", { numeric: true });
export const n = (v: number) => formatPrice(v);

function Cover({ item, className, small }: { item: BoardItem; className: string; small?: boolean }) {
  return (
    <span className={`relative block overflow-hidden bg-gradient-to-br from-primary to-[oklch(0.2_0.05_263)] ${className}`}>
      {item.img ? <img src={thumb(item.img) || item.img} alt="" loading="lazy" className="size-full object-cover" />
        : <Building2 className={`absolute bottom-2 end-2 text-white/20 ${small ? "size-10" : "size-24"}`} aria-hidden />}
      {!small && !!item.badges?.length && (
        <span className="absolute start-2.5 top-2.5 flex flex-wrap gap-1.5">
          {item.badges.map((b) => <span key={b.label} className={`rounded-full bg-slate-900/70 px-2.5 py-1 text-[11px] font-bold backdrop-blur ${BADGE[b.tone ?? "plain"]}`}>{b.label}</span>)}
        </span>
      )}
    </span>
  );
}

function Tiles({ item }: { item: BoardItem }) {
  return (
    <div className="mt-3 grid grid-cols-3 gap-2">
      {item.tiles.map((t) => (
        <span key={t.label} className="rounded-xl bg-secondary px-1 py-2 text-center">
          <b className={`block truncate text-base ${TILE[t.tone ?? "plain"]}`}>{t.value}</b>
          <span className="text-[11px] font-semibold text-muted-foreground">{t.label}</span>
        </span>
      ))}
    </div>
  );
}

function Meter({ item }: { item: BoardItem }) {
  const m = item.meter;
  if (!m) return null;
  return (
    <span className="mt-3 flex items-center gap-2 text-xs font-bold text-muted-foreground">
      {m.label}
      <span className="h-2 flex-1 overflow-hidden rounded-full bg-secondary"><span className="block h-full rounded-full bg-teal" style={{ width: `${m.total ? Math.round((m.done / m.total) * 100) : 0}%` }} /></span>
    </span>
  );
}

function Seg<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, ReactNode][] }) {
  return (
    <span className="inline-flex rounded-full border bg-card p-0.5">
      {options.map(([k, label]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)}
          className={`grid h-9 min-w-9 place-items-center rounded-full px-3 text-xs font-bold ${value === k ? "bg-primary text-primary-foreground" : "text-primary"}`}>{label}</button>
      ))}
    </span>
  );
}

/** available / reserved / sold out of a list of statuses (units: «unavailable» counts as neither). */
export function unitCounts(statuses: (string | null | undefined)[]) {
  let available = 0, reserved = 0, sold = 0;
  for (const s of statuses) {
    if (s === "reserved") reserved++;
    else if (s === "sold") sold++;
    else if (s !== "unavailable") available++;
  }
  return { total: statuses.length, available, reserved, sold };
}
/** The three figures + the bar every mall / compound / project card shows. */
export function unitFigures(c: ReturnType<typeof unitCounts>, totalLabel = "الوحدات"): Pick<BoardItem, "tiles" | "meter"> {
  return {
    tiles: [
      { label: totalLabel, value: n(c.total) },
      { label: "متاح", value: n(c.available), tone: "ok" },
      { label: "محجوز", value: n(c.reserved), tone: "warn" },
    ],
    meter: c.total ? { done: c.sold, total: c.total, label: `${n(c.sold)}/${n(c.total)} اتباع` } : undefined,
  };
}

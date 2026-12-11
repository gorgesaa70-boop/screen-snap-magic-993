/**
 * Smart search without AI: «عايز شقة في برج العرب 3 أوض بالتقسيط تحت 2 مليون» → filters the home search already
 * has. Everything runs in the browser (free, instant); only values from the platform's own lists are returned.
 * What isn't understood is listed (`unknown`) so the page can say so instead of guessing.
 */
import type { Filters } from "@/components/site/search";
import { normalizeArabic, parseAmount } from "@/lib/search-parse";

const TYPE_WORDS: [RegExp, string][] = [
  [/(شق[هة]|شقق)/, "شقة"], [/دوبلكس/, "دوبلكس"], [/(فيلا|فلل|فيلل)/, "فيلا"], [/(استوديو|ستوديو)/, "استوديو"],
  [/(شاليه|شاليهات)/, "شاليه"], [/(بنتهاوس|بنت هاوس)/, "بنتهاوس"], [/تاون ?هاوس/, "تاون هاوس"], [/توين ?هاوس/, "توين هاوس"],
  [/(ارض|اراضي|قطع[هة] ارض)/, "أرض"], [/(محل|محلات)/, "محل"], [/(مكتب|مكاتب)/, "مكتب"], [/(عياد[هة]|عيادات)/, "عيادة"],
  [/(صيدلي[هة])/, "صيدلية"], [/(مطعم|كافيه|كافي)/, "مطعم / كافيه"], [/عمار[هة]/, "عمارة"], [/(بيت|منزل)/, "بيت"],
];
const ORDINAL: Record<string, string> = { "1": "الأول", "2": "الثاني", "3": "الثالث", "4": "الرابع", "5": "الخامس", "6": "السادس", "7": "السابع", "8": "الثامن", "9": "التاسع" };
const ORDINAL_WORDS: Record<string, string> = { اول: "الأول", تاني: "الثاني", ثاني: "الثاني", تالت: "الثالث", ثالث: "الثالث", رابع: "الرابع", خامس: "الخامس", سادس: "السادس", سابع: "السابع", تامن: "الثامن", ثامن: "الثامن", تاسع: "التاسع" };

export type ParsedQuery = { filters: Partial<Filters>; understood: string[]; unknown: string[] };

/**
 * `cities` maps each city to its areas (data.ts CITIES), passed in so the parser stays pure and uses the
 * approved places of the moment.
 */
export function parseQuery(text: string, cities: Record<string, string[]>): ParsedQuery {
  const q = ` ${normalizeArabic(text).toLowerCase()} `;
  const f: Partial<Filters> = {};
  const understood: string[] = [];
  const unknown: string[] = [];

  // Purpose
  if (/(ايجار|للايجار|اجار|مؤجر|ايجاري|rent)/.test(q)) f.status = "إيجار";
  else if (/(مصيف|مصايف|صيفي|اجازه|اجازات)/.test(q)) f.status = "مصيف";
  else if (/(للبيع|شراء|اشتري|تمليك|بيع|تقسيط|كاش)/.test(q)) f.status = "بيع";
  if (f.status) understood.push(f.status);

  // Type (first one mentioned wins)
  let best: { at: number; type: string } | null = null;
  for (const [re, type] of TYPE_WORDS) {
    const m = q.match(re);
    if (m && m.index !== undefined && (!best || m.index < best.at)) best = { at: m.index, type };
  }
  if (best) { f.type = best.type; understood.push(best.type); }

  // City / area: «الحي التالت», «حي 3», «الحي الثالث», then any known area or city name.
  const hay = q.replace(/\s+/g, " ");
  const district = hay.match(/(?:ال)?حي\s*(?:ال)?(\d|[^\s]+)/);
  const area = district ? (ORDINAL[district[1]!] ?? ORDINAL_WORDS[district[1]!.replace(/^ال/, "")]) : undefined;
  if (area) {
    f.city = "برج العرب الجديدة"; f.area = `الحي ${area}`; understood.push(f.area);
  } else {
    outer: for (const [city, areas] of Object.entries(cities)) {
      for (const a of areas) if (a !== city && hay.includes(` ${normalizeArabic(a).toLowerCase()}`)) { f.city = city; f.area = a; understood.push(a); break outer; }
      const short = normalizeArabic(city).replace(/ الجديده$/, "").toLowerCase();
      if (hay.includes(` ${short}`)) { f.city = city; understood.push(city); break; }
    }
  }

  // Rooms: «3 غرف», «تلات اوض», «غرفتين»
  const WORDNUM: Record<string, number> = { واحده: 1, اتنين: 2, اثنين: 2, تلات: 3, ثلاث: 3, تلاته: 3, ثلاثه: 3, اربع: 4, اربعه: 4, خمس: 5, خمسه: 5 };
  const rm = hay.match(/(\d{1,2}|واحده|اتنين|اثنين|تلاته?|ثلاثه?|اربعه?|خمسه?)\s*(?:غرف|غرفه|اوض|اوضه|حجرات|rooms?)/);
  const rooms = rm ? (/^\d/.test(rm[1]!) ? Number(rm[1]) : WORDNUM[rm[1]!]) : /(غرفتين|اوضتين)/.test(hay) ? 2 : undefined;
  if (rooms && rooms > 0 && rooms < 20) { f.rooms = String(rooms); understood.push(`${rooms} غرف`); }

  // Payment
  if (/(تقسيط|بالتقسيط|اقساط|مقدم)/.test(hay)) { f.pay = "installment"; f.status = f.status ?? "بيع"; understood.push("تقسيط"); }

  // Finishing
  if (/(سوبر لوكس|سوبرلوكس)/.test(hay)) f.finishing = "super_lux";
  else if (/(نص تشطيب|نصف تشطيب|نص متشطب)/.test(hay)) f.finishing = "semi";
  else if (/(طوب احمر|عمدان|على المحار|علي المحارة?)/.test(hay)) f.finishing = "skeleton";
  else if (/(متشطب|تشطيب كامل|كامل التشطيب|استلام فوري متشطب)/.test(hay)) f.finishing = "full";
  if (f.finishing) understood.push("التشطيب");

  // Price: «تحت 2 مليون», «من 1 لـ 2 مليون», «في حدود 900 الف», «ب 3 مليون»
  const money = String.raw`(\d+(?:[.,]\d+)?)\s*(مليون|الف|k|m)?`;
  const between = hay.match(new RegExp(String.raw`من\s*${money}\s*(?:لـ?|الى|الي|ل|-)\s*${money}`));
  const unit = (n: string, u: string | undefined, fallback?: string) => parseAmount(`${n} ${u ?? fallback ?? ""}`);
  if (between) {
    const lo = unit(between[1]!, between[2], between[4]), hi = unit(between[3]!, between[4]);
    if (lo) f.min = String(lo);
    if (hi) f.max = String(hi);
  } else {
    const under = hay.match(new RegExp(String.raw`(?:تحت|اقل من|لحد|بحد اقصى|ميزانيه|ميزانيتي|في حدود|حوالي|ب)\s*${money}`));
    const over = hay.match(new RegExp(String.raw`(?:فوق|اكتر من|اكثر من|من)\s*${money}`));
    if (under && (under[2] || Number(under[1]) >= 1000)) {
      const v = unit(under[1]!, under[2]);
      if (v) f.max = String(/(في حدود|حوالي)/.test(under[0]) ? Math.round(v * 1.15) : v);
    }
    if (over && (over[2] || Number(over[1]) >= 1000)) { const v = unit(over[1]!, over[2]); if (v) f.min = String(v); }
  }
  if (f.min || f.max) understood.push("السعر");

  // Things the search can't filter on yet
  // Size: «150 متر» → 130–170; «فوق 200 متر» → 200 and up; «تحت 100 متر» → up to 100.
  const sz = hay.match(/(فوق|اكتر من|اكثر من|تحت|اقل من)?\s*(\d{2,5})\s*(?:متر|م2|م²)/);
  if (sz) {
    const v = Number(sz[2]);
    if (/فوق|اكتر|اكثر/.test(sz[1] ?? "")) f.minSize = String(v);
    else if (/تحت|اقل/.test(sz[1] ?? "")) f.maxSize = String(v);
    else { f.minSize = String(Math.round(v * 0.87)); f.maxSize = String(Math.round(v * 1.13)); }
    understood.push(`${v} متر`);
  }
  if (/(قريب|جنب|بجوار|قدام)/.test(hay)) unknown.push("القرب من الخدمات");
  if (/(بحري|قبلي|فيو|اطلاله|على البحر|علي البحر)/.test(hay)) unknown.push("الإطلالة");

  return { filters: f, understood, unknown };
}

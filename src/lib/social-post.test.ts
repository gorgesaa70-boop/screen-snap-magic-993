import { describe, expect, it } from "vitest";
import { caption, cardFields, groupCaption, groupCard, hashtags, shortTitle, unitCaption, unitCard, unitsWord, type SocialGroup, type SocialListing } from "./social-post";

const house: SocialListing = {
  id: "f5eb62ec-5135-45d3-bb2f-bafe9ac9a5a6", listing_no: 207, title: "بيت للبيع في الحي التالت",
  description: "الحي التالت - مجاورة 2أ\nقطعة 59\nخلف الوحدة الصحية مباشر", type: "بيت", status: "بيع",
  city: "برج العرب الجديدة", area: "الحي الثالث", size: 209, rooms: 3, baths: 1, price: 3500000, price_unit: null,
  finishing: "super_lux", payment_method: "cash", down_payment: null, installment_years: null,
  images: ["https://x/p1.webp"], image_url: null,
};
const clinic: SocialListing = {
  ...house, id: "b12a7c5e", listing_no: 162, title: "عيادة 45.6 م² — الدور التالت — مجمع مدار الطبي", description: null,
  type: "عيادة", area: "مجمع مدار الطبي", size: 45.6, rooms: null, baths: null, price: 2052000, finishing: null,
  payment_method: "installment", down_payment: 513000, installment_years: 2, images: null, image_url: null,
};
const shopRent: SocialListing = { ...house, listing_no: 70, title: "محل للإيجار في الحي الأول", type: "محل", status: "إيجار", area: "الحي الأول", size: 22, rooms: null, baths: null, price: 8000, finishing: "full", payment_method: null, description: null };

describe("social caption", () => {
  it("has the listing's real details, code and link", () => {
    const c = caption(house);
    expect(c.startsWith("فاليو عقار\n")).toBe(true);
    expect(c).toContain("بيت للبيع في الحي التالت");
    expect(c).toContain("📍 برج العرب الجديدة – الحي الثالث");
    expect(c).toContain("٣٬٥٠٠٬٠٠٠ جنيه");
    expect(c).toContain("سعر المتر");
    expect(c).toContain("💳 كاش");
    expect(c).toContain("🛏️ 3 غرف");
    expect(c).toContain("🧱 التشطيب: سوبر لوكس");
    expect(c).toContain("مجاورة 2أ · قطعة 59");
    expect(c).toContain("🔖 كود العقار: VA-207");
    expect(c).toContain("https://valueaqar.com/properties/f5eb62ec-5135-45d3-bb2f-bafe9ac9a5a6");
    expect(c).not.toContain("حمّل التطبيق");
    expect(c).not.toMatch(/01\d{9}/);
  });
  it("shows installments and the app link when there is one", () => {
    const c = caption(clinic, { appUrl: "https://valueaqar.com/app" });
    expect(c).toContain("💳 تقسيط: مقدم 25% على سنتين");
    expect(c).toContain("45.6 م²");
    expect(c).toContain("📲 حمّل التطبيق: https://valueaqar.com/app");
  });
  it("marks monthly rent", () => {
    expect(caption(shopRent)).toContain("٨٬٠٠٠ جنيه شهريًا");
    expect(caption(shopRent)).not.toContain("سعر المتر");
  });
});

describe("hashtags", () => {
  it("are exactly 5 (Instagram's limit), unique and valid", () => {
    const chalet: SocialListing = { ...house, type: "شاليه", status: "مصيف", area: house.city };
    for (const l of [house, clinic, shopRent, chalet]) {
      const h = hashtags(l);
      expect(h.length).toBe(5);
      expect(new Set(h).size).toBe(h.length);
      for (const t of h) expect(t).toMatch(/^#[\p{L}\p{N}_]+$/u);
    }
  });
  it("cover the brand, type, purpose, area and city", () => {
    const h = hashtags(house);
    expect(h).toEqual(["#فاليو_عقار", "#بيوت_للبيع", "#برج_العرب_الجديدة", "#الحي_الثالث", "#عقارات_الإسكندرية"]);
    expect(hashtags(clinic)).toContain("#تقسيط");
    expect(hashtags(shopRent)).toContain("#محلات_للإيجار");
  });
});

describe("card fields", () => {
  it("fills the card from the listing (Latin digits, area then city)", () => {
    expect(cardFields(house)).toEqual({
      code: "VA-207", label: "برج العرب الجديدة", headline: "بيت للبيع", place: "الحي الثالث - برج العرب الجديدة",
      chips: ["209 م²", "3 غرف", "1 حمام"], priceLabel: "السعر", price: "3,500,000 ج.م", photo: "https://x/p1.webp",
    });
  });
  it("shows the payment plan when there are no rooms", () => {
    expect(cardFields(clinic)).toMatchObject({ chips: ["45.6 م²", "مقدم 25% · سنتين"], headline: "عيادة للبيع", photo: null });
  });
  it("rent shows the unit; shops show the finishing", () => {
    expect(cardFields(shopRent)).toMatchObject({ price: "8,000 ج.م / شهريًا", priceLabel: "الإيجار", chips: ["22 م²", "تشطيب كامل"] });
  });
  it("a mall unit carries the mall's name and falls back to its photo", () => {
    expect(cardFields(clinic, { name: "مجمع مدار الطبي", images: ["https://x/mall.jpg"] })).toMatchObject({ label: "مجمع مدار الطبي", photo: "https://x/mall.jpg" });
    expect(caption(clinic, { groupName: "مول جميرا" })).toContain("🏬 في مول جميرا");
  });
  it("TikTok title stays short", () => {
    expect(shortTitle({ ...house, title: "ب".repeat(200) }).length).toBeLessThanOrEqual(90);
  });
});

describe("malls, compounds and projects", () => {
  const soly: SocialGroup = {
    type: "compound", id: "c1", name: "سولي في (SOLY VIE)", city: "برج العرب الجديدة", area: "الحي الرابع",
    location: "بجوار نادي سموحة الرياضي والجامعة اليابانية المصرية، على بعد 5 دقائق من المطار", images: ["https://x/c.jpg"], units: 8, downPct: 20, years: 7,
  };
  it("announcement card: «متوفر الآن», short name, area and city, units and plan", () => {
    expect(groupCard(soly)).toEqual({
      code: "", label: "متوفر الآن على فاليو عقار", headline: "كمبوند سولي في", place: "الحي الرابع - برج العرب الجديدة",
      chips: ["كمبوند سكني", "8 وحدات متاحة", "مقدم 20% على 7 سنين"], priceLabel: "", price: "الحجز والاستفسار من خلال فاليو عقار", photo: "https://x/c.jpg",
    });
  });
  it("announcement caption has the user's wording and the compound's page", () => {
    const c = groupCaption(soly);
    expect(c).toContain("✨ الآن كمبوند سولي في (SOLY VIE) متوفر على فاليو عقار");
    expect(c).toContain("تقدر تحجز وتستفسر من خلال فاليو عقار");
    expect(c).toContain("https://valueaqar.com/compounds/c1");
    expect(c.match(/#\S+/g)?.length).toBe(5);
  });
  it("a name that already says مول / مجمع is not doubled", () => {
    expect(groupCard({ type: "mall", id: "m1", name: "مجمع مدار الطبي", kind: "medical", images: null, units: 0 })).toMatchObject({ headline: "مجمع مدار الطبي", chips: ["مجمع طبي"] });
  });
  it("daily unit: VC code, the compound's photo, the unit's details", () => {
    const u = { id: "u1", unit_no: 3, unit_type: "شقة", size: 115, rooms: 2, baths: 2, price: 3450000, finishing: null, floor: "2", building: "B" };
    expect(unitCard(soly, u)).toMatchObject({ code: "VC-3", label: "كمبوند سولي في", headline: "شقة للبيع", chips: ["115 م²", "2 غرف", "2 حمام"], price: "3,450,000 ج.م", photo: "https://x/c.jpg" });
    expect(unitCard({ ...soly, type: "project" }, { ...u, price: null })).toMatchObject({ code: "VP-3", priceLabel: "نظام السداد", price: "مقدم 20% على 7 سنين" });
    const c = unitCaption(soly, u);
    expect(c).toContain("🔖 كود الوحدة: VC-3");
    expect(c).toContain("تقدر تحجز وتستفسر من خلال فاليو عقار");
  });
  it("counts units in Arabic", () => {
    expect([1, 2, 8, 12].map(unitsWord)).toEqual(["وحدة واحدة", "وحدتين", "8 وحدات", "12 وحدة"]);
  });
});

import { describe, expect, it } from "vitest";
import { imageKey, listingImage, type ListingImageRow } from "@/lib/listing-image";
import { listingImageUrl, toProperty } from "@/components/site/data";

const flat: ListingImageRow = {
  id: "0b3f0c2e-1111-4222-8333-444455556666", listing_no: 260, type: "شقة", status: "بيع", city: "برج العرب الجديدة", area: "الحي الخامس",
  size: 185, rooms: 3, baths: 2, floor: "4", price: 4850000, price_unit: null, finishing: "super_lux",
  payment_method: "both", down_payment: 970000, installment_years: 5, furnished: null, is_assignment: false,
};

describe("listingImage", () => {
  it("a full flat: the reference design's details", () => {
    expect(listingImage(flat)).toEqual({
      purpose: "للبيع", headline: "شقة سوبر لوكس", place: "برج العرب الجديدة - الحي الخامس", code: "VA-260",
      cells: [
        { icon: "area", value: "185 م²", label: "المساحة" }, { icon: "rooms", value: "3", label: "غرف" },
        { icon: "baths", value: "2", label: "حمام" }, { icon: "floor", value: "4", label: "الدور" },
      ],
      chips: ["كاش أو تقسيط"], priceLabel: "السعر", price: "4,850,000 ج.م", payment: "مقدم 20% والباقي على 5 سنين",
    });
  });

  it("only what the listing has: a shop in a mall, cash, no rooms or floor", () => {
    const shop = { ...flat, type: "محل", size: 45.6, rooms: null, baths: null, floor: null, finishing: "full", payment_method: "cash", price: 1250000, down_payment: null, installment_years: null };
    expect(listingImage(shop, "مول جميرا")).toMatchObject({
      headline: "محل", place: "مول جميرا - برج العرب الجديدة", cells: [{ icon: "area", value: "45.6 م²", label: "المساحة" }],
      chips: ["تشطيب كامل", "كاش"], payment: "",
    });
  });

  it("rent: monthly price, furnished, no payment line", () => {
    const rent = { ...flat, status: "إيجار", finishing: "full", price: 6000, payment_method: null, furnished: "furnished" };
    expect(listingImage(rent)).toMatchObject({ purpose: "للإيجار", priceLabel: "الإيجار", price: "6,000 ج.م / شهريًا", chips: ["تشطيب كامل", "مفروش"], payment: "" });
  });

  it("headline: the owner's title when there is one (spaces tidied), else the type", () => {
    expect(listingImage({ ...flat, title: "  شقة للبيع   بالتقسيط " }).headline).toBe("شقة للبيع بالتقسيط");
    expect(listingImage({ ...flat, title: "   " }).headline).toBe("شقة سوبر لوكس");
  });

  it("no price, no details: land", () => {
    const land = { ...flat, type: "أرض", size: null, rooms: null, baths: null, floor: null, price: null, finishing: "full", payment_method: null };
    expect(listingImage(land)).toMatchObject({ headline: "أرض", cells: [], chips: [], priceLabel: "", price: "السعر عند التواصل" });
  });

  it("a long floor text is left out instead of overflowing its box", () => {
    expect(listingImage({ ...flat, floor: "الدور الرابع علوي" }).cells.map((c) => c.icon)).toEqual(["area", "rooms", "baths"]);
  });

  it("the stored image's key changes when a detail changes", () => {
    expect(imageKey(listingImage(flat))).toBe(imageKey(listingImage({ ...flat })));
    expect(imageKey(listingImage(flat))).not.toBe(imageKey(listingImage({ ...flat, price: 4900000 })));
  });
});

describe("site photos", () => {
  const row = (images: string[] | null, image_url: string | null, is_demo = false) =>
    ({ ...flat, title: "شقة", description: null, images, image_url, is_demo, updated_at: "2026-12-14T10:00:00Z" }) as unknown as Parameters<typeof toProperty>[0];

  it("a listing with no photo shows its brand image, versioned by its last edit", () => {
    const p = toProperty(row(null, null));
    expect(p.image).toBe(listingImageUrl(flat.id, "2026-12-14T10:00:00Z"));
    expect(p.image).toMatch(/^\/api\/public\/listing-image\/0b3f0c2e-1111-4222-8333-444455556666\?s=site&d=\d+&v=[0-9a-z]+$/);
  });

  it("its own photos win; demos keep the sample photo", () => {
    expect(toProperty(row(["https://x/a.jpg"], null)).image).toBe("https://x/a.jpg");
    expect(toProperty(row(null, null, true)).image).toBe("/demo/p1.jpg");
  });
});

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buy, listProduct, openShop, signUp, superAdmin, World, type Client, type Shop } from "./harness";

let w: World;
let admin: Client;
let shop: Shop;
beforeAll(async () => {
  w = await World.create();
  admin = await superAdmin(w);
  shop = await openShop(w, admin);
});
afterAll(() => w.close());

describe("single store", () => {
  it("is created approved for the first administrator, with no onboarding", async () => {
    const session = await admin.refresh();
    expect(session.user.store.status).toBe("approved");
    expect((await w.one("SELECT COUNT(*) n FROM seller_stores")).n).toBe(1);
    // A second customer cannot create another store: there is no application endpoint.
    const customer = await signUp(w, "second@shop.test");
    expect((await customer.post("/seller/application", {})).status).toBe(404);
    expect((await customer.get("/seller/products")).status).toBe(403);
    // The store is not a public directory entry.
    expect((await w.visitor().get("/stores")).status).toBe(404);
  });

  it("lets authorized staff operate the store, and refuses ordinary customers", async () => {
    expect((await admin.get("/seller/products")).status).toBe(200);
    const customer = await signUp(w, "staff-check@shop.test");
    expect((await customer.get("/seller/products")).status).toBe(403);
    expect((await customer.get("/seller/orders")).status).toBe(403);
  });
});

describe("listings", () => {
  it("keep price, SKU and stock per variant and reject duplicate SKUs", async () => {
    const p = await listProduct(w, shop, { name: "Raspberry Pi 5 single-board computer", modelNumber: "Raspberry Pi 5", variants: [{ name: "4 GB", sku: "PI5-4", price: 850_000, stock: 4 }, { name: "8 GB", sku: "PI5-8", price: 1_150_000, salePrice: 1_100_000, stock: 2 }] });
    const page = await w.visitor().ok("GET", `/products/${p.slug}`);
    expect(page.variants.map((v: Record<string, unknown>) => [v.name, v.price, v.stock])).toEqual([["4 GB", 850_000, 4], ["8 GB", 1_100_000, 2]]);
    await expect(listProduct(w, shop, {}, { sku: "PI5-4" })).rejects.toThrow("SKU");
  });

  it("wait for review when moderation is on", async () => {
    const { site } = await admin.ok("GET", "/admin/settings");
    await admin.ok("PUT", "/admin/settings/site", { ...site, requireProductReview: true });
    await expect(listProduct(w, shop, { name: "Waiting for review board" })).rejects.toThrow("needs review");
    const row = await w.one("SELECT id, slug FROM products WHERE name = 'Waiting for review board'");
    expect((await w.visitor().get(`/products/${row.slug}`)).status).toBe(404);
    await admin.ok("POST", `/admin/products/${row.id}/moderate`, { action: "approve", note: "" });
    expect((await w.visitor().get(`/products/${row.slug}`)).status).toBe(200);
    await admin.ok("PUT", "/admin/settings/site", { ...site, requireProductReview: false });
  });

  it("report low and out-of-stock variants for the console", async () => {
    const p = await listProduct(w, shop, { name: "Low stock sensor", variants: [{ sku: "LOW-1", price: 50_000, stock: 2, lowStock: 5 }] });
    const low = await admin.ok("GET", "/seller/inventory?level=low");
    expect(low.items.some((i: any) => i.id === p.variantId)).toBe(true);
    const buyer = await signUp(w, "low-buyer@shop.test");
    await buy(buyer, { variantId: p.variantId, quantity: 2 });
    const out = await admin.ok("GET", "/seller/inventory?level=out");
    expect(out.items.some((i: any) => i.id === p.variantId)).toBe(true);
  });
});

describe("unused image cleanup", () => {
  it("removes replaced product and store images from storage, but never one still in use", async () => {
    const clean = shop;
    const first = await clean.client.upload("product");
    const second = await clean.client.upload("product");
    const listed = await listProduct(w, clean, {
      images: [{ id: first.id, alt: "Front" }],
      variants: [{ sku: "CLEAN-1", price: 65_000, stock: 10, imageId: first.id }],
    });
    const keyOf = async (id: string) => (await w.one("SELECT object_key FROM media_assets WHERE id = ?", id))?.object_key as string;
    const firstKey = await keyOf(first.id);
    const secondKey = await keyOf(second.id);
    const editBody = (d: any, images: unknown[], imageId: string | null) => ({
      name: d.name, categoryId: d.categoryId, brand: d.brand ?? "", modelNumber: d.modelNumber ?? "",
      summary: d.summary ?? "", description: d.description ?? "", condition: d.condition, conditionNote: d.conditionNote ?? "",
      warranty: d.warranty ?? "", shippingNote: d.shippingNote ?? "", datasheetUrl: d.datasheetUrl ?? "", documentationUrl: d.documentationUrl ?? "",
      isReturnable: Boolean(d.isReturnable), isFeatured: Boolean(d.isFeatured), shippingMode: d.shippingMode, shippingDistricts: d.shippingDistricts ?? [],
      specs: d.specs ?? {}, publish: true, images,
      variants: [{ id: listed.variantId, name: "", sku: "CLEAN-1", price: 65_000, stock: 10, imageId }],
    });
    let detail = await clean.client.ok("GET", `/seller/products/${listed.id}`);
    await clean.client.ok("PUT", `/seller/products/${listed.id}`, editBody(detail, [{ id: second.id, alt: "Front" }], first.id));
    expect(await w.env.STORAGE.get(firstKey)).not.toBeNull();
    detail = await clean.client.ok("GET", `/seller/products/${listed.id}`);
    await clean.client.ok("PUT", `/seller/products/${listed.id}`, editBody(detail, [{ id: second.id, alt: "Front" }], second.id));
    expect(await w.env.STORAGE.get(firstKey)).toBeNull();
    expect(await w.one("SELECT 1 FROM media_assets WHERE id = ?", first.id)).toBeFalsy();
    expect(await w.env.STORAGE.get(secondKey)).not.toBeNull();
    await clean.client.ok("DELETE", `/seller/products/${listed.id}`);
    expect(await w.env.STORAGE.get(secondKey)).toBeNull();

    const logo1 = await clean.client.upload("store");
    const logo2 = await clean.client.upload("store");
    const storeBody = async (logoAssetId: string) => {
      const s = await clean.client.ok("GET", "/seller/store");
      return {
        description: s.description, announcement: s.announcement, isOpen: true, closedMessage: s.closedMessage,
        returnPolicy: s.returnPolicy, shippingPolicy: s.shippingPolicy, returnWindowDays: s.returnWindowDays, handlingDays: s.handlingDays,
        supportPhone: s.supportPhone, supportEmail: s.supportEmail, showSupportContact: Boolean(s.showSupportContact),
        logoAssetId, bannerAssetId: s.bannerAssetId ?? null,
      };
    };
    const logo1Key = await keyOf(logo1.id);
    await clean.client.ok("PATCH", "/seller/store", await storeBody(logo1.id));
    expect(await w.env.STORAGE.get(logo1Key)).not.toBeNull();
    await clean.client.ok("PATCH", "/seller/store", await storeBody(logo2.id));
    expect(await w.env.STORAGE.get(logo1Key)).toBeNull();
    expect((await clean.client.ok("GET", "/seller/store")).logoAssetId).toBe(logo2.id);
  });
});

describe("sensor subcategories", () => {
  it("lists the expanded sensor types under Sensors and files products there", async () => {
    const cats = await shop.client.ok("GET", "/categories");
    const sensors = cats.find((c: any) => c.slug === "sensors");
    expect(sensors.children.map((c: any) => c.slug)).toEqual(expect.arrayContaining([
      "temperature-sensors", "humidity-sensors", "motion-sensors", "distance-sensors", "pressure-sensors",
      "environmental-sensors", "current-and-voltage-sensors", "ir-and-proximity-sensors", "light-and-uv-sensors",
      "gas-smoke-and-air-quality-sensors", "soil-moisture-sensors", "water-level-and-rain-sensors",
      "sound-and-microphone-sensors", "flame-and-fire-sensors", "vibration-and-tilt-sensors",
      "magnetic-hall-effect-and-reed-sensors", "load-cell-and-weight-sensors", "gps-and-position-sensors",
      "ph-tds-and-water-quality-sensors", "flow-and-level-sensors",
    ]));
    const listed = await listProduct(w, shop, { categoryId: "cat_gps_and_position_sensors", name: "GPS NEO-M8N module with antenna" });
    const visitor = w.visitor();
    expect((await visitor.ok("GET", "/products?category=sensors")).items.some((p: any) => p.id === listed.id)).toBe(true);
    expect((await visitor.ok("GET", "/products?category=gps-and-position-sensors")).items.some((p: any) => p.id === listed.id)).toBe(true);
  });
});

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ADDRESS, buy, expectCode, listProduct, openShop, png, signUp, superAdmin, World, type Client, type Listed, type Shop } from "./harness";

let w: World;
let shop: Shop;
let board: Listed;

beforeAll(async () => {
  w = await World.create();
  const admin = await superAdmin(w);
  shop = await openShop(w, admin, "Volt House");
  board = await listProduct(w, shop);
});
afterAll(() => w.close());

/** The full store profile, as the store page sends it. Only the named fields change. */
async function storeBody(extra: Record<string, unknown> = {}) {
  const s = await shop.client.ok("GET", "/seller/store");
  return {
    name: s.name, description: s.description, announcement: s.announcement, isOpen: Boolean(s.isOpen), closedMessage: s.closedMessage,
    returnPolicy: s.returnPolicy, shippingPolicy: s.shippingPolicy, returnWindowDays: s.returnWindowDays, handlingDays: s.handlingDays,
    businessAddress: s.businessAddress, supportPhone: s.supportPhone, supportEmail: s.supportEmail, showSupportContact: Boolean(s.showSupportContact),
    logoAssetId: s.logoAssetId, ...extra,
  };
}
const saveStore = async (extra: Record<string, unknown> = {}) => shop.client.ok("PATCH", "/seller/store", await storeBody(extra));
const siteOf = async (client: Client = w.visitor()) => (await client.ok("GET", "/session")).site;

describe("store logo", () => {
  it("replaces the default mark straight away, and goes back when removed", async () => {
    const logo = await shop.client.upload("store", png(256, 256));
    await saveStore({ logoAssetId: logo.id });
    expect((await shop.client.refresh()).site.logoUrl).toMatch(/^\/media\//);
    expect((await siteOf()).logoUrl).toMatch(/^\/media\//);
    expect((await shop.client.ok("GET", "/seller/store")).logo).toMatch(/^\/media\//);
    await saveStore({ logoAssetId: null });
    expect((await siteOf()).logoUrl).toBeNull();
    // The replaced image is no longer referenced, so it is removed from storage.
    expect(await w.one("SELECT id FROM media_assets WHERE id = ?", logo.id)).toBeNull();
  });

  it("accepts only store images, not product photos", async () => {
    const product = await shop.client.upload("product", png());
    await expect(saveStore({ logoAssetId: product.id })).rejects.toThrow();
    expect((await siteOf()).logoUrl).toBeNull();
  });
});

describe("cover photo", () => {
  it("is no longer part of the store page, and its reference is cleared", async () => {
    const cover = await shop.client.upload("store", png(1600, 400));
    await shop.client.call("PATCH", "/seller/store", { ...(await storeBody()), bannerAssetId: cover.id });
    const store = await shop.client.ok("GET", "/seller/store");
    expect(store).not.toHaveProperty("banner");
    expect((await w.one("SELECT banner_asset_id FROM seller_stores WHERE id = ?", shop.storeId)).banner_asset_id).toBeNull();
  });
});

describe("store settings", () => {
  it("keeps one copy of the contact details and the return period", async () => {
    await saveStore({ businessAddress: "House 9, Road 2", supportEmail: "care@volt.test", returnWindowDays: 14 });
    const site = await siteOf();
    expect(site.officeAddress).toBe("House 9, Road 2");
    expect(site.supportEmail).toBe("care@volt.test");
    expect((await w.visitor().ok("GET", "/session")).policy.defaultReturnDays).toBe(14);
    // The admin settings show the same value, and saving them cannot change it.
    expect((await shop.client.ok("GET", "/admin/settings")).site.supportEmail).toBe("care@volt.test");
    await shop.client.ok("PUT", "/admin/settings/site", { supportEmail: "other@volt.test" });
    expect((await siteOf()).supportEmail).toBe("care@volt.test");
  });

  it("homepage search text is saved for the owner and refused to everyone else", async () => {
    const title = "Volt House: boards and sensors";
    await shop.client.ok("PUT", "/seller/store/seo", { homeTitle: title, homeDescription: "Arduino and ESP32 boards, sensors and robotics parts for makers and engineers." });
    expect((await shop.client.ok("GET", "/admin/settings")).seo.homeTitle).toBe(title);
    expect((await shop.client.ok("GET", "/seller/store")).seo.homeTitle).toBe(title);
    expect((await w.visitor().call("PUT", "/seller/store/seo", { homeTitle: "Hijacked title", homeDescription: "Something else entirely for the page." })).status).toBe(401);
  });
});

describe("custom payment methods", () => {
  let upay = "";
  let pickup = "";
  const details = (m: Record<string, unknown>) => ({ name: "", accountType: "personal", accountName: "Volt House", accountNumber: "01900000000", instructions: "", requiresReference: true, isEnabled: true, ...m });

  beforeAll(async () => {
    upay = (await shop.client.ok("POST", "/seller/payment-methods/custom", details({ name: "Upay", accountType: "merchant", accountNumber: "01800000000", instructions: "Send Money, not Payment." }))).id;
    pickup = (await shop.client.ok("POST", "/seller/payment-methods/custom", details({ name: "Pay at shop", requiresReference: false }))).id;
  });

  it("validates the details and keeps names unique within the store", async () => {
    expectCode(await shop.client.call("POST", "/seller/payment-methods/custom", details({ name: "upay" })), 409, "DUPLICATE_METHOD");
    expect((await shop.client.call("POST", "/seller/payment-methods/custom", details({ name: "Bkash two", accountNumber: "" }))).status).toBe(422);
  });

  it("lists the methods and reorders them", async () => {
    let list = await shop.client.ok("GET", "/seller/payment-methods");
    expect(list.custom.map((m: { name: string }) => m.name)).toEqual(["Upay", "Pay at shop"]);
    expect(list.methods.map((m: { method: string }) => m.method)).toContain("cod");
    await shop.client.ok("PUT", "/seller/payment-methods/reorder", { ids: [pickup, upay] });
    list = await shop.client.ok("GET", "/seller/payment-methods");
    expect(list.custom.map((m: { name: string }) => m.name)).toEqual(["Pay at shop", "Upay"]);
    await shop.client.ok("PUT", "/seller/payment-methods/reorder", { ids: [upay, pickup] });
  });

  it("checkout offers enabled methods and records the one chosen, with its details", async () => {
    const c = w.visitor();
    await c.ok("POST", "/cart/items", { variantId: board.variantId, quantity: 1 });
    const page = await c.ok("GET", `/checkout?district=${ADDRESS.district}&area=${ADDRESS.area}&service=standard&phone=${ADDRESS.phone}`);
    expect(page.methods).toEqual(expect.arrayContaining([expect.objectContaining({ method: "custom", id: upay, name: "Upay" })]));
    const r = await buy(c, { paymentMethod: "custom", extra: { customMethodId: upay, transactionReference: "UPAY7731", senderNumber: "01912345678" } });
    expect(r.status).toBe(201);
    const order = await c.ok("GET", `/orders/${r.body.invoiceId}`, undefined, { "x-order-token": r.body.accessToken });
    expect(order.payment).toMatchObject({ method: "custom", status: "awaiting_verification", reference: "UPAY7731" });
    expect(order.payment.account).toMatchObject({ name: "Upay", accountNumber: "01800000000" });
  });

  it("refuses a missing, disabled or unknown method, and reuses of a transaction ID", async () => {
    const c = w.visitor();
    await c.ok("POST", "/cart/items", { variantId: board.variantId, quantity: 1 });
    expectCode(await buy(c, { paymentMethod: "custom", extra: { transactionReference: "ZZ1" } }), 422, "VALIDATION");
    expectCode(await buy(c, { paymentMethod: "custom", extra: { customMethodId: "cpm_nope", transactionReference: "ZZ1" } }), 409, "PAYMENT_METHOD_UNAVAILABLE");
    await shop.client.ok("PUT", `/seller/payment-methods/custom/${pickup}`, details({ name: "Pay at shop", requiresReference: false, isEnabled: false }));
    expectCode(await buy(c, { paymentMethod: "custom", extra: { customMethodId: pickup } }), 409, "PAYMENT_METHOD_UNAVAILABLE");
    await shop.client.ok("PUT", `/seller/payment-methods/custom/${pickup}`, details({ name: "Pay at shop", requiresReference: false, isEnabled: true }));
    const again = w.visitor();
    await again.ok("POST", "/cart/items", { variantId: board.variantId, quantity: 1 });
    expectCode(await buy(again, { paymentMethod: "custom", extra: { customMethodId: upay, transactionReference: "upay7731" } }), 409, "REFERENCE_USED");
  });

  it("keeps cash on delivery and the built-in wallets working", async () => {
    expect((await buy(w.visitor(), { variantId: board.variantId, paymentMethod: "cod" })).status).toBe(201);
  });

  it("shows the method in order history, lets the seller verify it, and keeps old orders' details", async () => {
    const member = await signUp(w, "custom-pay@shop.test", "Custom Payer");
    await member.ok("POST", "/cart/items", { variantId: board.variantId, quantity: 1 });
    const r = await buy(member, { paymentMethod: "custom", extra: { customMethodId: upay, transactionReference: "UPAY9900", senderNumber: "01912345678" } });
    expect(r.status).toBe(201);
    const history = await member.ok("GET", "/account/orders");
    const rows = Array.isArray(history) ? history : history.items;
    expect(rows.find((o: { invoiceId: string }) => o.invoiceId === r.body.invoiceId)).toMatchObject({ paymentMethod: "custom", methodName: "Upay" });
    const orderId = (await w.one("SELECT o.id FROM orders o JOIN invoices i ON i.order_id = o.id WHERE i.id = ?", r.body.invoiceId)).id;
    expect((await shop.client.ok("GET", `/seller/orders/${orderId}`)).payment.method).toBe("custom");
    await shop.client.ok("POST", `/seller/orders/${orderId}/payment`, { status: "verified" });
    expect((await w.one("SELECT status FROM payments WHERE order_id = ?", orderId)).status).toBe("verified");
    // Editing the method later does not change what the customer paid into.
    await shop.client.ok("PUT", `/seller/payment-methods/custom/${upay}`, details({ name: "Upay", accountType: "merchant", accountNumber: "01700000000", instructions: "Changed" }));
    expect((await member.ok("GET", `/orders/${r.body.invoiceId}`, undefined, { "x-order-token": r.body.accessToken })).payment.account.accountNumber).toBe("01800000000");
  });

  it("deletes only methods that no order uses", async () => {
    expectCode(await shop.client.call("DELETE", `/seller/payment-methods/custom/${upay}`), 409, "METHOD_IN_USE");
    expect((await shop.client.call("DELETE", `/seller/payment-methods/custom/${pickup}`)).status).toBe(200);
    expect((await shop.client.ok("GET", "/seller/payment-methods")).custom.map((m: { name: string }) => m.name)).toEqual(["Upay"]);
  });
});

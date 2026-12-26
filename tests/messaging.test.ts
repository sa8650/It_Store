import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectCode, openShop, signUp, superAdmin, World, type Client } from "./harness";

let w: World;
let admin: Client;
beforeAll(async () => {
  w = await World.create();
  admin = await superAdmin(w);
  await openShop(w, admin);
});
afterAll(() => w.close());

const EMAIL_KEYS = ["verifyEmail", "resetPassword", "passwordChanged", "test", "orderPlaced", "orderUpdate", "newOrder", "ticketReply"];

describe("store owner", () => {
  it("keeps every store page without an admin role of their own", async () => {
    // The owner's row has no role once the first administrator's role is removed.
    const owner = (await w.one("SELECT id FROM users WHERE email = 'admin@shop.test'")).id as string;
    await w.run("DELETE FROM admin_members WHERE user_id = ?", owner);
    expect((await admin.get("/seller/products")).status).toBe(200);
    expect((await admin.get("/seller/orders")).status).toBe(200);
    expect((await admin.get("/admin/email-templates")).status).toBe(200);
  });
});

describe("staff inside the store", () => {
  let desk: Client;
  beforeAll(async () => {
    desk = await signUp(w, "desk@shop.test", "Desk Agent");
    const { id } = await admin.ok("POST", "/admin/security/roles", { name: "Order desk", description: "", permissions: ["orders.view", "roles.manage"] });
    await admin.ok("PUT", "/admin/security/members", { email: "desk@shop.test", roleId: id });
    await desk.refresh();
  });
  it("reads only what the role allows", async () => {
    expect((await desk.get("/seller/orders")).status).toBe(200);
    expect((await desk.get("/seller/products")).status).toBe(403);
    expectCode(await desk.get("/conversations?side=seller"), 403, "ADMIN_FORBIDDEN");
    expect((await desk.get("/admin/newsletter")).status).toBe(403);
  });
  it("cannot change orders without orders.manage", async () => {
    expectCode(await desk.post("/seller/orders/ord_missing/status", { status: "confirmed" }), 403, "ADMIN_FORBIDDEN");
  });
  it("store page changes need store.manage", async () => {
    expectCode(await desk.patch("/seller/store", { name: "Renamed" }), 403, "ADMIN_FORBIDDEN");
    expect((await desk.get("/seller/store")).status).toBe(403);
    expect((await admin.get("/seller/store")).status).toBe(200);
  });
});

describe("email templates", () => {
  it("lists every email, and says which ones accounts depend on", async () => {
    const rows = await admin.ok("GET", "/admin/email-templates");
    expect(rows.map((r: { key: string }) => r.key).sort()).toEqual([...EMAIL_KEYS].sort());
    expect(rows.find((r: { key: string }) => r.key === "verifyEmail").locked).toBe(true);
    expect(rows.find((r: { key: string }) => r.key === "orderPlaced").locked).toBe(false);
  });
  it("cannot switch off an email that accounts need", async () => {
    expectCode(await admin.put("/admin/email-templates/verifyEmail", { enabled: false }), 422, "VALIDATION");
  });
  it("sends the saved wording, with the store name filled in", async () => {
    await admin.ok("PUT", "/admin/email-templates/orderPlaced", { subject: "Thanks from {{siteName}}, {{siteName}}", heading: "", footnote: "", enabled: true });
    const before = w.mails.length;
    await admin.ok("POST", "/admin/email-templates/orderPlaced/test");
    await w.settle();
    const sent = w.mails.slice(before).find((m) => m.to === "admin@shop.test");
    expect(sent?.subject).toBe("Thanks from IoT Store, IoT Store");
  });
  it("refuses a test while the email is switched off, and says so", async () => {
    await admin.ok("PUT", "/admin/email-templates/orderUpdate", { subject: "", heading: "", footnote: "", enabled: false });
    expectCode(await admin.post("/admin/email-templates/orderUpdate/test"), 422, "EMAIL_OFF");
  });
  it("restoring the built-in wording removes the edit", async () => {
    await admin.ok("DELETE", "/admin/email-templates/orderPlaced");
    await admin.ok("DELETE", "/admin/email-templates/orderUpdate");
    const rows = await admin.ok("GET", "/admin/email-templates");
    expect(rows.every((r: { customised: boolean }) => !r.customised)).toBe(true);
  });
  it("is closed to people without emails.manage", async () => {
    const outsider = await signUp(w, "outsider@shop.test");
    expect((await outsider.get("/admin/email-templates")).status).toBe(403);
  });
});

describe("newsletter", () => {
  it("takes a sign-up once, whatever the capital letters, and counts it for staff", async () => {
    const visitor = w.visitor();
    expect((await visitor.post("/newsletter", { email: "Fan@Example.com" })).status).toBe(201);
    expect((await visitor.post("/newsletter", { email: "fan@example.com" })).status).toBe(201);
    const list = await admin.ok("GET", "/admin/newsletter");
    expect(list.counts.subscribed).toBe(1);
    expect(list.items[0].email).toBe("fan@example.com");
  });
  it("refuses an address that is not valid", async () => {
    expect((await w.visitor().post("/newsletter", { email: "not-an-email" })).status).toBe(422);
  });
});

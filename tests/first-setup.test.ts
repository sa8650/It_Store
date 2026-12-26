import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { World, expectCode, PASSWORD } from "./harness";

// The first administrator's setup: a fresh database each time, and no attempt counter anywhere on the path.
const TOKEN = "test-admin-setup-token";
const account = (email: string, extra: Record<string, unknown> = {}) => ({ token: TOKEN, fullName: "Store Owner", email, password: PASSWORD, ...extra });

describe("first-time setup on a fresh database", () => {
  let w: World;
  beforeAll(async () => { w = await World.create(); });
  afterAll(() => w.close());

  it("shows the setup form: the database has no administrator yet", async () => {
    const status = await w.visitor().get("/setup-status");
    expect(status.body).toMatchObject({ complete: false, pendingMigrations: [] });
  });

  it("names every missing required field, and keeps the form usable", async () => {
    const c = w.visitor();
    const empty = await c.post("/auth/admin-setup", {});
    expect(empty.status).toBe(422);
    expect(Object.keys(empty.body.error.details.fields)).toEqual(expect.arrayContaining(["token", "fullName", "email", "password"]));
    // The same visitor can submit again straight away, and the form is still open.
    expect((await c.post("/auth/admin-setup", account("owner@shop.test", { password: "short" }))).status).toBe(422);
    expect((await w.visitor().get("/setup-status")).body).toMatchObject({ complete: false });
  });

  it("explains a malformed email and a weak password field by field", async () => {
    const bad = await w.visitor().post("/auth/admin-setup", account("not-an-email", { password: "short" }));
    expect(bad.status).toBe(422);
    expect(Object.keys(bad.body.error.details.fields)).toEqual(expect.arrayContaining(["email", "password"]));
    expect(Object.keys(bad.body.error.details.fields)).not.toContain("fullName");
    // Nothing from the rejected request was kept: setup is still open for the real administrator.
    expect((await w.visitor().get("/setup-status")).body).toMatchObject({ complete: false });
  });

  it("never locks out: wrong tokens get a plain refusal every time, and the right token still works", async () => {
    const c = w.visitor();
    for (let i = 0; i < 25; i++) expectCode(await c.post("/auth/admin-setup", account("owner@shop.test", { token: `wrong-token-${i}` })), 403, "SETUP_TOKEN");
    expect((await c.post("/auth/admin-setup", account("owner@shop.test"))).status).toBe(200);
  });

  it("is finished once the administrator exists, and then refuses to create another", async () => {
    expect((await w.visitor().get("/setup-status")).body).toMatchObject({ complete: true });
    expectCode(await w.visitor().post("/auth/admin-setup", account("second@shop.test")), 409, "ADMIN_EXISTS");
  });

  it("stores exactly one administrator, one store and one payment method, with a hashed password", async () => {
    expect((await w.one("SELECT COUNT(*) n FROM admin_members WHERE role_id = 'role_super_admin'")).n).toBe(1);
    expect((await w.one("SELECT COUNT(*) n FROM seller_stores")).n).toBe(1);
    expect((await w.one("SELECT COUNT(*) n FROM seller_payment_methods")).n).toBe(1);
    const user = await w.one("SELECT password_hash FROM users WHERE email = 'owner@shop.test'");
    expect(user.password_hash).toBeTruthy();
    expect(String(user.password_hash)).not.toContain(PASSWORD);
  });
});

describe("first-time setup under concurrent submissions", () => {
  let w: World;
  beforeAll(async () => { w = await World.create(); });
  afterAll(() => w.close());

  it("creates a single first administrator when several arrive together", async () => {
    const replies = await Promise.all(Array.from({ length: 8 }, (_, i) => w.visitor().post("/auth/admin-setup", account(`race${i}@shop.test`))));
    const statuses = replies.map((r) => r.status).sort();
    expect(statuses.filter((s) => s === 200)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(7);
    expect((await w.one("SELECT COUNT(*) n FROM admin_members WHERE role_id = 'role_super_admin'")).n).toBe(1);
    expect((await w.one("SELECT COUNT(*) n FROM seller_stores")).n).toBe(1);
    expect((await w.one("SELECT COUNT(*) n FROM seller_payment_methods")).n).toBe(1);
    expect((await w.one("SELECT COUNT(*) n FROM admin_audit_logs WHERE action = 'security.admin_bootstrap'")).n).toBe(1);
  });
});

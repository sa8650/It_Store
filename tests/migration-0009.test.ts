import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

// Replays the real migration files. Existing payments and their events must survive the rebuild,
// and the new CHECK must accept custom methods only with a custom method attached.
const dir = new URL("../migrations/", import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
const before = files.filter((f) => f < "0009_");
const migration = files.find((f) => f.startsWith("0009_"))!;
const run = (db: DatabaseSync, file: string) => db.exec(readFileSync(new URL(file, dir), "utf8"));

describe("migration 0009: payments rebuild and store identity", () => {
  it("keeps every payment, event and advance field, and adds custom payment support", () => {
    const db = new DatabaseSync(":memory:");
    db.exec("PRAGMA foreign_keys = ON");
    before.forEach((f) => run(db, f));
    // A realistic 0008 database: an owner, a store with a cover photo, a cart and three orders with payments.
    db.exec("INSERT INTO users (id, email, full_name, password_hash, created_at, updated_at) VALUES ('u1', 'owner@shop.test', 'Owner', 'x', 1, 1)");
    db.exec("INSERT INTO media_assets (id, owner_id, purpose, bucket, object_key, mime, byte_size, created_at) VALUES ('ma1', 'u1', 'store', 'public', 'store/cover.webp', 'image/webp', 1, 1)");
    db.exec("INSERT INTO seller_stores (id, owner_id, name, banner_asset_id, created_at, updated_at) VALUES ('s1', 'u1', 'IoT Store', 'ma1', 1, 1)");
    db.exec("INSERT INTO carts (id, created_at, updated_at) VALUES ('c1', 1, 1), ('c2', 1, 1), ('c3', 1, 1)");
    const order = db.prepare("INSERT INTO orders (id, store_id, buyer_key, cart_id, cart_version, checkout_key, customer_name, customer_phone, address_line, district, area, shipping_service, subtotal_minor, total_minor, item_count, created_at, updated_at) VALUES (?,'s1','b',?,1,?,'A','0','a','d','a','standard',1,1,1,1,1)");
    ["ord_1", "ord_2", "ord_3"].forEach((o, i) => order.run(o, `c${i + 1}`, `k_${o}`));
    const insert = db.prepare("INSERT INTO payments (id, order_id, method, status, amount_minor, created_at, updated_at, advance_minor, advance_method, advance_status, advance_reference) VALUES (?,?,?,?,?,?,?,?,?,?,?)");
    insert.run("pay_1", "ord_1", "cod", "cod_pending", 5000, 1, 1, 500, "bkash", "verified", "ADV1");
    insert.run("pay_2", "ord_2", "bkash", "awaiting_verification", 7000, 1, 1, 0, "", "none", "");
    insert.run("pay_3", "ord_3", "rocket", "verified", 9000, 1, 1, 0, "", "none", "");
    const event = db.prepare("INSERT INTO payment_events (id, payment_id, actor_type, to_status, created_at) VALUES (?,?,?,?,?)");
    event.run("pev_1", "pay_1", "customer", "cod_pending", 1);
    event.run("pev_2", "pay_1", "seller", "cod_collected", 2);
    event.run("pev_3", "pay_2", "customer", "awaiting_verification", 1);
    run(db, migration);

    const count = (sql: string) => (db.prepare(sql).get() as { n: number }).n;
    expect(count("SELECT COUNT(*) n FROM payments")).toBe(3);
    expect(count("SELECT COUNT(*) n FROM payment_events")).toBe(3);
    expect(count("SELECT COUNT(*) n FROM payment_events WHERE payment_id = 'pay_1'")).toBe(2);
    const first = db.prepare("SELECT method, advance_minor, advance_method, advance_status, advance_reference FROM payments WHERE id = 'pay_1'").get() as Record<string, unknown>;
    expect(first).toEqual({ method: "cod", advance_minor: 500, advance_method: "bkash", advance_status: "verified", advance_reference: "ADV1" });

    // Built-in methods still work, and a custom payment needs a custom method attached.
    expect(() => db.prepare("INSERT INTO payments (id, order_id, method, status, amount_minor, created_at, updated_at) VALUES ('pay_x', 'ord_x', 'custom', 'pending', 100, 1, 1)").run()).toThrow(/CHECK/);
    expect(() => db.prepare("INSERT INTO payments (id, order_id, method, status, amount_minor, created_at, updated_at) VALUES ('pay_y', 'ord_y', 'nonsense', 'pending', 100, 1, 1)").run()).toThrow(/CHECK/);
    expect(() => db.prepare("INSERT INTO payments (id, order_id, method, status, amount_minor, created_at, updated_at, custom_method_id) VALUES ('pay_z', 'ord_z', 'cod', 'cod_pending', 100, 1, 1, 'cpm_1')").run()).toThrow(/CHECK/);

    // The store keeps its cover reference cleared, and the two unused business contact columns are gone.
    const cols = (db.prepare("SELECT name FROM pragma_table_info('seller_stores')").all() as { name: string }[]).map((c) => c.name);
    expect(cols).not.toContain("business_phone");
    expect(cols).not.toContain("business_email");
    expect(cols).toContain("business_address");
    expect((db.prepare("SELECT banner_asset_id FROM seller_stores WHERE id = 's1'").get() as { banner_asset_id: string | null }).banner_asset_id).toBeNull();
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  });
});

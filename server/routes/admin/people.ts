import { Hono } from "hono";
import type { AppEnv } from "../../env";
import { likeTerm, paged, readPage } from "../../lib/db";
import { badRequest, conflict, notFound } from "../../lib/errors";
import { auditStmt } from "../../lib/notify";
import { requirePermission } from "../../lib/session";
import { optionalText, readBody, z } from "../../lib/validate";

export const people = new Hono<AppEnv>();

// --------------------------------------------------------------- customers

people.get("/customers", async (c) => {
  requirePermission(c, "customers.view");
  const q = c.req.query();
  const p = readPage(q, 25, 100);
  const where = ["1 = 1"];
  const params: string[] = [];
  if (q.q) { where.push("(u.email LIKE ? ESCAPE '\\' OR u.full_name LIKE ? ESCAPE '\\' OR u.phone LIKE ? ESCAPE '\\')"); params.push(likeTerm(q.q), likeTerm(q.q), likeTerm(q.q)); }
  if (q.status === "unverified") where.push("u.email_verified_at IS NULL");
  else if (q.status) { where.push("u.status = ?"); params.push(q.status); }
  const [rows, count] = await c.var.db.many<[Record<string, unknown>, { n: number }]>(
    c.var.db.stmt(`SELECT u.id, u.full_name fullName, u.email, u.phone, u.status, u.email_verified_at verifiedAt, u.created_at createdAt, u.last_login_at lastLoginAt, s.name storeName, s.id storeId, r.name role, (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id) orders
      FROM users u LEFT JOIN seller_stores s ON s.owner_id = u.id LEFT JOIN admin_members m ON m.user_id = u.id LEFT JOIN admin_roles r ON r.id = m.role_id WHERE ${where.join(" AND ")} ORDER BY u.created_at DESC, u.id LIMIT ? OFFSET ?`, ...params, p.pageSize, p.offset),
    c.var.db.stmt(`SELECT COUNT(*) n FROM users u WHERE ${where.join(" AND ")}`, ...params),
  );
  return c.json(paged(rows, count[0]?.n ?? 0, p));
});
people.get("/customers/:id", async (c) => {
  requirePermission(c, "customers.view");
  const userId = c.req.param("id");
  const [rows, orders, tickets] = await c.var.db.many<[Record<string, unknown>, Record<string, unknown>, Record<string, unknown>]>(
    c.var.db.stmt("SELECT u.id, u.full_name fullName, u.email, u.phone, u.status, u.status_reason statusReason, u.email_verified_at verifiedAt, u.preferred_district preferredDistrict, u.created_at createdAt, u.last_login_at lastLoginAt, s.id storeId, s.name storeName, (SELECT COUNT(*) FROM product_reviews WHERE user_id = u.id) reviews, (SELECT COUNT(*) FROM user_sessions x WHERE x.user_id = u.id AND x.revoked_at IS NULL AND x.expires_at > ?) sessions FROM users u LEFT JOIN seller_stores s ON s.owner_id = u.id WHERE u.id = ?", Date.now(), userId),
    c.var.db.stmt("SELECT o.id, i.id invoiceId, o.status, o.total_minor total, o.created_at createdAt, s.name storeName FROM orders o JOIN invoices i ON i.order_id = o.id JOIN seller_stores s ON s.id = o.store_id WHERE o.user_id = ? ORDER BY o.created_at DESC LIMIT 20", userId),
    c.var.db.stmt("SELECT id, number, subject, status, created_at createdAt FROM support_tickets WHERE user_id = ? ORDER BY created_at DESC LIMIT 10", userId),
  );
  if (!rows[0]) throw notFound("Customer");
  return c.json({ ...rows[0], orders, tickets });
});
people.post("/customers/:id/status", async (c) => {
  const admin = requirePermission(c, "customers.manage");
  const userId = c.req.param("id");
  const body = await readBody(c, z.object({ status: z.enum(["active", "suspended"]), reason: optionalText(300) }));
  if (userId === admin.id) throw badRequest("You cannot suspend your own account.");
  if (body.status === "suspended" && body.reason.length < 5) throw badRequest("Write the reason for the suspension.");
  const target = await c.var.db.one<{ email: string; is_admin: number }>("SELECT email, EXISTS (SELECT 1 FROM admin_members WHERE user_id = users.id) is_admin FROM users WHERE id = ?", userId);
  if (!target) throw notFound("Customer");
  if (target.is_admin) throw conflict("Remove this person's admin role before suspending the account.");
  const now = Date.now();
  await c.var.db.batch([
    c.var.db.stmt("UPDATE users SET status = ?, status_reason = ?, updated_at = ? WHERE id = ?", body.status, body.reason, now, userId),
    ...(body.status === "suspended" ? [c.var.db.stmt("UPDATE user_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL", now, userId)] : []),
    auditStmt(c, `customer.${body.status === "active" ? "reactivated" : "suspended"}`, "user", userId, body.reason || "Account reactivated"),
  ]);
  return c.json({ ok: true });
});

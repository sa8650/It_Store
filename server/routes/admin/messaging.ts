import { Hono } from "hono";
import { EMAIL_TEMPLATE_KEYS, EMAIL_TEMPLATES, type EmailTemplateKey } from "../../../shared/email-templates";
import type { AppEnv, Ctx } from "../../env";
import { sendEmail, templates } from "../../lib/email";
import { AppError, notFound } from "../../lib/errors";
import { auditStmt } from "../../lib/notify";
import { requirePermission } from "../../lib/session";
import { optionalText, readBody, z } from "../../lib/validate";

/**
 * Email templates and the newsletter list. Both need emails.manage. A saved template replaces only
 * the parts that are filled in; an empty field means the built-in wording is used.
 */
export const messaging = new Hono<AppEnv>();

type Sample = Parameters<typeof sendEmail>[4];
/** Example content for each template, used for the built-in wording and for test emails. */
const SAMPLE: Record<EmailTemplateKey, () => Sample> = {
  verifyEmail: () => templates.verifyEmail("Sample Customer", "123456", 10),
  resetPassword: () => templates.resetPassword("Sample Customer", "123456", 10),
  passwordChanged: () => templates.passwordChanged("Sample Customer"),
  test: () => templates.test("owner@example.com"),
  orderPlaced: () => templates.orderPlaced("Sample Customer", "INV-2026-000001", [["Items", "2"], ["Total", "৳1,250"]], "/orders/INV-2026-000001"),
  orderUpdate: () => templates.orderUpdate("Sample Customer", "INV-2026-000001", "Your order has shipped", "It is on its way to you.", [["Status", "Shipped"]], "/orders/INV-2026-000001"),
  newOrder: () => templates.newOrder("IoT Store", "INV-2026-000001", [["Items", "2"], ["Total", "৳1,250"]], "/console/orders"),
  ticketReply: () => templates.ticketReply("SUP-000001", "We have looked into it and replied on your ticket.", "/account/support"),
};

const keyOf = (c: Ctx): EmailTemplateKey => {
  const key = c.req.param("key") ?? "";
  if (!(EMAIL_TEMPLATE_KEYS as string[]).includes(key)) throw notFound("Email template");
  return key as EmailTemplateKey;
};
interface Saved { subject: string; heading: string; body: string; is_enabled: number; updated_at: number }
const oneLine = (s: string): string => s.replace(/[\r\n]+/g, " ").trim();

messaging.get("/email-templates", async (c) => {
  requirePermission(c, "emails.manage");
  const rows = await c.var.db.all<Saved & { key: string }>("SELECT key, subject, heading, body, is_enabled, updated_at FROM email_templates");
  const saved = new Map(rows.map((r) => [r.key, r]));
  return c.json(EMAIL_TEMPLATE_KEYS.map((key) => {
    const info = EMAIL_TEMPLATES[key];
    const built = SAMPLE[key]();
    const row = saved.get(key);
    return {
      key, label: info.label, when: info.when, locked: info.locked,
      enabled: row ? Boolean(row.is_enabled) : true,
      subject: row?.subject ?? "", heading: row?.heading ?? "", footnote: row?.body ?? "",
      builtIn: { subject: built.subject, heading: built.heading, footnote: built.footnote ?? "" },
      customised: Boolean(row && (row.subject || row.heading || row.body || !row.is_enabled)),
      updatedAt: row?.updated_at ?? null,
    };
  }));
});

const saveBody = z.object({
  subject: optionalText(150), heading: optionalText(120), footnote: optionalText(600), enabled: z.boolean().default(true),
});

messaging.put("/email-templates/:key", async (c) => {
  const me = requirePermission(c, "emails.manage");
  const key = keyOf(c);
  const b = await readBody(c, saveBody);
  if (!b.enabled && EMAIL_TEMPLATES[key].locked) throw new AppError(422, "VALIDATION", "This email is needed for accounts, so it cannot be turned off.", { fields: { enabled: "Keep this email on." } });
  await c.var.db.batch([
    c.var.db.stmt(
      "INSERT INTO email_templates (key, subject, heading, body, is_enabled, updated_at) VALUES (?,?,?,?,?,?) ON CONFLICT (key) DO UPDATE SET subject = excluded.subject, heading = excluded.heading, body = excluded.body, is_enabled = excluded.is_enabled, updated_at = excluded.updated_at",
      key, oneLine(b.subject), oneLine(b.heading), b.footnote.trim(), b.enabled ? 1 : 0, Date.now(),
    ),
    auditStmt(c, "email_template.updated", "email_template", key, `Changed the ${EMAIL_TEMPLATES[key].label} email`, { by: me.email }),
  ]);
  return c.json({ ok: true });
});

messaging.delete("/email-templates/:key", async (c) => {
  requirePermission(c, "emails.manage");
  const key = keyOf(c);
  await c.var.db.batch([
    c.var.db.stmt("DELETE FROM email_templates WHERE key = ?", key),
    auditStmt(c, "email_template.reset", "email_template", key, `Restored the built-in ${EMAIL_TEMPLATES[key].label} email`),
  ]);
  return c.json({ ok: true });
});

messaging.post("/email-templates/:key/test", async (c) => {
  const me = requirePermission(c, "emails.manage");
  const key = keyOf(c);
  const off = await c.var.db.one<{ is_enabled: number }>("SELECT is_enabled FROM email_templates WHERE key = ?", key);
  // sendEmail skips a switched-off email without an error, so a test must say so first.
  if (off && !off.is_enabled && !EMAIL_TEMPLATES[key].locked) throw new AppError(422, "EMAIL_OFF", "Turn this email on before sending a test.");
  const problem = await sendEmail(c, me.email, me.fullName, key, SAMPLE[key]());
  if (problem) throw new AppError(422, "EMAIL_FAILED", problem);
  return c.json({ ok: true, sentTo: me.email });
});

messaging.get("/newsletter", async (c) => {
  requirePermission(c, "emails.manage");
  const items = await c.var.db.all<{ id: string; email: string; status: string; createdAt: number }>(
    "SELECT id, email, status, created_at createdAt FROM newsletter_subscribers ORDER BY created_at DESC LIMIT 500",
  );
  const counts = await c.var.db.one<{ subscribed: number; unsubscribed: number }>(
    "SELECT COALESCE(SUM(status = 'subscribed'), 0) subscribed, COALESCE(SUM(status = 'unsubscribed'), 0) unsubscribed FROM newsletter_subscribers",
  );
  return c.json({ counts, items });
});

import type { Ctx } from "../env";
import { background } from "../lib/email";
import { sweepUnusedAssets } from "../lib/media";
import { getSettings } from "../lib/settings";
import { recomputeProducts } from "./ranking";

const DAY = 86_400_000;
const INTERVAL = 30 * 60_000;
let nextCheck = 0;

export async function runMaintenance(c: Ctx): Promise<string> {
  const { db } = c.var;
  const now = Date.now();
  const { policy } = await getSettings(db);
  const swept = await sweepUnusedAssets(c, now - 7 * DAY);

  const products = await db.all<{ id: string }>("SELECT p.id FROM products p LEFT JOIN product_rankings r ON r.product_id = p.id WHERE p.status = 'published' AND COALESCE(r.computed_at, 0) < ? ORDER BY COALESCE(r.computed_at, 0) LIMIT 150", now - DAY / 4);
  await recomputeProducts(db, products.map((p) => p.id), "Scheduled refresh");

  const cleaned = await db.batch([
    db.stmt("DELETE FROM rate_limits WHERE window_ends_at < ?", now),
    db.stmt("DELETE FROM email_otps WHERE expires_at < ?", now - DAY),
    db.stmt("DELETE FROM user_sessions WHERE expires_at < ? OR revoked_at < ?", now, now - 30 * DAY),
    db.stmt("DELETE FROM carts WHERE user_id IS NULL AND updated_at < ?", now - 30 * DAY),
    db.stmt("DELETE FROM notifications WHERE created_at < ?", now - policy.notificationRetentionDays * DAY),
    db.stmt("DELETE FROM email_log WHERE created_at < ?", now - 90 * DAY),
    db.stmt("DELETE FROM users WHERE email_verified_at IS NULL AND created_at < ? AND NOT EXISTS (SELECT 1 FROM email_otps o WHERE o.user_id = users.id)", now - 7 * DAY),
  ]);
  return `${products.length} products rescored, ${swept} unused images removed, ${cleaned.reduce((n, r) => n + r.meta.changes, 0)} expired rows removed`;
}

/** Runs under a lease so only one request does the work. */
export async function maintenanceTick(c: Ctx, force = false): Promise<string | null> {
  const { db } = c.var;
  const now = Date.now();
  const acquired = await db.run(
    "INSERT INTO job_runs (job, last_run_at, lease_until) VALUES ('maintenance', 0, ?1) ON CONFLICT (job) DO UPDATE SET lease_until = ?1 WHERE lease_until < ?2 AND (?3 OR last_run_at < ?4)", now + 120_000, now, force, now - INTERVAL);
  if (!acquired) return null;
  let detail = "Failed";
  try {
    detail = await runMaintenance(c);
    return detail;
  } finally {
    await db.run("UPDATE job_runs SET last_run_at = ?, lease_until = 0, detail = ? WHERE job = 'maintenance'", Date.now(), detail);
  }
}

/** Pages Functions have no cron trigger, so ordinary traffic keeps the schedule after the response is sent. */
export function scheduleMaintenance(c: Ctx): void {
  if (Date.now() < nextCheck) return;
  nextCheck = Date.now() + 5 * 60_000;
  background(c, () => maintenanceTick(c));
}

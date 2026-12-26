import { Hono } from "hono";
import type { AppEnv } from "../env";
import { newId } from "../lib/crypto";
import { limit } from "../lib/ratelimit";
import { email, readBody, z } from "../lib/validate";

/** Public newsletter sign-up. The answer is the same whether or not the address was known. */
export const newsletter = new Hono<AppEnv>();

newsletter.post("/newsletter", async (c) => {
  const body = await readBody(c, z.object({ email }));
  await limit(c, "newsletter", body.email);
  const now = Date.now();
  await c.var.db.run(
    "INSERT INTO newsletter_subscribers (id, email, status, created_at, updated_at) VALUES (?,?,'subscribed',?,?) ON CONFLICT (email) DO UPDATE SET status = 'subscribed', updated_at = excluded.updated_at",
    newId("nls"), body.email, now, now,
  );
  return c.json({ ok: true, message: "Thank you. You are on the list." }, 201);
});

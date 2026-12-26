import { Hono } from "hono";
import { hasPermission } from "../../shared/domain";
import { isDistrict } from "../../shared/locations";
import { DEFAULT_SETTINGS, PAGE_KEYS, type PageKey } from "../../shared/settings";
import type { AppEnv, Ctx } from "../env";
import { paged, readPage } from "../lib/db";
import { background } from "../lib/email";
import { notFound } from "../lib/errors";
import { mediaUrl } from "../lib/media";
import { notifyStmt } from "../lib/notify";
import { limit } from "../lib/ratelimit";
import { csrfToken, requireUser } from "../lib/session";
import { getSettings } from "../lib/settings";
import { id, readBody, text, z } from "../lib/validate";
import { cardsByIds, PUBLIC_SQL, STORE_CARD_SQL, toStoreCard, type StoreCardRow } from "../services/cards";
import { findCart } from "../services/cart";
import { homepage } from "../services/home";
import { shippingOptions } from "../services/pricing";
import { listProducts, recordQuery, relatedSearches, suggest } from "../services/search";
import { bumpStat } from "../services/stats";

export const storefront = new Hono<AppEnv>();

storefront.get("/session", async (c) => {
  const { user, db } = c.var;
  const [settings, cart] = await Promise.all([getSettings(db), findCart(c)]);
  const [cartCount, unread] = await Promise.all([
    cart ? db.one<{ n: number }>("SELECT COALESCE(SUM(quantity), 0) n FROM cart_items WHERE cart_id = ?", cart.id) : null,
    user ? db.one<{ notifications: number; messages: number; store_messages: number; wishlist: number }>(
      `SELECT (SELECT COUNT(*) FROM notifications WHERE user_id = ?1 AND read_at IS NULL) notifications, (SELECT COALESCE(SUM(buyer_unread), 0) FROM conversations WHERE buyer_id = ?1) messages,
              (SELECT COALESCE(SUM(seller_unread), 0) FROM conversations WHERE store_id = ?2) store_messages, (SELECT COUNT(*) FROM wishlists WHERE user_id = ?1) wishlist`, user.id, user.storeId) : null,
  ]);
  const { siteName, tagline, supportEmail, supportPhone, officeAddress, allowGuestCheckout, maintenanceMessage } = settings.site;
  // The store logo replaces the default mark in the header and footer. Null means the mark stays.
  const logo = await db.one<{ logo_key: string | null }>("SELECT m.object_key logo_key FROM seller_stores s LEFT JOIN media_assets m ON m.id = s.logo_asset_id LIMIT 1");
  return c.json({
    user: user && {
      id: user.id, email: user.email, fullName: user.fullName, phone: user.phone, preferredDistrict: user.preferredDistrict, roleName: user.roleName, permissions: user.permissions,
      store: user.storeId ? { id: user.storeId, slug: user.storeSlug, name: user.storeName, status: user.storeStatus } : null,
    },
    csrfToken: user ? await csrfToken(c, user.sessionId) : "guest",
    counts: { cart: cartCount?.n ?? 0, notifications: unread?.notifications ?? 0, messages: unread?.messages ?? 0, storeMessages: unread?.store_messages ?? 0, wishlist: unread?.wishlist ?? 0 },
    site: { siteName, tagline, supportEmail, supportPhone, officeAddress, allowGuestCheckout, maintenanceMessage, titleSuffix: settings.seo.titleSuffix, logoUrl: mediaUrl(logo?.logo_key) },
    policy: { defaultReturnDays: settings.policy.defaultReturnDays },
    announcements: await siteAnnouncements(c),
  });
});

/** Announcements bar + modal for this visitor: resolved, window-checked, image turned into a URL. */
async function siteAnnouncements(c: Ctx): Promise<{ bar: { text: string; link: string } | null; modal: { type: "promotion" | "warning"; title: string; message: string; image: string; link: string; frequency: "session" | "period"; periodHours: number } | null }> {
  const { announcements } = await getSettings(c.var.db, true);
  const now = Date.now();
  const bar = announcements.bar.enabled && announcements.bar.text.trim() ? { text: announcements.bar.text, link: announcements.bar.link } : null;
  const m = announcements.modal;
  if (!m.enabled || !m.title || !m.message || (m.startsAt !== 0 && m.startsAt > now) || (m.endsAt !== 0 && m.endsAt < now)) return { bar, modal: null };
  let image = "";
  if (m.imageAssetId) {
    const asset = await c.var.db.one<{ object_key: string } | null>("SELECT object_key FROM media_assets WHERE id = ?", m.imageAssetId);
    image = asset ? mediaUrl(asset.object_key) ?? "" : "";
  }
  return { bar, modal: { type: m.type, title: m.title, message: m.message, image, link: m.link, frequency: m.frequency, periodHours: m.periodHours } };
}

/** One editable public page: the published copy, or the built-in default until an admin publishes. */
storefront.get("/pages/:slug", async (c) => {
  const slug = c.req.param("slug");
  if (!PAGE_KEYS.includes(slug as PageKey)) throw notFound("Page");
  const { pages, site, policy } = await getSettings(c.var.db, true);
  const key = slug as PageKey;
  const stored = pages[key];
  const fallback = DEFAULT_SETTINGS.pages[key];
  const tokens: Record<string, string> = {
    siteName: site.siteName,
    returnDays: String(policy.defaultReturnDays),
  };
  const fill = (value: string): string => value.replace(/\{\{(\w+)\}\}/g, (match, name: string) => tokens[name] ?? match);
  return c.json({
    slug: key,
    title: fill(stored.publishedTitle || fallback.title),
    content: fill(stored.publishedContent || fallback.content),
    updatedAt: stored.updatedAt || 0,
  });
});

storefront.get("/home", async (c) => c.json(await homepage(c, c.req.query("district") ?? c.var.user?.preferredDistrict ?? "", (c.req.query("recent") ?? "").split(",").filter(Boolean))));

storefront.get("/categories", async (c) => {
  const rows = await c.var.db.all<{ id: string; parent_id: string | null; name: string; slug: string; icon: string; description: string; count: number }>(
    `SELECT c.id, c.parent_id, c.name, c.slug, c.icon, c.description, COALESCE(n.count, 0) count FROM categories c
     LEFT JOIN (SELECT p.category_id, COUNT(*) count FROM products p JOIN seller_stores s ON s.id = p.store_id WHERE ${PUBLIC_SQL} GROUP BY p.category_id) n ON n.category_id = c.id
     WHERE c.is_active = 1 ORDER BY c.position, c.name`,
  );
  const children = (parent: string) => rows.filter((r) => r.parent_id === parent).map(({ parent_id: _, ...r }) => r);
  return c.json(rows.filter((r) => !r.parent_id).map(({ parent_id: _, ...r }) => { const kids = children(r.id); return { ...r, count: r.count + kids.reduce((s, k) => s + k.count, 0), children: kids }; }));
});

storefront.get("/brands", async (c) => c.json((await c.var.db.all<{ logoKey: string | null }>(
  `SELECT b.id, b.name, b.slug, b.description, b.website, b.is_featured isFeatured, COALESCE(m.thumb_key, m.object_key) logoKey,
          (SELECT COUNT(*) FROM products p JOIN seller_stores s ON s.id = p.store_id WHERE p.brand_id = b.id AND ${PUBLIC_SQL}) count
   FROM brands b LEFT JOIN media_assets m ON m.id = b.logo_asset_id WHERE b.is_active = 1 ORDER BY b.name`)).map(({ logoKey, ...b }) => ({ ...b, logo: mediaUrl(logoKey) }))));

storefront.get("/products", async (c) => {
  const query = c.req.query();
  if (query.q) await limit(c, "search");
  const result = await listProducts(c, query);
  if (result.query && result.page === 1 && query.track === "1") background(c, () => recordQuery(c.var.db, result.query, result.total));
  return c.json({ ...result, related: result.query ? await relatedSearches(c.var.db, result.query) : [] });
});

storefront.get("/products/by-ids", async (c) => c.json(await cardsByIds(c.var.db, (c.req.query("ids") ?? "").split(",").filter(Boolean).slice(0, 24))));
storefront.get("/search/suggest", async (c) => {
  await limit(c, "search");
  return c.json(await suggest(c, c.req.query("q") ?? ""));
});

interface ProductRow extends Record<string, unknown> { id: string; store_id: string; owner_id: string; status: string; store_status: string; category_id: string; category_parent: string | null }

storefront.get("/products/:slug", async (c) => {
  const { db, user } = c.var;
  const p = await db.one<ProductRow>(
    `SELECT p.*, b.name brand, b.slug brand_slug, c.name category, c.slug category_slug, c.parent_id category_parent, pc.name parent_name, pc.slug parent_slug, s.owner_id, s.status store_status
     FROM products p JOIN categories c ON c.id = p.category_id LEFT JOIN categories pc ON pc.id = c.parent_id LEFT JOIN brands b ON b.id = p.brand_id JOIN seller_stores s ON s.id = p.store_id WHERE p.slug = ?`, c.req.param("slug"),
  );
  const visible = p && ((p.status === "published" && p.store_status === "approved") || p.owner_id === user?.id || hasPermission(user?.permissions, "products.view"));
  if (!p || !visible) throw notFound("Product");
  const district = c.req.query("district") ?? "";
  const [images, variants, specs, stores, areas, flags, related, moreFromStore] = await db.many<[{ key: string; thumb: string | null; alt: string; id: string }, Record<string, unknown>, Record<string, unknown>, StoreCardRow & { return_policy: string; return_window_days: number; closed_message: string; handling_days: number }, { district: string }, { wished: number; following: number }, { id: string }, { id: string }]>(
    db.stmt("SELECT m.id, m.object_key key, m.thumb_key thumb, i.alt FROM product_images i JOIN media_assets m ON m.id = i.asset_id WHERE i.product_id = ? ORDER BY i.position", p.id),
    db.stmt("SELECT v.id, v.name, v.sku, v.price_minor listPrice, COALESCE(v.sale_price_minor, v.price_minor) price, MAX(i.on_hand - i.reserved, 0) stock, m.object_key image_key FROM product_variants v JOIN product_inventory i ON i.variant_id = v.id LEFT JOIN media_assets m ON m.id = v.image_asset_id WHERE v.product_id = ? AND v.is_active = 1 ORDER BY v.position, v.id", p.id),
    db.stmt("SELECT spec_key key, label, value, unit FROM product_specs WHERE product_id = ? ORDER BY position, label", p.id),
    db.stmt(STORE_CARD_SQL.replace("s.approved_at,", "s.approved_at, s.return_policy, s.return_window_days, s.closed_message, s.handling_days,") + " WHERE s.id = ?", p.store_id),
    db.stmt("SELECT district FROM product_shipping_areas WHERE product_id = ? ORDER BY district", p.id),
    db.stmt("SELECT EXISTS (SELECT 1 FROM wishlists WHERE user_id = ?1 AND product_id = ?2) wished", user?.id ?? "", p.id),
    db.stmt(
      `SELECT p.id FROM products p JOIN seller_stores s ON s.id = p.store_id JOIN categories k ON k.id = p.category_id LEFT JOIN product_rankings pr ON pr.product_id = p.id
       WHERE ${PUBLIC_SQL} AND p.id <> ? AND p.available_stock > 0 AND (p.category_id = ? OR COALESCE(k.parent_id, k.id) = ?) ORDER BY p.category_id = ? DESC, pr.score DESC, p.seq DESC LIMIT 8`, p.id, p.category_id, p.category_parent ?? p.category_id, p.category_id),
    db.stmt(`SELECT p.id FROM products p JOIN seller_stores s ON s.id = p.store_id LEFT JOIN product_rankings pr ON pr.product_id = p.id WHERE ${PUBLIC_SQL} AND p.store_id = ? AND p.id <> ? AND p.available_stock > 0 ORDER BY pr.score DESC, p.seq DESC LIMIT 6`, p.store_id, p.id),
  );
  const cards = new Map((await cardsByIds(db, [...new Set([...related, ...moreFromStore].map((r) => r.id))])).map((x) => [x.id, x]));
  const store = stores[0]!;
  return c.json({
    id: p.id, slug: p.slug, name: p.name, modelNumber: p.model_number, summary: p.summary, description: p.description, condition: p.condition, conditionNote: p.condition_note, warranty: p.warranty, shippingNote: p.shipping_note,
    datasheetUrl: p.datasheet_url, documentationUrl: p.documentation_url, isReturnable: Boolean(p.is_returnable), status: p.status, price: p.price_minor, listPrice: p.list_price_minor, discountPercent: p.discount_percent, stock: p.available_stock,
    ratingAvg: p.rating_avg, ratingCount: p.rating_count, publishedAt: p.published_at, brand: p.brand ? { name: p.brand, slug: p.brand_slug } : null,
    category: { name: p.category, slug: p.category_slug }, parentCategory: p.parent_name ? { name: p.parent_name, slug: p.parent_slug } : null,
    images: images.map((i) => ({ id: i.id, url: mediaUrl(i.key), thumb: mediaUrl(i.thumb ?? i.key), alt: i.alt })),
    variants: variants.map(({ image_key, ...v }) => ({ ...v, image: mediaUrl(image_key as string | null) })), specs,
    shippingRestriction: p.shipping_mode === "all" ? null : { mode: p.shipping_mode, districts: areas.map((a) => a.district) },
    shipping: isDistrict(district) ? await shippingOptions(db, p.store_id, district, "", p.price_minor as number) : null,
    store: { ...toStoreCard(store), returnPolicy: store.return_policy, returnWindowDays: store.return_window_days, closedMessage: store.closed_message, handlingDays: store.handling_days },
    wished: Boolean(flags[0]?.wished), isOwner: p.owner_id === user?.id,
    related: related.map((r) => cards.get(r.id)).filter(Boolean), moreFromStore: moreFromStore.map((r) => cards.get(r.id)).filter(Boolean),
  });
});

/** One view per visitor, product and day. Repeats never reach the ranking inputs. */
storefront.post("/products/:id/view", async (c) => {
  const productId = c.req.param("id");
  const day = 86_400_000;
  background(c, async () => {
    const exists = await c.var.db.one("SELECT 1 FROM products WHERE id = ? AND status = 'published'", productId);
    if (!exists) return;
    const first = await c.var.db.run("INSERT INTO rate_limits (bucket, hits, window_ends_at) VALUES (?, 1, ?) ON CONFLICT (bucket) DO NOTHING", `view:${productId}:${c.var.ipHash}:${Math.floor(Date.now() / day)}`, Date.now() + day);
    if (first) await c.var.db.batch([bumpStat(c.var.db, productId, "views")]);
  });
  return c.json({ ok: true });
});

storefront.get("/products/:id/reviews", async (c) => {
  const { db } = c.var;
  const p = readPage(c.req.query(), 8, 20);
  const productId = c.req.param("id");
  const sort = c.req.query("sort") === "critical" ? "r.rating ASC, r.created_at DESC" : c.req.query("sort") === "positive" ? "r.rating DESC, r.created_at DESC" : "r.created_at DESC";
  const [rows, histogram] = await db.many<[Record<string, unknown> & { images: string }, { rating: number; n: number }]>(
    db.stmt(
      `SELECT r.id, r.rating, r.title, r.body, r.created_at createdAt, r.seller_response sellerResponse, r.seller_responded_at sellerRespondedAt, substr(u.full_name, 1, instr(u.full_name || ' ', ' ') - 1) author,
              (SELECT json_group_array(json_object('url', '/media/' || m.object_key, 'thumb', '/media/' || COALESCE(m.thumb_key, m.object_key))) FROM review_images ri JOIN media_assets m ON m.id = ri.asset_id WHERE ri.review_id = r.id) images
       FROM product_reviews r JOIN users u ON u.id = r.user_id WHERE r.product_id = ? AND r.status = 'visible' ORDER BY ${sort}, r.id LIMIT ? OFFSET ?`, productId, p.pageSize, p.offset),
    db.stmt("SELECT rating, COUNT(*) n FROM product_reviews WHERE product_id = ? AND status = 'visible' GROUP BY rating", productId),
  );
  return c.json({ ...paged(rows.map((r) => ({ ...r, verifiedPurchase: true, images: JSON.parse(r.images) as unknown[] })), histogram.reduce((s, h) => s + h.n, 0), p), histogram });
});

storefront.get("/products/:id/questions", async (c) => {
  const { db } = c.var;
  const p = readPage(c.req.query(), 10, 20);
  const productId = c.req.param("id");
  const author = "substr(u.full_name, 1, instr(u.full_name || ' ', ' ') - 1) author";
  const [rows, count] = await db.many<[Record<string, unknown> & { id: string }, { n: number }]>(
    db.stmt(`SELECT q.id, q.kind, q.body, q.is_seller isSeller, q.created_at createdAt, ${author} FROM product_questions q JOIN users u ON u.id = q.user_id WHERE q.product_id = ? AND q.parent_id IS NULL AND q.status = 'visible' ORDER BY q.created_at DESC LIMIT ? OFFSET ?`, productId, p.pageSize, p.offset),
    db.stmt("SELECT COUNT(*) n FROM product_questions WHERE product_id = ? AND parent_id IS NULL AND status = 'visible'", productId),
  );
  const replies = await db.all<Record<string, unknown> & { parentId: string }>(
    `SELECT q.id, q.parent_id parentId, q.body, q.is_seller isSeller, q.created_at createdAt, ${author} FROM product_questions q JOIN users u ON u.id = q.user_id WHERE q.parent_id IN (SELECT value FROM json_each(?)) AND q.status = 'visible' ORDER BY q.created_at`, JSON.stringify(rows.map((r) => r.id)));
  return c.json(paged(rows.map((r) => ({ ...r, replies: replies.filter((x) => x.parentId === r.id) })), count[0]?.n ?? 0, p));
});

storefront.post("/products/:id/questions", async (c) => {
  const user = requireUser(c);
  await limit(c, "post", user.id);
  const body = await readBody(c, z.object({ body: text("Message", 5, 1000), kind: z.enum(["question", "comment"]).default("question"), parentId: id.nullish() }));
  const { db } = c.var;
  const product = await db.one<{ id: string; slug: string; name: string; owner_id: string }>(`SELECT p.id, p.slug, p.name, s.owner_id FROM products p JOIN seller_stores s ON s.id = p.store_id WHERE p.id = ? AND ${PUBLIC_SQL}`, c.req.param("id"));
  if (!product) throw notFound("Product");
  const parent = body.parentId ? await db.one<{ id: string; user_id: string }>("SELECT id, user_id FROM product_questions WHERE id = ? AND product_id = ? AND parent_id IS NULL AND status = 'visible'", body.parentId, product.id) : null;
  if (body.parentId && !parent) throw notFound("Question");
  const isSeller = product.owner_id === user.id;
  const target = parent ? (isSeller ? parent.user_id : product.owner_id) : product.owner_id;
  await db.batch([
    db.stmt("INSERT INTO product_questions (id, product_id, user_id, parent_id, kind, body, is_seller, created_at) VALUES (?,?,?,?,?,?,?,?)", `qst_${crypto.randomUUID()}`, product.id, user.id, parent?.id ?? null, parent ? "reply" : body.kind, body.body, isSeller, Date.now()),
    ...(target === user.id ? [] : [notifyStmt(db, target, isSeller ? "customer" : "seller", { kind: "question", title: isSeller ? `The seller replied about ${product.name}` : `New ${parent ? "reply" : body.kind} about ${product.name}`, body: body.body, link: `/product/${product.slug}#questions` })]),
  ]);
  return c.json({ ok: true }, 201);
});

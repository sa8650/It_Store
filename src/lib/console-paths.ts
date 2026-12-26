/**
 * Old /seller and /admin addresses mapped to the Store Console. Bookmarks keep working through a
 * redirect, and the same mapping is used to rewrite links, so the two lists must stay in step with routes.tsx.
 */
const SELLER: Record<string, string> = {
  products: "products", orders: "orders", inventory: "inventory", messages: "messages", questions: "questions",
  reviews: "reviews", coupons: "coupons", promotions: "promotions", shipping: "shipping", payments: "payments",
  store: "store", analytics: "reports", notifications: "activity/inbox",
};
const ADMIN: Record<string, string> = {
  customers: "customers", products: "products", categories: "categories", brands: "brands", search: "reports/search",
  reviews: "reviews/moderation", reports: "reports/moderation", orders: "orders", shipping: "shipping", coupons: "coupons",
  support: "support", banners: "homepage", notices: "notices", pages: "pages", notifications: "activity/email",
  settings: "system", security: "staff", audit: "activity", setup: "system/setup",
};

export function consolePath(path: string): string {
  const m = /^\/(seller|admin)(\/[^?#]*)?((?:[?#].*)?)$/.exec(path);
  if (!m) return path;
  const area = m[1]!;
  const rest = (m[2] ?? "").replace(/^\//, "").replace(/\/$/, "");
  const tail = m[3] ?? "";
  if (!rest) return `/console${tail}`;
  const [first = "", ...after] = rest.split("/");
  if (area === "admin" && first === "stores") return `/console${tail}`;
  const table = area === "seller" ? SELLER : ADMIN;
  const target = table[first];
  if (!target) return `/console/${rest}${tail}`;
  return `/console/${target}${after.length ? `/${after.join("/")}` : ""}${tail}`;
}

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../shared/settings";
import { scoreProduct, type ProductSignals } from "../server/services/ranking";
import { listProduct, openShop, superAdmin, World, type Client, type Listed, type Shop } from "./harness";

const weights = DEFAULT_SETTINGS.ranking;

describe("product formula", () => {
  const product = (s: Partial<ProductSignals> = {}): ProductSignals => ({ reviewers: 0, ratingSum: 0, sellerScore: 80, buyers: 0, units: 0, views: 0, orders: 0, peerPrice: null, price: 65_000, coverage: 1, images: 3, descriptionLength: 400, specs: 5, hasBrand: true, hasModel: true, hasDatasheet: true, ageDays: 10, discount: 0, overridePoints: 0, ...s });
  it("penalises unreliable sellers and rewards fair prices", () => {
    const base = scoreProduct(product(), weights).score;
    expect(scoreProduct(product({ sellerScore: 30 }), weights).score).toBeLessThan(base);
    expect(scoreProduct(product({ peerPrice: 80_000 }), weights).score).toBeGreaterThan(base);
    expect(scoreProduct(product({ peerPrice: 50_000 }), weights).score).toBeLessThan(base);
  });
});

describe("product views", () => {
  let w: World;
  let admin: Client;
  let shop: Shop;
  let board: Listed;
  beforeAll(async () => {
    w = await World.create();
    admin = await superAdmin(w);
    shop = await openShop(w, admin, "Volt House");
    board = await listProduct(w, shop, {}, { stock: 100 });
  });
  afterAll(() => w.close());

  it("counts one view per visitor and day", async () => {
    const day = async () => (await w.one("SELECT COALESCE(SUM(views), 0) n FROM product_daily_stats WHERE product_id = ?", board.id)).n;
    const before = await day();
    const c = w.visitor();
    for (let i = 0; i < 5; i++) await c.ok("POST", `/products/${board.id}/view`);
    expect(await day()).toBe(before + 1);
  });
});

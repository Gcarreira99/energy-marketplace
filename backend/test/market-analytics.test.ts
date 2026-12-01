import assert from "node:assert/strict";
import { test } from "node:test";
import { MarketActivity } from "../src/modules/marketplace/entities/market-activity.entity";
import { summarizeMarket } from "../src/modules/marketplace/services/market-analytics";

const NOW = new Date("2026-12-01T18:30:00Z");
const SELLER_A = "0x00000000000000000000000000000000000000Aa";
const SELLER_B = "0x00000000000000000000000000000000000000Bb";
let nextId = 1;

function activity(
  kind: MarketActivity["kind"],
  seller: string,
  quantity: number,
  priceWei: bigint,
  at: string,
): MarketActivity {
  const id = nextId++;
  return {
    id,
    kind,
    orderId: String(id),
    seller,
    buyer: kind === "purchased" ? "0x00000000000000000000000000000000000000Cc" : null,
    quantity: String(quantity),
    priceWei: priceWei.toString(),
    blockNumber: id,
    blockTimestamp: String(Date.parse(at) / 1000),
    txHash: `0x${id}`,
    logIndex: 0,
  };
}

test("an empty market has zero volume and no average price", () => {
  const summary = summarizeMarket([], 0, NOW);
  assert.equal(summary.trades, 0);
  assert.equal(summary.volumeWei, "0");
  assert.equal(summary.averagePriceWeiPerKwh, null);
  assert.equal(summary.volumeByHour.length, 24);
  assert.equal(summary.volumeByHour.at(-1)?.hourStart, "2026-12-01T18:00:00.000Z");
});

test("purchases add up to volume, average price, top sellers and hourly buckets", () => {
  const summary = summarizeMarket([
    activity("created", SELLER_A, 4, 400n, "2026-12-01T17:05:00Z"),
    activity("purchased", SELLER_A, 4, 400n, "2026-12-01T17:10:00Z"),
    activity("purchased", SELLER_A.toLowerCase(), 2, 300n, "2026-12-01T18:10:00Z"),
    activity("purchased", SELLER_B, 3, 900n, "2026-12-01T18:20:00Z"),
    activity("cancelled", SELLER_B, 1, 100n, "2026-12-01T18:25:00Z"),
    // Older than the 24-hour window: counted in totals, not in the buckets.
    activity("purchased", SELLER_B, 1, 100n, "2026-11-29T10:00:00Z"),
  ], 2, NOW);

  assert.equal(summary.trades, 4);
  assert.equal(summary.listings, 1);
  assert.equal(summary.cancellations, 1);
  assert.equal(summary.activeOffers, 2);
  assert.equal(summary.volumeKwh, 10);
  assert.equal(summary.volumeWei, "1700");
  assert.equal(summary.averagePriceWeiPerKwh, "170");

  assert.deepEqual(summary.topSellers.map((seller) => [seller.seller, seller.kwhSold, seller.earnedWei]), [
    [SELLER_A.toLowerCase(), 6, "700"],
    [SELLER_B.toLowerCase(), 4, "1000"],
  ]);

  const lastTwo = summary.volumeByHour.slice(-2);
  assert.deepEqual(lastTwo.map((bucket) => [bucket.hourStart, bucket.trades, bucket.kwh, bucket.wei]), [
    ["2026-12-01T17:00:00.000Z", 1, 4, "400"],
    ["2026-12-01T18:00:00.000Z", 2, 5, "1200"],
  ]);
  assert.equal(summary.volumeByHour.reduce((sum, bucket) => sum + bucket.trades, 0), 3);
});

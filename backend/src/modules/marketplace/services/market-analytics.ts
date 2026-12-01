import { MarketActivity } from "../entities/market-activity.entity";

export type SellerStats = {
  seller: string;
  trades: number;
  kwhSold: number;
  earnedWei: string;
};

export type VolumeBucket = {
  hourStart: string;
  trades: number;
  kwh: number;
  wei: string;
};

export type MarketAnalytics = {
  trades: number;
  listings: number;
  cancellations: number;
  activeOffers: number;
  volumeKwh: number;
  volumeWei: string;
  averagePriceWeiPerKwh: string | null;
  topSellers: SellerStats[];
  volumeByHour: VolumeBucket[];
};

const TOP_SELLERS = 5;
const VOLUME_HOURS = 24;
const HOUR_MS = 60 * 60 * 1000;

// Rolls the indexed activity up into the dashboard's market figures.
export function summarizeMarket(
  activity: MarketActivity[],
  activeOffers: number,
  now: Date,
): MarketAnalytics {
  const purchases = activity.filter((entry) => entry.kind === "purchased");
  let volumeKwh = 0;
  let volumeWei = 0n;
  const sellers = new Map<string, { trades: number; kwhSold: number; earnedWei: bigint }>();

  const currentHour = Math.floor(now.getTime() / HOUR_MS) * HOUR_MS;
  const firstHour = currentHour - (VOLUME_HOURS - 1) * HOUR_MS;
  const buckets = Array.from({ length: VOLUME_HOURS }, (_, index) => ({
    hourStart: firstHour + index * HOUR_MS,
    trades: 0,
    kwh: 0,
    wei: 0n,
  }));

  for (const purchase of purchases) {
    const kwh = Number(purchase.quantity);
    const wei = BigInt(purchase.priceWei);
    volumeKwh += kwh;
    volumeWei += wei;

    // Addresses arrive checksummed; group them case-insensitively.
    const key = purchase.seller.toLowerCase();
    const seller = sellers.get(key) ?? { trades: 0, kwhSold: 0, earnedWei: 0n };
    seller.trades += 1;
    seller.kwhSold += kwh;
    seller.earnedWei += wei;
    sellers.set(key, seller);

    const index = Math.floor((Number(purchase.blockTimestamp) * 1000 - firstHour) / HOUR_MS);
    if (index >= 0 && index < VOLUME_HOURS) {
      buckets[index].trades += 1;
      buckets[index].kwh += kwh;
      buckets[index].wei += wei;
    }
  }

  const topSellers = [...sellers.entries()]
    .sort(([, a], [, b]) => b.kwhSold - a.kwhSold || (b.earnedWei > a.earnedWei ? 1 : -1))
    .slice(0, TOP_SELLERS)
    .map(([seller, stats]) => ({
      seller,
      trades: stats.trades,
      kwhSold: stats.kwhSold,
      earnedWei: stats.earnedWei.toString(),
    }));

  return {
    trades: purchases.length,
    listings: activity.filter((entry) => entry.kind === "created").length,
    cancellations: activity.filter((entry) => entry.kind === "cancelled").length,
    activeOffers,
    volumeKwh,
    volumeWei: volumeWei.toString(),
    averagePriceWeiPerKwh: volumeKwh > 0 ? (volumeWei / BigInt(volumeKwh)).toString() : null,
    topSellers,
    volumeByHour: buckets.map((bucket) => ({
      hourStart: new Date(bucket.hourStart).toISOString(),
      trades: bucket.trades,
      kwh: bucket.kwh,
      wei: bucket.wei.toString(),
    })),
  };
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { useRealtime } from "@/lib/realtime";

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

// Market activity is pushed over the realtime socket; poll only while it is down.
const FALLBACK_REFRESH_INTERVAL_MS = 15_000;

export function useMarketAnalytics() {
  const [analytics, setAnalytics] = useState<MarketAnalytics | null>(null);

  const refresh = useCallback(() => {
    const apiUrl = process.env.NEXT_PUBLIC_MARKETPLACE_API_URL ?? "http://localhost:3001";
    fetch(`${apiUrl}/v1/marketplace/analytics`)
      .then((response) => {
        if (!response.ok) throw new Error("Analytics API unavailable");
        return response.json() as Promise<MarketAnalytics>;
      })
      .then(setAnalytics)
      .catch(() => undefined);
  }, []);

  const isLive = useRealtime((event) => {
    if (event === "market.activity") refresh();
  });

  useEffect(() => {
    refresh();
    if (isLive) return;
    const interval = setInterval(refresh, FALLBACK_REFRESH_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [isLive, refresh]);

  return analytics;
}

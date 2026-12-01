"use client";

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  ReferenceLine,
} from "recharts";
import { useAccount, useConnect, useDisconnect } from "wagmi";
import { SupplyDemandChart, TradingVolumeChart } from "@/components/AnalyticsCharts";
import { EnergySimulation } from "@/components/EnergySimulation";
import { OnchainMarketplace } from "@/components/OnchainMarketplace";
import { TransactionHistory } from "@/components/TransactionHistory";
import { formatEther } from "viem";
import { useMarketAnalytics } from "@/lib/analytics";
import { nativeSymbol, targetChain } from "@/lib/wagmi";
import { useRealtime } from "@/lib/realtime";
import { formatEthPerKwh, useSimulation, useSimulationFeed } from "@/lib/simulation";

function shortAddress(value: string) {
  return `${value.slice(0, 6)}...${value.slice(-4)}`;
}

// Charts read better in micro-units: the default base price is 100 µETH (or µPOL) per kWh.
function weiToMicroEth(wei: string) {
  return Number(BigInt(wei)) / 1e12;
}

function formatSimulatedHour(value: string) {
  return new Date(value).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
}

export default function Home() {
  const { address, isConnected } = useAccount();
  const { connect, connectors } = useConnect();
  const { disconnect } = useDisconnect();
  const isLive = useRealtime();
  useSimulationFeed();
  const { state: simulation, history } = useSimulation();
  const price = simulation?.price;
  const priceChange = price
    ? (Number(BigInt(price.weiPerKwh)) / Number(BigInt(price.baseWeiPerKwh)) - 1) * 100
    : 0;
  const priceHistory = history.map((entry) => ({
    time: formatSimulatedHour(entry.simulatedTime),
    price: weiToMicroEth(entry.priceWeiPerKwh),
  }));

  const analytics = useMarketAnalytics();
  const topSeller = analytics?.topSellers[0];
  const peakDemand = history.reduce<(typeof history)[number] | null>(
    (peak, entry) => (!peak || entry.consumptionKw > peak.consumptionKw ? entry : peak),
    null,
  );
  const producers = [...(simulation?.households ?? [])]
    .filter((household) => household.generatedKwh > 0)
    .sort((a, b) => b.generatedKwh - a.generatedKwh)
    .slice(0, 3);

  function connectWallet() {
    const connector = connectors.find((candidate) => candidate.id === "mock") ?? connectors[0];
    if (connector) connect({ connector, chainId: targetChain.id });
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 antialiased">
      <header className="border-b border-slate-200 bg-white/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-6 py-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.24em] text-slate-500">
              Energy Marketplace
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
              Market dashboard
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span
              title={isLive ? "Receiving live updates" : "Live updates unavailable; refreshing periodically"}
              className={`flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold ${isLive ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}
            >
              <span className={`h-2 w-2 rounded-full ${isLive ? "animate-pulse bg-emerald-500" : "bg-amber-500"}`} />
              {isLive ? "Live" : "Reconnecting"}
            </span>
            <button onClick={() => document.getElementById("onchain-marketplace")?.scrollIntoView({ behavior: "smooth" })} className="rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800">
              Create offer
            </button>
            <button onClick={isConnected ? () => disconnect() : connectWallet} className="rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-slate-400">
              {isConnected ? `${address?.slice(0, 6)}...${address?.slice(-4)}` : "Connect wallet"}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-8">
        <OnchainMarketplace />
        <section className="grid gap-6 md:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <div className="space-y-6">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm shadow-slate-200/50">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="text-sm font-medium text-slate-500">Live market summary</p>
                  <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
                    Real-time energy pricing and capacity
                  </h2>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-3xl bg-slate-50 p-4">
                    <p className="text-sm text-slate-500">Market price</p>
                    <p className="mt-2 text-xl font-semibold">{price ? formatEthPerKwh(price.weiPerKwh) : "-"}</p>
                    {price && (
                      <p className={`mt-1 text-xs font-medium ${priceChange > 0 ? "text-rose-600" : priceChange < 0 ? "text-emerald-600" : "text-slate-500"}`}>
                        {priceChange >= 0 ? "+" : ""}{priceChange.toFixed(1)}% vs base · {price.imbalanceKw >= 0 ? "shortage" : "surplus"} {Math.abs(price.imbalanceKw).toFixed(1)} kW
                      </p>
                    )}
                  </div>
                  <div className="rounded-3xl bg-slate-50 p-4">
                    <p className="text-sm text-slate-500">Households</p>
                    <p className="mt-2 text-xl font-semibold">{simulation ? simulation.households.length : "-"}</p>
                  </div>
                  <div className="rounded-3xl bg-slate-50 p-4">
                    <p className="text-sm text-slate-500">Cleared volume</p>
                    <p className="mt-2 text-xl font-semibold">{analytics ? `${analytics.volumeKwh} kWh` : "-"}</p>
                    {analytics && (
                      <p className="mt-1 text-xs font-medium text-slate-500">
                        {analytics.trades} trade{analytics.trades === 1 ? "" : "s"} · {analytics.activeOffers} open offer{analytics.activeOffers === 1 ? "" : "s"}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,0.25fr)]">
              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm shadow-slate-200/50">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-slate-500">Market trend</p>
                    <h2 className="mt-2 text-xl font-semibold tracking-tight text-slate-900">
                      Price over the simulated day
                    </h2>
                    <p className="mt-1 text-xs text-slate-400">Base price + k × (demand - supply)</p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-medium text-slate-600">
                    µ{nativeSymbol} / kWh
                  </span>
                </div>

                <div className="mt-6 h-[320px] min-h-[320px] min-w-0 w-full">
                  <ResponsiveContainer
                    width="100%"
                    height="100%"
                    minWidth={0}
                    minHeight={0}
                    initialDimension={{ width: 640, height: 320 }}
                  >
                    <LineChart data={priceHistory} margin={{ top: 12, right: 12, left: -8, bottom: 0 }}>
                      <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" />
                      <XAxis dataKey="time" stroke="#64748b" minTickGap={24} />
                      <YAxis stroke="#64748b" domain={["auto", "auto"]} />
                      <Tooltip formatter={(value) => [`${Number(value ?? 0).toFixed(1)} µ${nativeSymbol}/kWh`, "Price"]} />
                      {price && (
                        <ReferenceLine y={weiToMicroEth(price.baseWeiPerKwh)} stroke="#94a3b8" strokeDasharray="4 4" label={{ value: "Base", position: "insideTopRight", fill: "#64748b", fontSize: 12 }} />
                      )}
                      <Line type="monotone" dataKey="price" stroke="#2563eb" strokeWidth={3} dot={false} isAnimationActive={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="space-y-6">
                <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm shadow-slate-200/50">
                  <p className="text-sm font-medium text-slate-500">Fast facts</p>
                  <dl className="mt-6 grid gap-4">
                    <div className="rounded-3xl bg-slate-50 p-4">
                      <dt className="text-sm text-slate-500">Top seller</dt>
                      <dd className="mt-2 text-lg font-semibold">{topSeller ? shortAddress(topSeller.seller) : "No sales yet"}</dd>
                      {topSeller && <dd className="text-xs text-slate-500">{topSeller.kwhSold} kWh sold</dd>}
                    </div>
                    <div className="rounded-3xl bg-slate-50 p-4">
                      <dt className="text-sm text-slate-500">Peak demand</dt>
                      <dd className="mt-2 text-lg font-semibold">{peakDemand ? `${peakDemand.consumptionKw.toFixed(1)} kW` : "-"}</dd>
                      {peakDemand && <dd className="text-xs text-slate-500">at {formatSimulatedHour(peakDemand.simulatedTime)}</dd>}
                    </div>
                    <div className="rounded-3xl bg-slate-50 p-4">
                      <dt className="text-sm text-slate-500">Average trade price</dt>
                      <dd className="mt-2 text-lg font-semibold">
                        {analytics?.averagePriceWeiPerKwh ? formatEthPerKwh(analytics.averagePriceWeiPerKwh) : "No trades yet"}
                      </dd>
                      {analytics && analytics.trades > 0 && (
                        <dd className="text-xs text-slate-500">{formatEther(BigInt(analytics.volumeWei))} {nativeSymbol} traded</dd>
                      )}
                    </div>
                  </dl>
                </div>

                <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm shadow-slate-200/50">
                  <p className="text-sm font-medium text-slate-500">Top producers</p>
                  <div className="mt-5 space-y-3">
                    {producers.length === 0 && <p className="text-sm text-slate-500">No solar generated yet.</p>}
                    {producers.map((producer) => (
                      <div key={producer.id} className="rounded-3xl bg-slate-50 px-4 py-3">
                        <p className="font-semibold text-slate-900">{producer.name}</p>
                        <p className="mt-1 text-sm text-slate-500">
                          <span className="font-semibold text-slate-700">{producer.generatedKwh.toFixed(0)} kWh</span> from {producer.solarCapacityKw} kW solar
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid gap-6">
              <SupplyDemandChart history={history} />
              <TradingVolumeChart buckets={analytics?.volumeByHour ?? []} />
            </div>
          </div>

          <aside className="space-y-6">
            <EnergySimulation />

            <TransactionHistory />
          </aside>
        </section>
      </main>
    </div>
  );
}

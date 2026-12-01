"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatEther } from "viem";
import type { VolumeBucket } from "@/lib/analytics";
import type { SimulationHistoryEntry } from "@/lib/simulation";
import { nativeSymbol } from "@/lib/wagmi";

// Categorical slots 1 and 2 of the validated chart palette (blue, orange).
const SUPPLY_COLOR = "#257de0";
const DEMAND_COLOR = "#f47230";
const AXIS_COLOR = "#64748b";
const GRID_COLOR = "#e2e8f0";

function formatSimulatedHour(value: string) {
  return new Date(value).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
}

function formatLocalHour(value: string) {
  return new Date(value).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

function ChartCard({ eyebrow, title, unit, children }: { eyebrow: string; title: string; unit: string; children: React.ReactNode }) {
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm shadow-slate-200/50">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-slate-500">{eyebrow}</p>
          <h2 className="mt-2 text-xl font-semibold tracking-tight text-slate-900">{title}</h2>
        </div>
        <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-sm font-medium text-slate-600">{unit}</span>
      </div>
      <div className="mt-6 h-[260px] min-h-[260px] min-w-0 w-full">
        <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0} initialDimension={{ width: 480, height: 260 }}>
          {children as React.ReactElement}
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function SupplyDemandChart({ history }: { history: SimulationHistoryEntry[] }) {
  const data = history.map((entry) => ({
    time: formatSimulatedHour(entry.simulatedTime),
    supply: entry.generationKw,
    demand: entry.consumptionKw,
  }));

  return (
    <ChartCard eyebrow="Energy generation" title="Supply vs demand over the simulated day" unit="kW">
      <LineChart data={data} margin={{ top: 12, right: 12, left: -8, bottom: 0 }}>
        <CartesianGrid stroke={GRID_COLOR} strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="time" stroke={AXIS_COLOR} minTickGap={24} />
        <YAxis stroke={AXIS_COLOR} />
        <Tooltip formatter={(value, name) => [`${Number(value ?? 0).toFixed(1)} kW`, name === "supply" ? "Supply" : "Demand"]} />
        <Legend formatter={(value) => <span className="text-sm text-slate-600">{value === "supply" ? "Supply (solar)" : "Demand"}</span>} />
        <Line type="monotone" dataKey="supply" stroke={SUPPLY_COLOR} strokeWidth={2} dot={false} isAnimationActive={false} />
        <Line type="monotone" dataKey="demand" stroke={DEMAND_COLOR} strokeWidth={2} dot={false} isAnimationActive={false} />
      </LineChart>
    </ChartCard>
  );
}

export function TradingVolumeChart({ buckets }: { buckets: VolumeBucket[] }) {
  const data = buckets.map((bucket) => ({
    hour: formatLocalHour(bucket.hourStart),
    kwh: bucket.kwh,
    trades: bucket.trades,
    eth: formatEther(BigInt(bucket.wei)),
  }));

  return (
    <ChartCard eyebrow="Trading volume" title="Energy traded in the last 24 hours" unit="kWh / hour">
      <BarChart data={data} margin={{ top: 12, right: 12, left: -8, bottom: 0 }}>
        <CartesianGrid stroke={GRID_COLOR} strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="hour" stroke={AXIS_COLOR} minTickGap={24} />
        <YAxis stroke={AXIS_COLOR} allowDecimals={false} />
        <Tooltip
          cursor={{ fill: "#f1f5f9" }}
          formatter={(value, _name, item) => [`${value} kWh in ${item.payload.trades} trade${item.payload.trades === 1 ? "" : "s"} (${item.payload.eth} ${nativeSymbol})`, "Volume"]}
        />
        <Bar dataKey="kwh" fill={SUPPLY_COLOR} radius={[4, 4, 0, 0]} isAnimationActive={false} />
      </BarChart>
    </ChartCard>
  );
}

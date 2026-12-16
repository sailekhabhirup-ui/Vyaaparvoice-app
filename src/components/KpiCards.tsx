"use client";

import { CalendarCheck2, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { formatINR, type Kpis } from "@/lib/format";

interface Props {
  kpis: Kpis;
}

export default function KpiCards({ kpis }: Props) {
  const cards = [
    {
      label: "Total Sales",
      value: formatINR(kpis.totalSales),
      icon: TrendingUp,
      iconBg: "bg-emerald-100 text-emerald-700",
      hint: "All-time bikri",
    },
    {
      label: "Total Expenses",
      value: formatINR(kpis.totalExpenses),
      icon: TrendingDown,
      iconBg: "bg-rose-100 text-rose-700",
      hint: "All-time kharcha",
    },
    {
      label: "Net Balance",
      value: formatINR(kpis.netBalance),
      icon: Wallet,
      iconBg: kpis.netBalance >= 0 ? "bg-amber-100 text-amber-700" : "bg-rose-100 text-rose-700",
      hint: kpis.netBalance >= 0 ? "Sales minus expenses" : "Expenses exceed sales",
    },
    {
      label: "Entries Today",
      value: String(kpis.entriesToday),
      icon: CalendarCheck2,
      iconBg: "bg-teal-100 text-teal-700",
      hint: "Recorded since midnight",
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      {cards.map((card) => (
        <div
          key={card.label}
          className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold uppercase tracking-wide text-stone-500">
                {card.label}
              </p>
              <p className="mt-1.5 truncate text-xl font-bold text-stone-900 sm:text-2xl">
                {card.value}
              </p>
              <p className="mt-1 text-xs text-stone-400">{card.hint}</p>
            </div>
            <div className={`shrink-0 rounded-xl p-2.5 ${card.iconBg}`}>
              <card.icon className="h-5 w-5" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

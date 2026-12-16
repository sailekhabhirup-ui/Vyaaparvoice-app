"use client";

import { Loader2, Volume2 } from "lucide-react";
import { formatINR, type Kpis } from "@/lib/format";

interface Props {
  kpis: Kpis;
  languageCode: string;
  speaking: boolean;
  onSpeak: (text: string, languageCode: string, sourceLanguageCode?: string) => void;
}

export function buildSummaryText(kpis: Kpis): string {
  const net = kpis.netBalance;
  const netText =
    net >= 0
      ? `Net balance is ${formatINR(net)} profit.`
      : `Net balance is ${formatINR(Math.abs(net))} loss.`;
  return [
    `Today's shop summary.`,
    `Total sales: ${formatINR(kpis.totalSales)}.`,
    `Total expenses: ${formatINR(kpis.totalExpenses)}.`,
    netText,
    `${kpis.entriesToday} entries recorded today.`,
  ].join(" ");
}

export default function SummaryCard({ kpis, languageCode, speaking, onSpeak }: Props) {
  const summary = buildSummaryText(kpis);

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-teal-700 p-2.5 text-white">
          <Volume2 className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-base font-bold text-stone-900">Daily Summary</h2>
          <p className="text-xs text-stone-500">Aaj ka hisaab suniye — listen to your day in your language</p>
        </div>
      </div>

      <div className="mt-4 rounded-xl bg-stone-50 p-4 text-sm leading-relaxed text-stone-700 ring-1 ring-stone-200">
        {summary}
      </div>

      <button
        onClick={() => onSpeak(summary, languageCode, "en-IN")}
        disabled={speaking}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"
      >
        {speaking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Volume2 className="h-4 w-4" />}
        {speaking ? "Generating audio…" : "Read Summary Aloud"}
      </button>
      <p className="mt-2 text-center text-xs text-stone-400">
        Sarvam Bulbul voice · translated to your selected language
      </p>
    </section>
  );
}

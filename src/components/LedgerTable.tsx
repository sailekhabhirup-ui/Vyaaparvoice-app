"use client";

import { useMemo, useState } from "react";
import {
  BookOpenText,
  Download,
  Loader2,
  Mic,
  Pencil,
  Plus,
  ScanLine,
  Search,
  Trash2,
  Volume2,
} from "lucide-react";
import { formatDateTime, formatINR, type LedgerEntryView } from "@/lib/format";

interface Props {
  entries: LedgerEntryView[];
  loading: boolean;
  onAdd: () => void;
  onEdit: (entry: LedgerEntryView) => void;
  onDelete: (entry: LedgerEntryView) => void;
  onSpeak: (entry: LedgerEntryView) => void;
  speakingId: string | null;
}

type TypeFilter = "all" | "sale" | "expense" | "stock_note";
type RangeFilter = "all" | "today" | "week";

const TYPE_STYLES: Record<LedgerEntryView["type"], string> = {
  sale: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  expense: "bg-rose-100 text-rose-800 ring-rose-200",
  stock_note: "bg-amber-100 text-amber-800 ring-amber-200",
};

const TYPE_LABELS: Record<LedgerEntryView["type"], string> = {
  sale: "Sale",
  expense: "Expense",
  stock_note: "Stock note",
};

const SOURCE_ICONS = {
  voice: Mic,
  bill: ScanLine,
  manual: Pencil,
};

export default function LedgerTable({
  entries,
  loading,
  onAdd,
  onEdit,
  onDelete,
  onSpeak,
  speakingId,
}: Props) {
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [rangeFilter, setRangeFilter] = useState<RangeFilter>("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const weekStart = new Date(Date.now() - 7 * 24 * 3600_000);
    return entries.filter((e) => {
      if (typeFilter !== "all" && e.type !== typeFilter) return false;
      const created = new Date(e.createdAt);
      if (rangeFilter === "today" && created < todayStart) return false;
      if (rangeFilter === "week" && created < weekStart) return false;
      if (q) {
        const haystack = `${e.description} ${e.party ?? ""} ${e.transcript ?? ""}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [entries, query, typeFilter, rangeFilter]);

  function exportCsv() {
    const header = ["Date", "Type", "Description", "Party", "Amount (INR)", "Source", "Transcript"];
    const rows = filtered.map((e) => [
      new Date(e.createdAt).toISOString(),
      e.type,
      e.description,
      e.party ?? "",
      String(e.amount),
      e.source,
      (e.transcript ?? "").replace(/[\r\n]+/g, " "),
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vyaparvoice-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-stone-900 p-2.5 text-white">
            <BookOpenText className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-stone-900">Ledger</h2>
            <p className="text-xs text-stone-500">{filtered.length} of {entries.length} entries</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={exportCsv}
            disabled={filtered.length === 0}
            className="flex items-center gap-1.5 rounded-xl border border-stone-300 px-3 py-2 text-xs font-semibold text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
          <button
            onClick={onAdd}
            className="flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-800"
          >
            <Plus className="h-3.5 w-3.5" /> Add entry
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search description, party, transcript…"
            className="w-full rounded-xl border border-stone-300 py-2.5 pl-9 pr-3 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
          />
        </div>
        <div className="flex gap-1.5">
          {(
            [
              { value: "all", label: "All" },
              { value: "sale", label: "Sales" },
              { value: "expense", label: "Expenses" },
              { value: "stock_note", label: "Stock" },
            ] as Array<{ value: TypeFilter; label: string }>
          ).map((opt) => (
            <button
              key={opt.value}
              onClick={() => setTypeFilter(opt.value)}
              className={`rounded-lg px-2.5 py-2 text-xs font-semibold ring-1 transition ${
                typeFilter === opt.value
                  ? "bg-stone-900 text-white ring-stone-900"
                  : "bg-white text-stone-600 ring-stone-300 hover:bg-stone-50"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <select
          value={rangeFilter}
          onChange={(e) => setRangeFilter(e.target.value as RangeFilter)}
          className="rounded-xl border border-stone-300 px-3 py-2.5 text-sm text-stone-700 focus:border-emerald-600 focus:outline-none"
        >
          <option value="all">All time</option>
          <option value="today">Today</option>
          <option value="week">This week</option>
        </select>
      </div>

      {/* Table */}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-14 text-sm text-stone-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading ledger…
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-14 text-center">
          <BookOpenText className="mx-auto h-10 w-10 text-stone-300" />
          <p className="mt-3 text-sm font-semibold text-stone-700">No entries yet</p>
          <p className="mt-1 text-xs text-stone-500">
            Record a voice note, scan a bill, or add an entry manually to get started.
          </p>
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b border-stone-200 text-xs uppercase tracking-wide text-stone-500">
                <th className="pb-2 pr-3 font-semibold">Date</th>
                <th className="pb-2 pr-3 font-semibold">Type</th>
                <th className="pb-2 pr-3 font-semibold">Description</th>
                <th className="pb-2 pr-3 font-semibold">Party</th>
                <th className="pb-2 pr-3 text-right font-semibold">Amount</th>
                <th className="pb-2 pl-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((entry) => {
                const SourceIcon = SOURCE_ICONS[entry.source];
                return (
                  <tr key={entry.id} className="border-b border-stone-100 align-top transition hover:bg-stone-50/70">
                    <td className="whitespace-nowrap py-3 pr-3 text-xs text-stone-500">
                      {formatDateTime(entry.createdAt)}
                    </td>
                    <td className="py-3 pr-3">
                      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${TYPE_STYLES[entry.type]}`}>
                        <SourceIcon className="h-3 w-3" />
                        {TYPE_LABELS[entry.type]}
                      </span>
                    </td>
                    <td className="max-w-[260px] py-3 pr-3">
                      <p className="font-medium text-stone-800">{entry.description}</p>
                      {entry.items.length > 0 && (
                        <p className="mt-0.5 text-xs text-stone-500">
                          {entry.items.map((i) => `${i.name}${i.qty ? ` × ${i.qty}` : ""}`).join(", ")}
                        </p>
                      )}
                      {entry.transcript && (
                        <p className="mt-0.5 line-clamp-1 text-xs italic text-stone-400">“{entry.transcript}”</p>
                      )}
                    </td>
                    <td className="py-3 pr-3 text-stone-600">{entry.party ?? "—"}</td>
                    <td className={`whitespace-nowrap py-3 pr-3 text-right font-bold ${entry.type === "expense" ? "text-rose-600" : entry.type === "sale" ? "text-emerald-700" : "text-stone-400"}`}>
                      {entry.type === "expense" ? "−" : entry.type === "sale" ? "+" : ""}
                      {formatINR(entry.amount)}
                    </td>
                    <td className="whitespace-nowrap py-3 pl-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => onSpeak(entry)}
                          title="Listen to this entry"
                          className="rounded-lg p-2 text-teal-700 transition hover:bg-teal-50"
                        >
                          {speakingId === entry.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Volume2 className="h-4 w-4" />}
                        </button>
                        <button
                          onClick={() => onEdit(entry)}
                          title="Edit entry"
                          className="rounded-lg p-2 text-stone-500 transition hover:bg-stone-100"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => onDelete(entry)}
                          title="Delete entry"
                          className="rounded-lg p-2 text-rose-600 transition hover:bg-rose-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

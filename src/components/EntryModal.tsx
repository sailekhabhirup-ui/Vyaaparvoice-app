"use client";

import { useEffect, useState } from "react";
import { Loader2, X } from "lucide-react";
import type { LedgerEntryView } from "@/lib/format";

interface Props {
  open: boolean;
  entry: LedgerEntryView | null; // null → new manual entry
  onClose: () => void;
  onSaved: (entry: LedgerEntryView) => void;
}

export default function EntryModal({ open, entry, onClose, onSaved }: Props) {
  const [type, setType] = useState<"sale" | "expense" | "stock_note">("sale");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [party, setParty] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setType(entry?.type ?? "sale");
      setDescription(entry?.description ?? "");
      setAmount(entry ? String(entry.amount) : "");
      setParty(entry?.party ?? "");
      setError(null);
    }
  }, [open, entry]);

  if (!open) return null;

  async function handleSave() {
    if (!description.trim()) {
      setError("Description is required.");
      return;
    }
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt < 0) {
      setError("Enter a valid amount.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload = {
        type,
        description: description.trim(),
        amount: amt,
        party: party.trim() || null,
      };
      const res = entry
        ? await fetch(`/api/entries/${entry.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          })
        : await fetch("/api/entries", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not save.");
      onSaved(data.entry);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-stone-900/50 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div
        className="w-full max-w-md rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-stone-900">
            {entry ? "Edit entry" : "Add entry manually"}
          </h3>
          <button onClick={onClose} className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <div>
            <label className="text-xs font-semibold uppercase tracking-wide text-stone-500">Type</label>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {(
                [
                  { value: "sale", label: "Sale" },
                  { value: "expense", label: "Expense" },
                  { value: "stock_note", label: "Stock note" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setType(opt.value)}
                  className={`rounded-lg px-2 py-2 text-xs font-semibold ring-1 transition ${
                    type === opt.value
                      ? "bg-emerald-700 text-white ring-emerald-700"
                      : "bg-white text-stone-600 ring-stone-300 hover:bg-stone-50"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-wide text-stone-500">Description</label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Sold 5 kg rice to Ramesh"
              className="mt-1.5 w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold uppercase tracking-wide text-stone-500">Amount (₹)</label>
              <input
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                inputMode="decimal"
                placeholder="0"
                className="mt-1.5 w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase tracking-wide text-stone-500">Customer / Supplier</label>
              <input
                value={party}
                onChange={(e) => setParty(e.target.value)}
                placeholder="e.g. Ramesh"
                className="mt-1.5 w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
              />
            </div>
          </div>

          {error && <p className="text-sm text-rose-600">{error}</p>}

          <button
            onClick={handleSave}
            disabled={saving}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-50"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {entry ? "Save changes" : "Add entry"}
          </button>
        </div>
      </div>
    </div>
  );
}

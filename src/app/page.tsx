"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Languages, Mic, X } from "lucide-react";
import KpiCards from "@/components/KpiCards";
import VoiceEntry from "@/components/VoiceEntry";
import BillScanner from "@/components/BillScanner";
import SummaryCard from "@/components/SummaryCard";
import LedgerTable from "@/components/LedgerTable";
import EntryModal from "@/components/EntryModal";
import { useSpeech } from "@/lib/useSpeech";
import { formatINR, type Kpis, type LedgerEntryView } from "@/lib/format";
import { LANGUAGES } from "@/lib/languages";

export default function HomePage() {
  const [entries, setEntries] = useState<LedgerEntryView[]>([]);
  const [kpis, setKpis] = useState<Kpis>({ totalSales: 0, totalExpenses: 0, netBalance: 0, entriesToday: 0 });
  const [loading, setLoading] = useState(true);
  const [mock, setMock] = useState(false);
  const [languageCode, setLanguageCode] = useState("hi-IN");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<LedgerEntryView | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const speech = useSpeech();

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/entries");
      const data = await res.json();
      if (res.ok) {
        setEntries(data.entries);
        setKpis(data.kpis);
        setMock(Boolean(data.mock));
      }
    } catch {
      setNotice("Could not load the ledger. Please check your connection and refresh.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  function handleEntryAdded() {
    void refresh();
  }

  function handleSaved(entry: LedgerEntryView) {
    setEntries((prev) => {
      const idx = prev.findIndex((e) => e.id === entry.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = entry;
        return next;
      }
      return [entry, ...prev];
    });
    void refresh();
  }

  async function handleDelete(entry: LedgerEntryView) {
    if (!window.confirm(`Delete “${entry.description}”? This cannot be undone.`)) return;
    try {
      const res = await fetch(`/api/entries/${entry.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed.");
      setEntries((prev) => prev.filter((e) => e.id !== entry.id));
      void refresh();
    } catch {
      setNotice("Could not delete the entry. Please try again.");
    }
  }

  async function handleSpeakEntry(entry: LedgerEntryView) {
    const typeText =
      entry.type === "sale" ? "Sale" : entry.type === "expense" ? "Expense" : "Stock note";
    const text = `${typeText}. ${entry.description}. Amount ${formatINR(entry.amount)}.${entry.party ? ` Party: ${entry.party}.` : ""}`;
    setSpeakingId(entry.id);
    await speech.speak(text, languageCode, "en-IN");
    setSpeakingId(null);
  }

  return (
    <div className="min-h-screen bg-[#FAF6EE]">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-stone-200 bg-[#FAF6EE]/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-800 text-white">
              <Mic className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold leading-tight text-stone-900">VyaparVoice</h1>
              <p className="text-[11px] leading-tight text-stone-500">Voice & receipt ledger for your dukaan</p>
            </div>
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-2">
            {mock && (
              <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-amber-800 ring-1 ring-amber-300">
                Demo mode · MOCK_SARVAM
              </span>
            )}
            <label className="flex items-center gap-2 rounded-xl border border-stone-300 bg-white px-3 py-2">
              <Languages className="h-4 w-4 text-emerald-700" />
              <select
                value={languageCode}
                onChange={(e) => setLanguageCode(e.target.value)}
                className="bg-transparent text-sm font-semibold text-stone-800 focus:outline-none"
                aria-label="Preferred language"
              >
                {LANGUAGES.map((lang, i) => (
                  <option key={`${lang.code}-${i}`} value={lang.code}>
                    {lang.label} · {lang.native}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pb-24 pt-5 sm:px-6">
        <KpiCards kpis={kpis} />

        <div className="mt-5 grid gap-5 lg:grid-cols-5">
          {/* Left column: capture tools */}
          <div className="space-y-5 lg:col-span-2">
            <VoiceEntry languageCode={languageCode} onEntryAdded={handleEntryAdded} />
            <BillScanner onEntryAdded={handleEntryAdded} />
            <SummaryCard
              kpis={kpis}
              languageCode={languageCode}
              speaking={speech.speaking}
              onSpeak={(text, lang, src) => void speech.speak(text, lang, src)}
            />
          </div>

          {/* Right column: ledger */}
          <div className="lg:col-span-3">
            <LedgerTable
              entries={entries}
              loading={loading}
              onAdd={() => {
                setEditingEntry(null);
                setModalOpen(true);
              }}
              onEdit={(entry) => {
                setEditingEntry(entry);
                setModalOpen(true);
              }}
              onDelete={(entry) => void handleDelete(entry)}
              onSpeak={(entry) => void handleSpeakEntry(entry)}
              speakingId={speakingId}
            />
          </div>
        </div>
      </main>

      {/* Floating audio player */}
      {speech.audioUrl && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-stone-200 bg-white/95 px-4 py-3 backdrop-blur">
          <div className="mx-auto flex max-w-3xl items-center gap-3">
            <p className="min-w-0 flex-1 truncate text-xs text-stone-600">“{speech.spokenText}”</p>
            <audio ref={speech.audioRef} src={speech.audioUrl} controls autoPlay className="h-9 w-56 shrink-0" />
            <button onClick={speech.stop} className="rounded-lg p-2 text-stone-500 hover:bg-stone-100" aria-label="Close player">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Notice toast */}
      {notice && (
        <div className="fixed bottom-4 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-start gap-2 rounded-xl border border-rose-200 bg-white p-3 text-sm text-rose-800 shadow-lg">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {speech.error && (
        <div className="fixed bottom-4 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-start gap-2 rounded-xl border border-rose-200 bg-white p-3 text-sm text-rose-800 shadow-lg">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{speech.error}</span>
        </div>
      )}

      <EntryModal
        open={modalOpen}
        entry={editingEntry}
        onClose={() => setModalOpen(false)}
        onSaved={handleSaved}
      />
    </div>
  );
}

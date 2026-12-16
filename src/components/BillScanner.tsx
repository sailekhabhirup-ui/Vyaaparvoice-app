"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileImage,
  FileText,
  Loader2,
  ScanLine,
  UploadCloud,
} from "lucide-react";
import { formatINR } from "@/lib/format";

interface Props {
  onEntryAdded: () => void;
}

type JobStatus = "queued" | "processing" | "completed" | "failed";

interface DocResult {
  supplier_name?: string;
  bill_number?: string;
  bill_date?: string;
  total_amount?: number;
  items?: Array<{ name: string; qty?: number; price?: number }>;
}

const STATUS_STEPS: Array<{ key: JobStatus; label: string }> = [
  { key: "queued", label: "Queued" },
  { key: "processing", label: "Reading bill" },
  { key: "completed", label: "Done" },
];

export default function BillScanner({ onEntryAdded }: Props) {
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [jobId, setJobId] = useState<string | null>(null);
  const [status, setStatus] = useState<JobStatus | null>(null);
  const [result, setResult] = useState<DocResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  useEffect(() => stopPolling, [stopPolling]);

  const poll = useCallback(
    (id: string) => {
      stopPolling();
      pollRef.current = setInterval(async () => {
        try {
          const res = await fetch(`/api/bills/${id}`);
          const data = await res.json();
          if (!res.ok) throw new Error(data.error ?? "Could not check status.");
          setStatus(data.status);
          if (data.status === "completed") {
            setResult(data.result ?? null);
            stopPolling();
            onEntryAdded();
          } else if (data.status === "failed") {
            setError(data.error ?? "Document processing failed. Please try a clearer photo.");
            stopPolling();
          }
        } catch (err) {
          setError(err instanceof Error ? err.message : "Could not check status.");
          stopPolling();
        }
      }, 2000);
    },
    [onEntryAdded, stopPolling],
  );

  async function handleFile(file: File) {
    setError(null);
    setResult(null);
    setStatus(null);
    setFileName(file.name);
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/bills", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not start processing.");
      setJobId(data.jobId);
      setStatus(data.status);
      poll(data.jobId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start processing.");
    } finally {
      setUploading(false);
    }
  }

  const statusIndex = status === "queued" ? 0 : status === "processing" ? 1 : status === "completed" ? 2 : -1;
  const busy = uploading || status === "queued" || status === "processing";

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-amber-500 p-2.5 text-white">
          <ScanLine className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-base font-bold text-stone-900">Bill Scanner</h2>
          <p className="text-xs text-stone-500">Bill ya receipt ki photo/PDF daalo — Sarvam Doc AI padhega</p>
        </div>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const f = e.dataTransfer.files?.[0];
          if (f) void handleFile(f);
        }}
        onClick={() => !busy && fileInputRef.current?.click()}
        className={`mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-7 text-center transition ${
          dragOver
            ? "border-emerald-500 bg-emerald-50"
            : "border-stone-300 bg-stone-50 hover:border-emerald-400 hover:bg-emerald-50/50"
        } ${busy ? "pointer-events-none opacity-70" : ""}`}
      >
        {uploading ? (
          <Loader2 className="h-8 w-8 animate-spin text-emerald-700" />
        ) : (
          <UploadCloud className="h-8 w-8 text-emerald-700" />
        )}
        <p className="mt-2 text-sm font-semibold text-stone-700">
          {uploading ? "Uploading…" : dragOver ? "Drop it here" : "Drop bill photo or PDF"}
        </p>
        <p className="mt-1 text-xs text-stone-500">or click to browse · JPG, PNG, WebP, PDF up to 15 MB</p>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,.pdf"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleFile(f);
            e.target.value = "";
          }}
        />
      </div>

      {fileName && (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-stone-500">
          {fileName.toLowerCase().endsWith(".pdf") ? (
            <FileText className="h-3.5 w-3.5" />
          ) : (
            <FileImage className="h-3.5 w-3.5" />
          )}
          {fileName}
        </p>
      )}

      {/* Job status stepper */}
      {status && status !== "failed" && (
        <div className="mt-4">
          <div className="flex items-center">
            {STATUS_STEPS.map((step, i) => {
              const done = i < statusIndex;
              const current = i === statusIndex;
              return (
                <div key={step.key} className="flex flex-1 items-center last:flex-none">
                  <div className="flex flex-col items-center">
                    <div
                      className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                        done
                          ? "bg-emerald-600 text-white"
                          : current
                            ? "bg-emerald-100 text-emerald-800 ring-2 ring-emerald-500"
                            : "bg-stone-100 text-stone-400"
                      }`}
                    >
                      {done ? <CheckCircle2 className="h-4 w-4" /> : i + 1}
                    </div>
                    <span className={`mt-1 whitespace-nowrap text-[10px] font-medium ${current ? "text-emerald-800" : "text-stone-400"}`}>
                      {step.label}
                    </span>
                  </div>
                  {i < STATUS_STEPS.length - 1 && (
                    <div className={`mx-1 mb-4 h-0.5 flex-1 rounded ${i < statusIndex ? "bg-emerald-500" : "bg-stone-200"}`} />
                  )}
                </div>
              );
            })}
          </div>
          {(status === "queued" || status === "processing") && (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-stone-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              {status === "queued" ? "Waiting in queue…" : "Sarvam Doc AI is reading the bill…"}
            </p>
          )}
        </div>
      )}

      {/* Extracted result */}
      {status === "completed" && result && (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-emerald-800">
            <CheckCircle2 className="h-4 w-4" /> Bill saved to ledger as expense
          </p>
          <dl className="mt-2 space-y-1 text-xs text-stone-700">
            {result.supplier_name && (
              <div className="flex justify-between gap-2">
                <dt className="text-stone-500">Supplier</dt>
                <dd className="font-semibold">{result.supplier_name}</dd>
              </div>
            )}
            {result.bill_number && (
              <div className="flex justify-between gap-2">
                <dt className="text-stone-500">Bill no.</dt>
                <dd>{result.bill_number}</dd>
              </div>
            )}
            {result.bill_date && (
              <div className="flex justify-between gap-2">
                <dt className="text-stone-500">Date</dt>
                <dd>{result.bill_date}</dd>
              </div>
            )}
            {typeof result.total_amount === "number" && (
              <div className="flex justify-between gap-2">
                <dt className="text-stone-500">Total</dt>
                <dd className="font-bold text-stone-900">{formatINR(result.total_amount)}</dd>
              </div>
            )}
          </dl>
          {result.items && result.items.length > 0 && (
            <ul className="mt-2 space-y-0.5 border-t border-emerald-100 pt-2 text-xs text-stone-600">
              {result.items.map((item, i) => (
                <li key={i} className="flex justify-between gap-2">
                  <span>
                    {item.name}
                    {item.qty ? ` × ${item.qty}` : ""}
                  </span>
                  {item.price ? <span>{formatINR(item.price)}</span> : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {error && (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </section>
  );
}

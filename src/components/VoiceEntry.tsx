"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileAudio,
  Keyboard,
  Loader2,
  Mic,
  Square,
  Upload,
} from "lucide-react";
import { formatINR, type LedgerEntryView } from "@/lib/format";

interface Props {
  languageCode: string;
  onEntryAdded: (entry: LedgerEntryView) => void;
}

type Phase = "idle" | "recording" | "processing" | "done" | "error";

export default function VoiceEntry({ languageCode, onEntryAdded }: Props) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [transcript, setTranscript] = useState("");
  const [savedEntry, setSavedEntry] = useState<LedgerEntryView | null>(null);
  const [typedText, setTypedText] = useState("");
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [uploadName, setUploadName] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    return () => {
      stopTimer();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function stopTimer() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }

  async function startRecording() {
    setError(null);
    setSavedEntry(null);
    setTranscript("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        void submitAudio(blob, "recording.webm");
      };
      recorder.start();
      setPhase("recording");
      setRecordSeconds(0);
      timerRef.current = setInterval(() => setRecordSeconds((s) => s + 1), 1000);
    } catch {
      setPhase("error");
      setError("Microphone permission was denied. You can upload an audio file or type the note instead.");
    }
  }

  function stopRecording() {
    stopTimer();
    recorderRef.current?.stop();
    setPhase("processing");
  }

  async function submitAudio(blob: Blob, filename: string) {
    setPhase("processing");
    setError(null);
    try {
      const form = new FormData();
      form.append("file", new File([blob], filename, { type: blob.type || "audio/webm" }));
      form.append("languageCode", languageCode);
      const res = await fetch("/api/voice", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Voice processing failed.");
      setTranscript(data.transcript);
      setSavedEntry(data.entry);
      onEntryAdded(data.entry);
      setPhase("done");
    } catch (err) {
      setPhase("error");
      setError(err instanceof Error ? err.message : "Voice processing failed.");
    }
  }

  async function handleUpload(file: File) {
    setUploadName(file.name);
    await submitAudio(file, file.name);
  }

  async function submitTyped() {
    const text = typedText.trim();
    if (!text) {
      setError("Type a note first, for example: “Aaj 500 rupaye ki bikri hui”.");
      return;
    }
    setPhase("processing");
    setError(null);
    try {
      const res = await fetch("/api/voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, languageCode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not parse the note.");
      setTranscript(data.transcript);
      setSavedEntry(data.entry);
      onEntryAdded(data.entry);
      setTypedText("");
      setPhase("done");
    } catch (err) {
      setPhase("error");
      setError(err instanceof Error ? err.message : "Could not parse the note.");
    }
  }

  const busy = phase === "processing";

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-emerald-700 p-2.5 text-white">
          <Mic className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-base font-bold text-stone-900">Voice Entry</h2>
          <p className="text-xs text-stone-500">Boliye, hum likh denge — speak your sale or expense</p>
        </div>
      </div>

      {/* Record / upload controls */}
      <div className="mt-4 flex items-center gap-3">
        {phase === "recording" ? (
          <button
            onClick={stopRecording}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-rose-700"
          >
            <Square className="h-4 w-4 fill-current" />
            Stop · {recordSeconds}s
          </button>
        ) : (
          <button
            onClick={startRecording}
            disabled={busy}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mic className="h-4 w-4" />}
            {busy ? "Processing…" : "Record"}
          </button>
        )}
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={busy || phase === "recording"}
          className="flex items-center gap-2 rounded-xl border border-stone-300 px-4 py-3 text-sm font-semibold text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
        >
          <Upload className="h-4 w-4" />
          Upload audio
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*,.wav,.mp3,.ogg,.m4a,.webm"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleUpload(f);
            e.target.value = "";
          }}
        />
      </div>

      {phase === "recording" && (
        <div className="mt-3 flex items-center gap-2 text-xs font-medium text-rose-600">
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-rose-600" />
          </span>
          Recording… speak clearly near the microphone. Max 30 seconds works best.
        </div>
      )}

      {uploadName && phase === "processing" && (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-stone-500">
          <FileAudio className="h-3.5 w-3.5" /> Transcribing “{uploadName}” with Sarvam Saaras…
        </p>
      )}

      {/* Type-it fallback */}
      <div className="mt-5 border-t border-dashed border-stone-200 pt-4">
        <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-stone-500">
          <Keyboard className="h-3.5 w-3.5" /> Or type it
        </label>
        <textarea
          value={typedText}
          onChange={(e) => setTypedText(e.target.value)}
          rows={2}
          placeholder="e.g. Aaj 500 rupaye ki bikri hui, Ramesh ko chawal beche"
          className="mt-2 w-full resize-none rounded-xl border border-stone-300 px-3 py-2.5 text-sm text-stone-800 placeholder:text-stone-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
        />
        <button
          onClick={submitTyped}
          disabled={busy || phase === "recording"}
          className="mt-2 w-full rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-stone-800 disabled:opacity-50"
        >
          {busy ? "Parsing…" : "Add to ledger"}
        </button>
      </div>

      {/* Result */}
      {phase === "done" && savedEntry && (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-emerald-800">
            <CheckCircle2 className="h-4 w-4" /> Saved to ledger
          </p>
          {transcript && (
            <p className="mt-2 text-xs leading-relaxed text-stone-600">
              <span className="font-semibold text-stone-500">Transcript: </span>
              “{transcript}”
            </p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full bg-white px-2.5 py-1 font-semibold capitalize text-emerald-800 ring-1 ring-emerald-200">
              {savedEntry.type.replace("_", " ")}
            </span>
            <span className="font-bold text-stone-900">{formatINR(savedEntry.amount)}</span>
            <span className="text-stone-600">{savedEntry.description}</span>
            {savedEntry.party && <span className="text-stone-500">· {savedEntry.party}</span>}
          </div>
        </div>
      )}

      {phase === "error" && error && (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </section>
  );
}

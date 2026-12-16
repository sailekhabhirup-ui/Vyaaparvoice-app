# VyaparVoice

A vernacular **voice and receipt ledger assistant** for local shopkeepers in India.
Record sales, expenses, stock notes and supplier bills by speaking in Hindi,
Hinglish, Marathi, Tamil, Tanglish, Telugu, Kannada, Malayalam, Bengali,
Gujarati, Punjabi or English — or by uploading a bill/receipt photo or PDF.
Listen to spoken confirmations and a daily summary in your own language.

Built with **Next.js (App Router) + TypeScript + Tailwind CSS**, **PostgreSQL
via Drizzle ORM**, and the official **Sarvam AI SDK** (`sarvamai`) on the
server.

---

## Features

| Area | What it does |
| --- | --- |
| **Voice entry** | Record with the microphone or upload `.wav` / `.mp3` / `.ogg` / `.m4a` / `.webm`. Sarvam **Saaras v4** transcribes, then Sarvam chat completions (`sarvam-105b`, JSON output) parse the note into a structured ledger entry (`sale` / `expense` / `stock_note`, items, amount, party). A "type it" fallback is included for testing. |
| **Bill scanner** | Drag & drop a bill/receipt image or PDF. Sarvam **Document AI** (`docAi.extract` with a bill schema) runs as an async job; the UI polls and shows `queued → processing → completed / failed`, then saves the extracted expense to the ledger automatically. |
| **Spoken summaries** | **Read Summary Aloud** translates the daily totals (Sarvam **Mayura** translate) and speaks them with **Bulbul v4-flash** TTS. Individual ledger entries can also be read aloud. |
| **Ledger dashboard** | KPI cards (Total Sales, Total Expenses, Net Balance, Entries Today), a searchable / filterable / date-ranged ledger table, inline edit & delete, per-entry listen button, and **CSV export**. |

## Tech stack

- **Frontend:** Next.js App Router, React, TypeScript, Tailwind CSS, Lucide icons
- **Backend:** Next.js API routes (Node.js runtime) + official `sarvamai` SDK
- **Database:** PostgreSQL via Drizzle ORM (`src/db/schema.ts`)
- **Sarvam AI:** Saaras v4 (STT) · sarvam-105b (chat parsing) · Doc AI (extract) · Mayura (translate) · Bulbul v4-flash (TTS)

## Quick start

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Edit `.env`:

```env
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/app_db
SARVAM_API_KEY=your_api_key_here   # from https://dashboard.sarvam.ai
MOCK_SARVAM=true                   # offline/demo mode
```

> `SARVAM_API_KEY` is read **only on the server** (API routes under
> `src/app/api/`). It is never exposed to the browser.

### 3. Create the database tables

```bash
npx drizzle-kit push
```

### 4. Run

```bash
npm run dev
```

Open http://localhost:3000.

## Mock mode (offline smoke test)

Set `MOCK_SARVAM=true` (or simply leave `SARVAM_API_KEY` unset) to run the
entire flow without Sarvam credits:

- **Voice:** returns a canned transcript per language and parses it with a
  local heuristic (amount, type keywords, quantity, party).
- **Bills:** simulates the Doc AI job lifecycle (`queued → processing →
  completed` over ~5 seconds) and saves a sample supplier bill.
- **Speech:** uses the browser's built-in `speechSynthesis` so you still
  hear the summary aloud.
- **Ledger:** seeds a few demo entries on first load (deletable).

Set `MOCK_SARVAM=false` and provide a real `SARVAM_API_KEY` for live Sarvam
calls.

## Error handling

Sarvam SDK errors are mapped to clean JSON messages for the UI:

| Situation | Message shown |
| --- | --- |
| `429` rate limit | "Sarvam AI rate limit reached. Please wait a moment and try again." |
| `402` credits exhausted | "Sarvam AI credits are exhausted…" |
| `403` invalid key | "Invalid SARVAM_API_KEY…" |
| `400` bad input | "Sarvam AI rejected the input (bad audio/document format…)" |
| `413` file too large | "The file is too large for Sarvam AI…" |
| Timeout | "Sarvam AI request timed out…" |
| Doc AI job failed | Shown in the scanner card with a retry hint |

## Project structure

```
src/
  app/
    page.tsx                  # Dashboard composition
    api/
      entries/                # Ledger CRUD + KPIs (GET/POST, PATCH/DELETE)
      voice/                  # Audio/text → transcript → parsed entry
      bills/                  # Doc AI job submit + status polling
      speak/                  # Translate + Bulbul TTS
      meta/                   # Mock-mode flag + languages
  components/                 # VoiceEntry, BillScanner, SummaryCard,
                              # LedgerTable, KpiCards, EntryModal
  db/
    index.ts                  # Drizzle client
    schema.ts                 # ledger_entries, doc_jobs
  lib/
    sarvam.ts                 # Server-only Sarvam SDK wrapper + mocks
    languages.ts              # Language codes + Bulbul voices
    format.ts                 # INR / date formatting, shared types
    useSpeech.ts              # TTS playback hook (audio + speechSynthesis fallback)
```

## Production build

```bash
npm run build
npm run start
```

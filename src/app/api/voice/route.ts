import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { ledgerEntries } from "@/db/schema";
import {
  SarvamApiError,
  isMockMode,
  parseLedgerText,
  transcribeAudio,
} from "@/lib/sarvam";
import { DEFAULT_LANGUAGE } from "@/lib/languages";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_AUDIO_BYTES = 25 * 1024 * 1024; // 25 MB
const ALLOWED_AUDIO_TYPES = [
  "audio/wav",
  "audio/x-wav",
  "audio/mpeg",
  "audio/mp3",
  "audio/ogg",
  "audio/webm",
  "audio/mp4",
  "audio/m4a",
  "audio/x-m4a",
  "audio/aac",
  "audio/flac",
  "audio/amr",
];

/**
 * POST /api/voice
 * Accepts either:
 *  - multipart form with `file` (audio) + `languageCode` → STT → parse → save
 *  - JSON { text, languageCode } → parse → save (typed fallback / testing)
 */
export async function POST(request: NextRequest) {
  try {
    const contentType = request.headers.get("content-type") ?? "";
    let transcript = "";
    let languageCode = DEFAULT_LANGUAGE;

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      languageCode = String(form.get("languageCode") ?? DEFAULT_LANGUAGE);
      const file = form.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json({ error: "No audio file was provided." }, { status: 400 });
      }
      if (file.size === 0) {
        return NextResponse.json({ error: "The audio file is empty." }, { status: 400 });
      }
      if (file.size > MAX_AUDIO_BYTES) {
        return NextResponse.json({ error: "Audio file is too large (max 25 MB)." }, { status: 413 });
      }
      if (file.type && !ALLOWED_AUDIO_TYPES.includes(file.type) && !file.type.startsWith("audio/")) {
        return NextResponse.json(
          { error: `Unsupported audio format: ${file.type}. Use WAV, MP3, OGG, WebM or M4A.` },
          { status: 400 },
        );
      }
      const result = await transcribeAudio(file, languageCode);
      transcript = result.transcript;
      languageCode = result.languageCode;
    } else {
      const body = await request.json().catch(() => null);
      transcript = String(body?.text ?? "").trim();
      languageCode = String(body?.languageCode ?? DEFAULT_LANGUAGE);
      if (!transcript) {
        return NextResponse.json({ error: "No text was provided." }, { status: 400 });
      }
    }

    const parsed = await parseLedgerText(transcript, languageCode);

    const [entry] = await db
      .insert(ledgerEntries)
      .values({
        type: parsed.type,
        description: parsed.description,
        items: parsed.items,
        amount: parsed.amount.toFixed(2),
        party: parsed.party,
        language: languageCode,
        source: "voice",
        transcript,
      })
      .returning();

    return NextResponse.json(
      {
        transcript,
        entry: {
          ...entry,
          amount: Number(entry.amount) || 0,
          createdAt: new Date(entry.createdAt).toISOString(),
          updatedAt: new Date(entry.updatedAt).toISOString(),
        },
        mock: isMockMode(),
      },
      { status: 201 },
    );
  } catch (err) {
    if (err instanceof SarvamApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("POST /api/voice failed", err);
    return NextResponse.json({ error: "Voice processing failed. Please try again." }, { status: 500 });
  }
}

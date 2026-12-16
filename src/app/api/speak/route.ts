import { NextRequest, NextResponse } from "next/server";
import {
  SarvamApiError,
  isMockMode,
  speakText,
  translateText,
} from "@/lib/sarvam";
import { DEFAULT_LANGUAGE } from "@/lib/languages";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/speak — translate (if needed) + text-to-speech.
 * Body: { text, languageCode, sourceLanguageCode? }
 * Returns: { audioBase64, text (spoken), mock }
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const rawText = String(body?.text ?? "").trim();
    const languageCode = String(body?.languageCode ?? DEFAULT_LANGUAGE);
    const sourceLanguageCode = body?.sourceLanguageCode
      ? String(body.sourceLanguageCode)
      : undefined;

    if (!rawText) {
      return NextResponse.json({ error: "No text to speak." }, { status: 400 });
    }
    if (rawText.length > 2500) {
      return NextResponse.json({ error: "Text is too long to speak (max 2500 characters)." }, { status: 400 });
    }

    // Translate into the shopkeeper's language when the source differs.
    let spokenText = rawText;
    if (sourceLanguageCode && sourceLanguageCode !== languageCode) {
      spokenText = await translateText(rawText, languageCode);
    }

    const result = await speakText(spokenText, languageCode);
    return NextResponse.json({
      audioBase64: result.audioBase64,
      text: result.text,
      languageCode,
      mock: result.mock ?? isMockMode(),
    });
  } catch (err) {
    if (err instanceof SarvamApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("POST /api/speak failed", err);
    return NextResponse.json({ error: "Could not generate speech. Please try again." }, { status: 500 });
  }
}

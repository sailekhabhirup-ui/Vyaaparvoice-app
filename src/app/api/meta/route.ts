import { NextResponse } from "next/server";
import { isMockMode } from "@/lib/sarvam";
import { LANGUAGES } from "@/lib/languages";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Public app metadata: mock-mode flag + supported languages. */
export async function GET() {
  return NextResponse.json({
    mock: isMockMode(),
    languages: LANGUAGES.map((l) => ({
      code: l.code,
      label: l.label,
      native: l.native,
    })),
  });
}

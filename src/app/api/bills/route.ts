import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { docJobs } from "@/db/schema";
import { SarvamApiError, isMockMode, submitDocExtract } from "@/lib/sarvam";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_DOC_BYTES = 15 * 1024 * 1024; // 15 MB
const ALLOWED_DOC_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/bmp",
  "image/tiff",
  "application/pdf",
];

/**
 * POST /api/bills — upload a bill/receipt image or PDF and start a
 * Sarvam Document AI extraction job.
 */
export async function POST(request: NextRequest) {
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No document file was provided." }, { status: 400 });
    }
    if (file.size === 0) {
      return NextResponse.json({ error: "The document file is empty." }, { status: 400 });
    }
    if (file.size > MAX_DOC_BYTES) {
      return NextResponse.json({ error: "Document is too large (max 15 MB)." }, { status: 413 });
    }
    if (file.type && !ALLOWED_DOC_TYPES.includes(file.type)) {
      return NextResponse.json(
        { error: `Unsupported document type: ${file.type}. Use JPG, PNG, WebP or PDF.` },
        { status: 400 },
      );
    }

    const sarvamJobId = await submitDocExtract(file);

    const [job] = await db
      .insert(docJobs)
      .values({
        sarvamJobId,
        status: "queued",
        fileName: file.name,
      })
      .returning();

    return NextResponse.json(
      {
        jobId: job.id,
        status: job.status,
        fileName: job.fileName,
        mock: isMockMode(),
      },
      { status: 201 },
    );
  } catch (err) {
    if (err instanceof SarvamApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("POST /api/bills failed", err);
    return NextResponse.json({ error: "Could not start document processing." }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { docJobs, ledgerEntries } from "@/db/schema";
import {
  SarvamApiError,
  getDocJobStatus,
  isMockMode,
  mockDocExtract,
  type DocExtractResult,
} from "@/lib/sarvam";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/bills/[jobId] — poll job status.
 * In mock mode the lifecycle is simulated from elapsed time:
 *   0–2s queued → 2–5s processing → completed.
 * On completion the extracted bill is saved to the ledger automatically.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ jobId: string }> },
) {
  try {
    const { jobId } = await params;
    const [job] = await db.select().from(docJobs).where(eq(docJobs.id, jobId));
    if (!job) {
      return NextResponse.json({ error: "Document job not found." }, { status: 404 });
    }

    // Already finished — return cached state.
    if (job.status === "completed" || job.status === "failed") {
      return NextResponse.json({
        jobId: job.id,
        status: job.status,
        result: job.result,
        error: job.error,
        entryId: job.entryId,
        mock: isMockMode(),
      });
    }

    let status: "queued" | "processing" | "completed" | "failed" = job.status;
    let result: DocExtractResult | undefined;
    let error: string | undefined;

    if (isMockMode()) {
      const elapsed = Date.now() - new Date(job.createdAt).getTime();
      if (elapsed < 2000) status = "queued";
      else if (elapsed < 5000) status = "processing";
      else {
        status = "completed";
        result = mockDocExtract(job.fileName ?? "bill");
      }
    } else if (job.sarvamJobId) {
      const polled = await getDocJobStatus(job.sarvamJobId);
      status = polled.status;
      result = polled.result;
      error = polled.error;
    }

    // Persist progress.
    await db
      .update(docJobs)
      .set({
        status,
        result: result ?? job.result,
        error: error ?? job.error,
        updatedAt: new Date(),
      })
      .where(eq(docJobs.id, job.id));

    let entryId: string | null = job.entryId;

    // On completion, save the extracted bill into the ledger (once).
    if (status === "completed" && !entryId) {
      const extracted = result ?? (job.result as DocExtractResult | null) ?? {};
      const amount = Number(extracted.total_amount ?? 0) || 0;
      const supplier = extracted.supplier_name ?? "Supplier";
      const [entry] = await db
        .insert(ledgerEntries)
        .values({
          type: "expense",
          description: `Bill from ${supplier}${extracted.bill_number ? ` (${extracted.bill_number})` : ""}`,
          items: extracted.items ?? [],
          amount: amount.toFixed(2),
          party: supplier,
          source: "bill",
        })
        .returning({ id: ledgerEntries.id });
      entryId = entry.id;
      await db
        .update(docJobs)
        .set({ entryId, updatedAt: new Date() })
        .where(eq(docJobs.id, job.id));
    }

    return NextResponse.json({
      jobId: job.id,
      status,
      result: result ?? job.result,
      error: error ?? job.error,
      entryId,
      mock: isMockMode(),
    });
  } catch (err) {
    if (err instanceof SarvamApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("GET /api/bills/[jobId] failed", err);
    return NextResponse.json({ error: "Could not check document status." }, { status: 500 });
  }
}

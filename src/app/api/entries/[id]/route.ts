import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { ledgerEntries } from "@/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const body = await request.json();

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (body.type === "sale" || body.type === "expense" || body.type === "stock_note") {
      updates.type = body.type;
    }
    if (typeof body.description === "string" && body.description.trim()) {
      updates.description = body.description.trim();
    }
    if (body.amount !== undefined) {
      const amount = Number(body.amount);
      if (!Number.isFinite(amount) || amount < 0) {
        return NextResponse.json({ error: "Amount must be a non-negative number." }, { status: 400 });
      }
      updates.amount = amount.toFixed(2);
    }
    if (body.party !== undefined) {
      updates.party = body.party ? String(body.party) : null;
    }
    if (Array.isArray(body.items)) {
      updates.items = body.items;
    }

    const [entry] = await db
      .update(ledgerEntries)
      .set(updates)
      .where(eq(ledgerEntries.id, id))
      .returning();

    if (!entry) {
      return NextResponse.json({ error: "Entry not found." }, { status: 404 });
    }

    return NextResponse.json({
      entry: {
        ...entry,
        amount: Number(entry.amount) || 0,
        createdAt: new Date(entry.createdAt).toISOString(),
        updatedAt: new Date(entry.updatedAt).toISOString(),
      },
    });
  } catch (err) {
    console.error("PATCH /api/entries/[id] failed", err);
    return NextResponse.json({ error: "Could not update the entry." }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const [deleted] = await db
      .delete(ledgerEntries)
      .where(eq(ledgerEntries.id, id))
      .returning({ id: ledgerEntries.id });

    if (!deleted) {
      return NextResponse.json({ error: "Entry not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/entries/[id] failed", err);
    return NextResponse.json({ error: "Could not delete the entry." }, { status: 500 });
  }
}

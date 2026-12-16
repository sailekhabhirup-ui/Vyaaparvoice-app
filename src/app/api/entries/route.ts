import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, gte, ilike, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { ledgerEntries } from "@/db/schema";
import { isMockMode } from "@/lib/sarvam";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface EntryRow {
  id: string;
  type: string;
  description: string;
  items: Array<{ name: string; qty?: number; price?: number }>;
  amount: string;
  party: string | null;
  language: string | null;
  source: string;
  transcript: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** Seed a handful of demo entries so the dashboard is alive in mock mode. */
async function seedDemoEntries() {
  const now = new Date();
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600_000);
  const seed: Array<{
    type: "sale" | "expense" | "stock_note";
    description: string;
    amount: string;
    party: string | null;
    source: "voice" | "bill" | "manual";
    language: string;
    createdAt: Date;
    items?: Array<{ name: string; qty?: number; price?: number }>;
  }> = [
    { type: "sale", description: "Sold rice & dal to Ramesh", amount: "1250.00", party: "Ramesh", source: "voice", language: "hi-IN", createdAt: hoursAgo(2), items: [{ name: "Chawal", qty: 5, price: 250 }] },
    { type: "sale", description: "Morning counter sales", amount: "3400.00", party: "Walk-in customers", source: "manual", language: "hi-IN", createdAt: hoursAgo(5) },
    { type: "expense", description: "Stock purchase — Sharma General Store", amount: "2450.00", party: "Sharma General Store", source: "bill", language: "hi-IN", createdAt: hoursAgo(8), items: [{ name: "Basmati Rice 25kg", qty: 2, price: 1450 }, { name: "Toor Dal 5kg", qty: 3, price: 620 }] },
    { type: "expense", description: "Shop rent for the month", amount: "8000.00", party: "Landlord", source: "manual", language: "hi-IN", createdAt: hoursAgo(26) },
    { type: "stock_note", description: "Godown stock check — 40 bags atta remaining", amount: "0.00", party: null, source: "voice", language: "hi-IN", createdAt: hoursAgo(30) },
    { type: "sale", description: "Sold atta & sugar to Suresh", amount: "800.00", party: "Suresh", source: "voice", language: "mr-IN", createdAt: hoursAgo(50), items: [{ name: "Dal", qty: 2 }] },
  ];
  await db.insert(ledgerEntries).values(
    seed.map((s) => ({
      type: s.type,
      description: s.description,
      amount: s.amount,
      party: s.party,
      source: s.source,
      language: s.language,
      items: s.items ?? [],
      createdAt: s.createdAt,
      updatedAt: s.createdAt,
    })),
  );
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") ?? "").trim();
    const type = searchParams.get("type") ?? "all";
    const range = searchParams.get("range") ?? "all"; // all | today | week

    // Seed demo data once in mock mode so the dashboard isn't empty.
    if (isMockMode()) {
      const [countRow] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(ledgerEntries);
      if ((countRow?.count ?? 0) === 0) {
        await seedDemoEntries();
      }
    }

    const conditions = [];
    if (type === "sale" || type === "expense" || type === "stock_note") {
      conditions.push(eq(ledgerEntries.type, type));
    }
    if (range === "today") {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      conditions.push(gte(ledgerEntries.createdAt, start));
    } else if (range === "week") {
      const start = new Date(Date.now() - 7 * 24 * 3600_000);
      conditions.push(gte(ledgerEntries.createdAt, start));
    }
    if (q) {
      const pattern = `%${q}%`;
      conditions.push(
        or(
          ilike(ledgerEntries.description, pattern),
          ilike(ledgerEntries.party, pattern),
          ilike(ledgerEntries.transcript, pattern),
        ),
      );
    }

    const rows = (await db
      .select()
      .from(ledgerEntries)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(ledgerEntries.createdAt))
      .limit(500)) as EntryRow[];

    // KPIs are computed over ALL entries (not just the filtered view).
    const all = await db
      .select({
        type: ledgerEntries.type,
        amount: ledgerEntries.amount,
        createdAt: ledgerEntries.createdAt,
      })
      .from(ledgerEntries);

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    let totalSales = 0;
    let totalExpenses = 0;
    let entriesToday = 0;
    for (const r of all) {
      const amt = Number(r.amount) || 0;
      if (r.type === "sale") totalSales += amt;
      else if (r.type === "expense") totalExpenses += amt;
      if (new Date(r.createdAt) >= todayStart) entriesToday += 1;
    }

    return NextResponse.json({
      entries: rows.map((r) => ({
        ...r,
        amount: Number(r.amount) || 0,
        createdAt: new Date(r.createdAt).toISOString(),
        updatedAt: new Date(r.updatedAt).toISOString(),
      })),
      kpis: {
        totalSales,
        totalExpenses,
        netBalance: totalSales - totalExpenses,
        entriesToday,
      },
      mock: isMockMode(),
    });
  } catch (err) {
    console.error("GET /api/entries failed", err);
    return NextResponse.json({ error: "Could not load ledger entries." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const type = body.type === "expense" || body.type === "stock_note" ? body.type : "sale";
    const description = String(body.description ?? "").trim();
    const amount = Number(body.amount ?? 0);
    if (!description) {
      return NextResponse.json({ error: "Description is required." }, { status: 400 });
    }
    if (!Number.isFinite(amount) || amount < 0) {
      return NextResponse.json({ error: "Amount must be a non-negative number." }, { status: 400 });
    }

    const [entry] = await db
      .insert(ledgerEntries)
      .values({
        type,
        description,
        amount: amount.toFixed(2),
        party: body.party ? String(body.party) : null,
        items: Array.isArray(body.items) ? body.items : [],
        language: body.language ? String(body.language) : null,
        source: "manual",
      })
      .returning();

    return NextResponse.json(
      {
        entry: {
          ...entry,
          amount: Number(entry.amount) || 0,
          createdAt: new Date(entry.createdAt).toISOString(),
          updatedAt: new Date(entry.updatedAt).toISOString(),
        },
      },
      { status: 201 },
    );
  } catch (err) {
    console.error("POST /api/entries failed", err);
    return NextResponse.json({ error: "Could not save the entry." }, { status: 500 });
  }
}

import {
  index,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * A single ledger line recorded by the shopkeeper — via voice, a scanned
 * bill, or manual entry.
 */
export const ledgerEntries = pgTable(
  "ledger_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    type: text("type", { enum: ["sale", "expense", "stock_note"] })
      .notNull()
      .default("sale"),
    description: text("description").notNull(),
    items: jsonb("items")
      .$type<Array<{ name: string; qty?: number; price?: number }>>()
      .default([]),
    amount: numeric("amount", { precision: 12, scale: 2 })
      .notNull()
      .default("0"),
    party: text("party"),
    language: text("language"),
    source: text("source", { enum: ["voice", "bill", "manual"] })
      .notNull()
      .default("manual"),
    transcript: text("transcript"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index("ledger_entries_created_at_idx").on(table.createdAt)],
);

/**
 * Tracks Sarvam Document AI jobs (or their mock equivalents) so the UI can
 * poll queued → processing → completed/failed states.
 */
export const docJobs = pgTable(
  "doc_jobs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sarvamJobId: text("sarvam_job_id"),
    status: text("status", {
      enum: ["queued", "processing", "completed", "failed"],
    })
      .notNull()
      .default("queued"),
    fileName: text("file_name"),
    result: jsonb("result"),
    error: text("error"),
    entryId: uuid("entry_id"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index("doc_jobs_created_at_idx").on(table.createdAt)],
);

export type LedgerEntry = typeof ledgerEntries.$inferSelect;
export type NewLedgerEntry = typeof ledgerEntries.$inferInsert;
export type DocJob = typeof docJobs.$inferSelect;

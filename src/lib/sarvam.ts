import "server-only";
import { SarvamAIClient } from "sarvamai";
import { speakerFor } from "./languages";

/**
 * Server-side Sarvam AI integration.
 *
 * - Reads SARVAM_API_KEY strictly from the server environment.
 * - When MOCK_SARVAM=true (or no API key is configured) every capability
 *   falls back to a deterministic local mock so the full UI + database flow
 *   can be smoke-tested offline.
 */

// ---------------------------------------------------------------------------
// Mode detection
// ---------------------------------------------------------------------------

export function isMockMode(): boolean {
  const flag = process.env.MOCK_SARVAM?.toLowerCase();
  if (flag === "true" || flag === "1") return true;
  if (flag === "false" || flag === "0") return false;
  // Default: mock when no key is configured.
  return !process.env.SARVAM_API_KEY;
}

let client: SarvamAIClient | null = null;

function getClient(): SarvamAIClient {
  if (!client) {
    const apiKey = process.env.SARVAM_API_KEY;
    if (!apiKey) {
      throw new SarvamApiError(
        500,
        "SARVAM_API_KEY is not configured on the server. Set it in .env or enable MOCK_SARVAM=true.",
      );
    }
    client = new SarvamAIClient({ apiSubscriptionKey: apiKey });
  }
  return client;
}

// ---------------------------------------------------------------------------
// Error handling
// ---------------------------------------------------------------------------

export class SarvamApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Map any SDK / network error to a clean, user-facing JSON error. */
export function mapSarvamError(err: unknown): SarvamApiError {
  if (err instanceof SarvamApiError) return err;

  const anyErr = err as { statusCode?: number; status?: number; name?: string; message?: string };
  const status = anyErr?.statusCode ?? anyErr?.status ?? 500;
  const name = anyErr?.name ?? "";

  if (name.includes("Timeout") || /timeout|timed out|aborted/i.test(anyErr?.message ?? "")) {
    return new SarvamApiError(504, "Sarvam AI request timed out. Please try again.");
  }
  switch (status) {
    case 400:
      return new SarvamApiError(400, "Sarvam AI rejected the input (bad audio/document format or unsupported language).");
    case 402:
      return new SarvamApiError(402, "Sarvam AI credits are exhausted. Add credits at dashboard.sarvam.ai or enable MOCK_SARVAM=true.");
    case 403:
      return new SarvamApiError(403, "Invalid SARVAM_API_KEY. Check your .env configuration.");
    case 404:
      return new SarvamApiError(404, "The requested Sarvam resource was not found.");
    case 413:
      return new SarvamApiError(413, "The file is too large for Sarvam AI. Try a shorter recording or smaller document.");
    case 422:
      return new SarvamApiError(422, "Sarvam AI could not process this input. Please try again with a different file.");
    case 429:
      return new SarvamApiError(429, "Sarvam AI rate limit reached. Please wait a moment and try again.");
    case 500:
    case 502:
    case 503:
      return new SarvamApiError(503, "Sarvam AI is temporarily unavailable. Please try again shortly.");
    default:
      return new SarvamApiError(500, anyErr?.message ?? "Unexpected Sarvam AI error.");
  }
}

// ---------------------------------------------------------------------------
// Shared types
// ---------------------------------------------------------------------------

export type EntryType = "sale" | "expense" | "stock_note";

export interface ParsedEntry {
  type: EntryType;
  description: string;
  items: Array<{ name: string; qty?: number; price?: number }>;
  amount: number;
  party: string | null;
}

// ---------------------------------------------------------------------------
// 1. Speech-to-Text (Saaras)
// ---------------------------------------------------------------------------

const MOCK_TRANSCRIPTS: Record<string, string> = {
  "hi-IN": "Aaj dukaan par 1250 rupaye ki bikri hui, Ramesh ko 5 kilo chawal beche",
  "mr-IN": "Aaj 800 rupayanchi vikri zali, Suresh la 2 kilo dal dile",
  "ta-IN": "Innaiku kadaiyil 1500 ruba virpanai aachu, Kumar kitta 3 kilo arisi kuduthen",
  "te-IN": "Ee roju dukaanam lo 950 rupayala ammakam ayindi, Raju ki 4 kilo biyyam ichanu",
  "kn-IN": "Ivattu angadಿಯಲ್ಲಿ 1100 rupayi marata ayitu, Mahesh ge 2 kilo akki kotte",
  "ml-IN": "Innu kadayil 700 rupayude vila aayi, Anilinu 5 kilo ari koduthu",
  "bn-IN": "Ajke dokane 1300 takar bikri holo, Rabi ke 3 kilo chaal diyechi",
  "gu-IN": "Aaje dukan ma 600 rupiya nu vechan thayu, Rakesh ne 2 kilo chokha aapya",
  "pa-IN": "Ajj dukaan te 900 rupaye di vikri hoyi, Sohan nu 4 kilo chawal ditte",
  "en-IN": "Today the shop made a sale of 1250 rupees, sold 5 kilos of rice to Ramesh",
};

export async function transcribeAudio(
  file: File,
  languageCode: string,
): Promise<{ transcript: string; languageCode: string }> {
  if (isMockMode()) {
    // Simulate network latency so loading states are visible.
    await new Promise((r) => setTimeout(r, 900));
    return {
      transcript: MOCK_TRANSCRIPTS[languageCode] ?? MOCK_TRANSCRIPTS["en-IN"],
      languageCode,
    };
  }

  try {
    const response = await getClient().speechToText.transcribe({
      file,
      model: "saaras:v4",
      language_code: languageCode as never,
      mode: "transcribe",
    });
    const transcript = (response.transcript ?? "").trim();
    if (!transcript) {
      throw new SarvamApiError(422, "No speech could be detected in the audio. Please record again in a quieter place.");
    }
    return { transcript, languageCode: response.language_code ?? languageCode };
  } catch (err) {
    throw mapSarvamError(err);
  }
}

// ---------------------------------------------------------------------------
// 2. Structured parsing (Chat completions, JSON output)
// ---------------------------------------------------------------------------

const PARSE_SYSTEM_PROMPT = `You are VyaparVoice, a ledger parser for Indian shopkeepers (kirana stores).
Given a spoken or typed note in any Indian language or code-mixed speech (Hindi, Hinglish, Marathi, Tamil, Tanglish, Telugu, Kannada, Malayalam, Bengali, Gujarati, Punjabi, English), extract a structured ledger entry.

Return ONLY a JSON object with exactly these fields:
{
  "type": "sale" | "expense" | "stock_note",
  "description": "short English description of what happened",
  "items": [{"name": "item name", "qty": number or null, "price": number or null}],
  "amount": number in INR (total amount, 0 if none mentioned),
  "party": "customer or supplier name or null"
}

Rules:
- "sale" = goods sold to a customer (bikri, becha, vikri, virpanai, ammakam, marata, vila, bikri, vechan, vikri, sale, sold).
- "expense" = money spent / purchases / bills / rent / kharcha / kharida / khareed / purchase / bill / kiraya.
- "stock_note" = stock updates, inventory, godown notes, maal aaya, stock check.
- Amounts may be spoken as words ("paanch sau" = 500) or digits. Convert to a plain number.
- Party is the customer for sales and the supplier/shop for expenses.
- If an item quantity is spoken ("5 kilo chawal"), put qty=5 and name="chawal".
- Never add commentary outside the JSON.`;

export async function parseLedgerText(
  transcript: string,
  languageCode: string,
): Promise<ParsedEntry> {
  if (isMockMode()) {
    await new Promise((r) => setTimeout(r, 500));
    return mockParseLedgerText(transcript);
  }

  try {
    const response = await getClient().chat.completions({
      model: "sarvam-105b",
      messages: [
        { role: "system", content: PARSE_SYSTEM_PROMPT },
        {
          role: "user",
          content: `Language: ${languageCode}\nNote: "${transcript}"`,
        },
      ],
      temperature: 0.2,
      max_tokens: 800,
      reasoning_effort: "low",
      response_format: { type: "json_object" },
    });

    const content = response.choices?.[0]?.message?.content ?? "";
    const parsed = extractJson(content);
    if (!parsed) {
      throw new SarvamApiError(422, "Could not understand the note. Please rephrase and try again.");
    }
    return normalizeParsed(parsed, transcript);
  } catch (err) {
    throw mapSarvamError(err);
  }
}

function extractJson(text: string): Record<string, unknown> | null {
  if (!text) return null;
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
}

function normalizeParsed(raw: Record<string, unknown>, fallbackText: string): ParsedEntry {
  const typeRaw = String(raw.type ?? "sale").toLowerCase();
  const type: EntryType =
    typeRaw === "expense" ? "expense" : typeRaw === "stock_note" ? "stock_note" : "sale";

  const itemsRaw = Array.isArray(raw.items) ? raw.items : [];
  const items = itemsRaw
    .map((it) => {
      const obj = (it ?? {}) as Record<string, unknown>;
      return {
        name: String(obj.name ?? "Item"),
        qty: typeof obj.qty === "number" ? obj.qty : undefined,
        price: typeof obj.price === "number" ? obj.price : undefined,
      };
    })
    .filter((i) => i.name);

  const amount = typeof raw.amount === "number" && Number.isFinite(raw.amount) ? raw.amount : 0;
  const party = raw.party ? String(raw.party) : null;
  const description = raw.description ? String(raw.description) : fallbackText.slice(0, 140);

  return { type, description, items, amount, party };
}

// ---------------------------------------------------------------------------
// Mock heuristic parser (offline / demo mode)
// ---------------------------------------------------------------------------

const SALE_KEYWORDS = [
  "bikri", "becha", "bech", "beche", "vikri", "virpanai", "ammakam", "marata",
  "vila", "vechan", "sale", "sold", "bikroy", "bikri hui", "bikri holo",
  "vikri zali", "virpanai aachu", "ammakam ayindi", "marata ayitu",
];
const EXPENSE_KEYWORDS = [
  "kharcha", "kharida", "khareed", "kharid", "expense", "purchase", "bill",
  "kiraya", "rent", "kharch", "diya", "dile", "diye", "kuduthen", "ichanu",
  "kotte", "koduthu", "diyechi", "aapya", "ditte", "paid", "payment",
];
const STOCK_KEYWORDS = ["stock", "inventory", "godam", "godown", "maal", "check"];

const NUMBER_WORDS: Record<string, number> = {
  ek: 1, do: 2, teen: 3, char: 4, paanch: 5, cheh: 6, saat: 7, aath: 8, nau: 9,
  das: 10, bees: 20, tees: 30, pachaas: 50, sau: 100, hazaar: 1000,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
  nine: 9, ten: 10, twenty: 20, fifty: 50, hundred: 100, thousand: 1000,
};

function mockParseLedgerText(transcript: string): ParsedEntry {
  const lower = transcript.toLowerCase();

  let type: EntryType = "sale";
  if (STOCK_KEYWORDS.some((k) => lower.includes(k))) type = "stock_note";
  else if (EXPENSE_KEYWORDS.some((k) => lower.includes(k))) type = "expense";
  else if (SALE_KEYWORDS.some((k) => lower.includes(k))) type = "sale";

  // Amount: first explicit number (digits), else number-words.
  let amount = 0;
  const digitMatch = lower.match(/(\d[\d,]*\.?\d*)/);
  if (digitMatch) {
    amount = Number(digitMatch[1].replace(/,/g, "")) || 0;
  } else {
    const words = lower.split(/[^a-z]+/).filter(Boolean);
    let total = 0;
    let current = 0;
    for (const w of words) {
      const v = NUMBER_WORDS[w];
      if (v === undefined) continue;
      if (v >= 100) {
        total += (current || 1) * v;
        current = 0;
      } else {
        current += v;
      }
    }
    amount = total + current;
  }

  // Quantity + item: "<n> kilo <item>" / "<n> kg <item>"
  const items: ParsedEntry["items"] = [];
  const qtyMatch = lower.match(/(\d+)\s*(?:kilo|kg|kilos)\s+([a-z\u0900-\u097F\u0B80-\u0BFF\u0C00-\u0C7F\u0C80-\u0CFF\u0D00-\u0D7F\u0980-\u09FF\u0A80-\u0AFF\u0A00-\u0A7F]+)/);
  if (qtyMatch) {
    items.push({ name: qtyMatch[2], qty: Number(qtyMatch[1]) });
  }

  // Party: "<Name> ko/ko/kitta/ki/ge/nu/ke/ne" patterns, else a capitalised word.
  let party: string | null = null;
  const partyMatch = transcript.match(/([A-Z][a-zA-Z\u0900-\u0D7F]{2,})\s+(?:ko|ko|kitta|ki|ge|nu|ke|ne|to)\b/);
  if (partyMatch) party = partyMatch[1];
  else if (type === "expense") party = "Supplier";
  else if (type === "sale") party = "Customer";

  const description =
    type === "sale"
      ? `Sale recorded from voice note`
      : type === "expense"
        ? `Expense recorded from voice note`
        : `Stock note recorded from voice note`;

  return { type, description, items, amount, party };
}

// ---------------------------------------------------------------------------
// 3. Translation (Mayura)
// ---------------------------------------------------------------------------

export async function translateText(text: string, targetLanguageCode: string): Promise<string> {
  if (isMockMode()) {
    await new Promise((r) => setTimeout(r, 400));
    return text; // Mock: keep the original text.
  }
  try {
    const response = await getClient().text.translate({
      input: text,
      source_language_code: "auto",
      target_language_code: targetLanguageCode as never,
    });
    return response.translated_text || text;
  } catch (err) {
    throw mapSarvamError(err);
  }
}

// ---------------------------------------------------------------------------
// 4. Text-to-Speech (Bulbul)
// ---------------------------------------------------------------------------

export interface SpeakResult {
  /** Base64-encoded audio (mp3). Empty string in mock mode. */
  audioBase64: string;
  /** The text that was spoken (after translation, if any). */
  text: string;
  mock: boolean;
}

export async function speakText(text: string, languageCode: string): Promise<SpeakResult> {
  if (isMockMode()) {
    await new Promise((r) => setTimeout(r, 600));
    return { audioBase64: "", text, mock: true };
  }

  const speaker = speakerFor(languageCode);
  try {
    const response = await getClient().textToSpeech.convert({
      text,
      language_code: languageCode as never,
      model: "bulbul:v4-flash",
      speaker: speaker as never,
      output_audio_codec: "mp3",
    });
    const audio = response.audios?.[0] ?? "";
    if (!audio) throw new SarvamApiError(502, "Sarvam TTS returned no audio.");
    return { audioBase64: audio, text, mock: false };
  } catch (err) {
    const mapped = mapSarvamError(err);
    // Persona voices are language-specific; retry once with the default voice.
    if (mapped.status === 400) {
      try {
        const retry = await getClient().textToSpeech.convert({
          text,
          language_code: languageCode as never,
          model: "bulbul:v4-flash",
          output_audio_codec: "mp3",
        });
        const audio = retry.audios?.[0] ?? "";
        if (audio) return { audioBase64: audio, text, mock: false };
      } catch {
        // fall through to the original error
      }
    }
    throw mapped;
  }
}

// ---------------------------------------------------------------------------
// 5. Document AI (extract schema-defined fields from bills/receipts)
// ---------------------------------------------------------------------------

export const BILL_SCHEMA = {
  type: "object",
  properties: {
    supplier_name: { type: "string", description: "Name of the supplier or shop on the bill" },
    bill_number: { type: "string", description: "Invoice or bill number if present" },
    bill_date: { type: "string", description: "Date printed on the bill" },
    total_amount: { type: "number", description: "Grand total amount payable in INR" },
    items: {
      type: "array",
      description: "Line items on the bill",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          qty: { type: "number" },
          price: { type: "number" },
        },
      },
    },
  },
};

export interface DocExtractResult {
  supplier_name?: string;
  bill_number?: string;
  bill_date?: string;
  total_amount?: number;
  items?: Array<{ name: string; qty?: number; price?: number }>;
}

export async function submitDocExtract(file: File): Promise<string> {
  if (isMockMode()) {
    await new Promise((r) => setTimeout(r, 400));
    return `mock-job-${Date.now()}`;
  }
  try {
    const response = await getClient().docAi.extract({
      file: [file],
      schema: JSON.stringify(BILL_SCHEMA),
      output_format: "json",
    });
    return response.job_id;
  } catch (err) {
    throw mapSarvamError(err);
  }
}

export type DocJobStatus = "queued" | "processing" | "completed" | "failed";

export async function getDocJobStatus(
  jobId: string,
): Promise<{ status: DocJobStatus; result?: DocExtractResult; error?: string }> {
  if (isMockMode()) {
    // Mock lifecycle is driven by the API route using elapsed time.
    return { status: "processing" };
  }
  try {
    const response = await getClient().docAi.getStatus(jobId);
    const status = String(response.status ?? "queued").toLowerCase();
    const normalized: DocJobStatus =
      status === "completed" || status === "success"
        ? "completed"
        : status === "failed" || status === "error"
          ? "failed"
          : status === "processing" || status === "running"
            ? "processing"
            : "queued";

    if (normalized === "completed") {
      const result = await fetchDocResults(jobId);
      return { status: normalized, result };
    }
    return { status: normalized };
  } catch (err) {
    throw mapSarvamError(err);
  }
}

async function fetchDocResults(jobId: string): Promise<DocExtractResult | undefined> {
  try {
    const response = (await getClient().docAi.getResults(jobId)) as unknown as {
      result?: Record<string, unknown>;
      documents?: Array<Record<string, unknown>>;
    };
    const raw = response.result ?? response.documents?.[0]?.result ?? {};
    const obj = (raw ?? {}) as Record<string, unknown>;
    const itemsRaw = Array.isArray(obj.items) ? obj.items : [];
    return {
      supplier_name: obj.supplier_name ? String(obj.supplier_name) : undefined,
      bill_number: obj.bill_number ? String(obj.bill_number) : undefined,
      bill_date: obj.bill_date ? String(obj.bill_date) : undefined,
      total_amount: typeof obj.total_amount === "number" ? obj.total_amount : undefined,
      items: itemsRaw.map((it) => {
        const o = (it ?? {}) as Record<string, unknown>;
        return {
          name: String(o.name ?? "Item"),
          qty: typeof o.qty === "number" ? o.qty : undefined,
          price: typeof o.price === "number" ? o.price : undefined,
        };
      }),
    };
  } catch {
    return undefined;
  }
}

/** Deterministic mock extraction used by the bills API in mock mode. */
export function mockDocExtract(fileName: string): DocExtractResult {
  const seed = fileName.split("").reduce((a, c) => a + c.charCodeAt(0), 0);
  const suppliers = ["Sharma General Store", "Patel Wholesale Traders", "Gupta Kirana Distributors", "Meena Provision House"];
  const itemSets = [
    [{ name: "Basmati Rice 25kg", qty: 2, price: 1450 }, { name: "Toor Dal 5kg", qty: 3, price: 620 }],
    [{ name: "Atta 10kg", qty: 4, price: 420 }, { name: "Sugar 5kg", qty: 2, price: 210 }],
    [{ name: "Mustard Oil 1L", qty: 12, price: 165 }, { name: "Tea 500g", qty: 6, price: 290 }],
  ];
  const items = itemSets[seed % itemSets.length];
  const total = items.reduce((sum, i) => sum + (i.price ?? 0) * (i.qty ?? 1), 0);
  return {
    supplier_name: suppliers[seed % suppliers.length],
    bill_number: `INV-${1000 + (seed % 900)}`,
    bill_date: new Date().toISOString().slice(0, 10),
    total_amount: total,
    items,
  };
}

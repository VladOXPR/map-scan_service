import { GoogleAuth } from "google-auth-library";

/**
 * The CRCL photo page (public/circle) checks invitations against, and logs
 * activity to, the "Quarterly Event Planning" Google Sheet.
 *
 * - Guests: "Guest List" tab, email in column D, invited when column A is checked.
 *   A cell may hold several emails separated by commas; any of them gets in.
 * - Activity: one row per event appended to the "CRCL Activity" tab.
 *
 * On Cloud Run this authenticates as the service's runtime service account,
 * which needs Editor access to the sheet. Locally it uses Application Default
 * Credentials, or CIRCLE_SHEETS_ACCESS_TOKEN if set.
 */

const SHEET_ID = process.env.CIRCLE_SHEET_ID?.trim() || "1a6QoWwZ7YzlyqOcI0ZegCoO6SE64kwnVpf7xSYgkH-o";
const GUEST_RANGE = "'Guest List'!A5:D";
const ACTIVITY_RANGE = "'CRCL Activity'!A:F";
const GUESTS_TTL_MS = 60_000;
const API = "https://sheets.googleapis.com/v4/spreadsheets";

export type CircleAction = "signed_in" | "rejected" | "download" | "viewed_previous";

export interface Guest {
  name: string;
}

let auth: GoogleAuth | null = null;

async function accessToken(): Promise<string> {
  const fixed = process.env.CIRCLE_SHEETS_ACCESS_TOKEN?.trim();
  if (fixed) return fixed;
  auth ??= new GoogleAuth({ scopes: ["https://www.googleapis.com/auth/spreadsheets"] });
  const token = await auth.getAccessToken();
  if (!token) throw new Error("circle: no Google access token");
  return token;
}

async function sheets(path: string, init?: RequestInit): Promise<unknown> {
  const response = await fetch(`${API}/${SHEET_ID}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json", ...init?.headers },
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`circle: Sheets ${response.status} ${await response.text().catch(() => "")}`);
  return response.json();
}

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

/** Parses Guest List rows (A..D) into email -> guest, keeping only checked rows. */
export function parseGuestRows(rows: unknown[][]): Map<string, Guest> {
  const guests = new Map<string, Guest>();
  for (const row of rows) {
    // The Sheets API leaves trailing empty cells off a row.
    const [checked, name, , emails] = [0, 1, 2, 3].map((i) => String(row[i] ?? ""));
    if (checked.trim().toUpperCase() !== "TRUE") continue;
    for (const email of emails.split(/[,;\s]+/)) {
      const key = normalizeEmail(email);
      if (key.includes("@")) guests.set(key, { name: name.trim() });
    }
  }
  return guests;
}

let cached: { at: number; guests: Promise<Map<string, Guest>> } | null = null;

/** The invited guests, read from the sheet at most once a minute. */
export function getGuests(): Promise<Map<string, Guest>> {
  if (cached && Date.now() - cached.at < GUESTS_TTL_MS) return cached.guests;
  const guests = (async () => {
    const body = (await sheets(`/values/${encodeURIComponent(GUEST_RANGE)}?valueRenderOption=UNFORMATTED_VALUE`)) as {
      values?: unknown[][];
    };
    return parseGuestRows(body.values ?? []);
  })();
  cached = { at: Date.now(), guests };
  guests.catch(() => {
    if (cached?.guests === guests) cached = null;
  });
  return guests;
}

/** Keeps text typed by visitors from being read as a formula by the sheet. */
export function sheetText(value: string): string {
  const clean = value.replace(/[\u0000-\u001f]/g, " ").slice(0, 254);
  return /^[=+\-@]/.test(clean) ? `'${clean}` : clean;
}

export function deviceFrom(userAgent: string | null): string {
  const ua = userAgent ?? "";
  if (/iPhone/i.test(ua)) return "iPhone";
  if (/iPad/i.test(ua)) return "iPad";
  if (/Android/i.test(ua)) return "Android";
  if (/Macintosh/i.test(ua)) return "Mac";
  if (/Windows/i.test(ua)) return "Windows";
  return "Other";
}

/** "2026-12-13 14:05:09" in Chicago time, which the sheet reads as a date-time. */
export function chicagoTime(date = new Date()): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Chicago",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second}`;
}

export interface ActivityRow {
  name: string;
  email: string;
  action: CircleAction;
  event: string;
  device: string;
}

/** Appends one row: Time | Name | Email | Action | Event | Device. */
export async function logActivity(row: ActivityRow): Promise<void> {
  const values = [[chicagoTime(), sheetText(row.name), sheetText(row.email), row.action, sheetText(row.event), row.device]];
  await sheets(
    `/values/${encodeURIComponent(ACTIVITY_RANGE)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    { method: "POST", body: JSON.stringify({ values }) },
  );
}

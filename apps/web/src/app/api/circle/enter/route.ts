import { NextResponse, type NextRequest } from "next/server";
import { deviceFrom, getGuests, logActivity, normalizeEmail } from "@/lib/circleSheet";

export const dynamic = "force-dynamic";

const EMAIL_RE = /^\S+@\S+\.\S+$/;
const WINDOW_MS = 60_000;
const MAX_TRIES = 10;
const tries = new Map<string, number[]>();

/** At most MAX_TRIES checks a minute per IP, so the list can't be guessed in bulk. */
function limited(ip: string): boolean {
  const now = Date.now();
  const recent = (tries.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  tries.set(ip, recent);
  if (tries.size > 5000) tries.clear();
  return recent.length > MAX_TRIES;
}

/** Circle door: is this email on the guest list? Every attempt is logged to the sheet. */
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { email?: unknown } | null;
  const typed = typeof body?.email === "string" ? body.email.trim().slice(0, 254) : "";
  if (!EMAIL_RE.test(typed)) return NextResponse.json({ ok: false }, { status: 400 });

  // Cloud Run's front end appends the real client IP last; earlier entries are client-supplied.
  const ip = request.headers.get("x-forwarded-for")?.split(",").pop()?.trim() || "unknown";
  if (limited(ip)) return NextResponse.json({ ok: false, error: "too_many" }, { status: 429 });

  let guest;
  try {
    guest = (await getGuests()).get(normalizeEmail(typed));
  } catch (error) {
    console.error("[circle] guest list unavailable", error);
    return NextResponse.json({ ok: false, error: "unavailable" }, { status: 503 });
  }

  try {
    await logActivity({
      name: guest?.name ?? "",
      email: normalizeEmail(typed),
      action: guest ? "signed_in" : "rejected",
      event: "",
      device: deviceFrom(request.headers.get("user-agent")),
    });
  } catch (error) {
    // Letting a guest in matters more than the log line.
    console.error("[circle] could not log sign-in", error);
  }

  return NextResponse.json({ ok: Boolean(guest) });
}

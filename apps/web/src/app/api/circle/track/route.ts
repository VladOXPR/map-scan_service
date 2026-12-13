import { NextResponse, type NextRequest } from "next/server";
import { deviceFrom, getGuests, logActivity, normalizeEmail, type CircleAction } from "@/lib/circleSheet";

export const dynamic = "force-dynamic";

const ACTIONS: CircleAction[] = ["download", "viewed_previous"];
const EVENTS = ["Winter 26", "Fall 26"];

/** Circle activity after sign-in: Download clicks and scrolling to an earlier event. Guests only. */
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const email = typeof body?.email === "string" ? normalizeEmail(body.email) : "";
  const action = body?.action as CircleAction;
  const event = typeof body?.event === "string" ? body.event : "";
  if (!email || !ACTIONS.includes(action) || !EVENTS.includes(event)) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  try {
    const guest = (await getGuests()).get(email);
    if (!guest) return NextResponse.json({ ok: false }, { status: 403 });
    await logActivity({ name: guest.name, email, action, event, device: deviceFrom(request.headers.get("user-agent")) });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[circle] could not log activity", error);
    return NextResponse.json({ ok: false }, { status: 503 });
  }
}

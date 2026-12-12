import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

/**
 * True when `header` is exactly `Bearer <expected>`. The secret is compared
 * in constant time, so response timing can't be used to guess it a character
 * at a time. Only the Authorization header is accepted (Vercel Cron sends
 * it automatically); secrets in URLs end up in logs and browser history.
 */
export function bearerMatches(header: string | null | undefined, expected: string): boolean {
  if (!expected || !header) return false;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match) return false;
  const provided = Buffer.from(match[1].trim());
  const wanted = Buffer.from(expected);
  if (provided.length !== wanted.length) return false;
  return timingSafeEqual(provided, wanted);
}

/**
 * Shared gate for the cron routes. Returns a response to send straight back
 * when the request must not run (secret not configured: 500, wrong or
 * missing secret: 401), or null when it is allowed to proceed.
 */
export function requireCronAuth(req: NextRequest): NextResponse | null {
  const expected = process.env.CRON_SECRET;
  if (!expected) {
    return NextResponse.json(
      { ok: false, error: "CRON_SECRET not configured on the server" },
      { status: 500 },
    );
  }
  if (!bearerMatches(req.headers.get("authorization"), expected)) {
    return NextResponse.json({ ok: false, error: "unauthorised" }, { status: 401 });
  }
  return null;
}

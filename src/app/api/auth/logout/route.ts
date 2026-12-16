import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { clearSessionCookie, revokeToken, SESSION_COOKIE_NAME } from "@/lib/auth";

export async function POST(req: Request) {
  const store = await cookies();
  const existing = store.get(SESSION_COOKIE_NAME)?.value;
  revokeToken(existing);

  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res, req);
  return res;
}

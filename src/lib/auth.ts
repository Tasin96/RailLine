import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { getAppDb } from "@/db";

export const SESSION_COOKIE_NAME = "railline_session";
const SESSION_TTL_SEC = 60 * 60 * 24 * 7; // 7 days

let ephemeralTestSecret: string | null = null;

function getSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET environment variable must be configured in production.");
  }
  if (!ephemeralTestSecret) {
    ephemeralTestSecret = crypto.randomBytes(32).toString("hex");
  }
  return ephemeralTestSecret;
}

export interface SessionPayload {
  sub: string;
  jti: string;
  exp: number;
}

export interface AuthUser {
  id: string;
  fullName: string;
  mobileNumber: string;
  email: string | null;
  dob: string;
  idType: "nid" | "birth_cert" | "foreign_passport";
  idNumber: string;
  idVerified: boolean;
  role: "passenger" | "admin";
}

function signToken(payload: SessionPayload): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(body)
    .digest("base64url");
  return `${body}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(body)
    .digest("base64url");

  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SessionPayload;
    if (!parsed.sub || !parsed.jti || typeof parsed.exp !== "number") return null;
    if (parsed.exp * 1000 <= Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function createSessionCookieValue(userId: string): {
  token: string;
  maxAge: number;
} {
  const jti = crypto.randomUUID();
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SEC;
  return {
    token: signToken({ sub: userId, jti, exp }),
    maxAge: SESSION_TTL_SEC,
  };
}

export function getUserFromSessionToken(token: string | undefined | null): AuthUser | null {
  if (!token) return null;
  const payload = verifySessionToken(token);
  if (!payload) return null;

  const db = getAppDb();
  const revoked = db
    .prepare("SELECT jti FROM revoked_tokens WHERE jti = ?")
    .get(payload.jti) as { jti: string } | undefined;
  if (revoked) return null;

  const row = db
    .prepare(
      "SELECT id, full_name, mobile_number, email, dob, id_type, id_number, id_verified, role FROM users WHERE id = ?"
    )
    .get(payload.sub) as
    | {
        id: string;
        full_name: string;
        mobile_number: string;
        email: string | null;
        dob: string;
        id_type: "nid" | "birth_cert" | "foreign_passport";
        id_number: string;
        id_verified: number;
        role: "passenger" | "admin";
      }
    | undefined;

  if (!row) return null;

  return {
    id: row.id,
    fullName: row.full_name,
    mobileNumber: row.mobile_number,
    email: row.email,
    dob: row.dob,
    idType: row.id_type,
    idNumber: row.id_number,
    idVerified: Boolean(row.id_verified),
    role: row.role,
  };
}

/**
 * Reads and verifies the current request's authenticated user from HttpOnly cookies.
 */
export async function getCurrentUser(): Promise<AuthUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE_NAME)?.value;
  return getUserFromSessionToken(token);
}

/**
 * Revokes a session JWT identifier on logout.
 */
export function revokeToken(token: string | undefined | null): void {
  if (!token) return;
  const payload = verifySessionToken(token);
  if (!payload) return;
  const db = getAppDb();
  db.prepare("INSERT OR IGNORE INTO revoked_tokens (jti, expires_at) VALUES (?, ?)").run(
    payload.jti,
    new Date(payload.exp * 1000).toISOString()
  );
}

function isSecureTransport(req?: Request): boolean {
  if (req?.headers.get("x-forwarded-proto") === "https") return true;
  if (process.env.NEXT_PUBLIC_APP_URL?.startsWith("https://")) return true;
  return false;
}

/**
 * Sets an HttpOnly session cookie with transport-appropriate Secure flag.
 */
export function attachSessionCookie(res: NextResponse, req: Request, userId: string): void {
  const { token, maxAge } = createSessionCookieValue(userId);
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureTransport(req),
    path: "/",
    maxAge,
  });
}

/**
 * Clears the session cookie on sign out.
 */
export function clearSessionCookie(res: NextResponse, req: Request): void {
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureTransport(req),
    path: "/",
    maxAge: 0,
  });
}

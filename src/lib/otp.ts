import crypto from "node:crypto";
import { getAppDb } from "@/db";

const OTP_TTL_MS = 5 * 60 * 1000;

export type OtpPurpose = "register" | "reset_password" | "purchase" | "refund";

let ephemeralOtpSecret: string | null = null;

function getOtpPepper(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) return configured;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be set in production.");
  }
  if (!ephemeralOtpSecret) {
    ephemeralOtpSecret = crypto.randomBytes(32).toString("hex");
  }
  return ephemeralOtpSecret;
}

function hashOtp(code: string, challengeId: string): string {
  return crypto.createHash("sha256").update(`${challengeId}:${code}:${getOtpPepper()}`).digest("hex");
}

export function isTestOtpEchoEnabled(): boolean {
  return process.env.ALLOW_TEST_OTP_ECHO === "true";
}

/**
 * Creates a hashed 6-digit SMS OTP challenge with a 5-minute TTL.
 */
export function issueOtpChallenge(params: {
  userId?: string | null;
  mobileNumber: string;
  purpose: OtpPurpose;
  payload?: Record<string, unknown>;
}): { challengeId: string; expiresAt: string; devOtp?: string } {
  const db = getAppDb();
  const challengeId = crypto.randomUUID();
  const code = String(crypto.randomInt(100000, 999999));
  const now = new Date();
  const expiresAt = new Date(now.getTime() + OTP_TTL_MS).toISOString();

  db.prepare(
    "INSERT INTO otp_challenges (id, user_id, mobile_number, purpose, code_hash, payload_json, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
  ).run(
    challengeId,
    params.userId ?? null,
    params.mobileNumber,
    params.purpose,
    hashOtp(code, challengeId),
    JSON.stringify(params.payload ?? {}),
    expiresAt,
    now.toISOString()
  );

  return {
    challengeId,
    expiresAt,
    ...(isTestOtpEchoEnabled() ? { devOtp: code } : {}),
  };
}

/**
 * Verifies and marks an OTP challenge consumed atomically.
 */
export function verifyAndConsumeOtp(params: {
  challengeId: string;
  code: string;
  purpose: OtpPurpose;
  userId?: string | null;
}): { ok: true; mobileNumber: string; payload: Record<string, unknown> } | { ok: false; error: string } {
  const db = getAppDb();
  const row = db
    .prepare(
      "SELECT id, user_id, mobile_number, purpose, code_hash, payload_json, expires_at, verified_at FROM otp_challenges WHERE id = ?"
    )
    .get(params.challengeId) as
    | {
        id: string;
        user_id: string | null;
        mobile_number: string;
        purpose: OtpPurpose;
        code_hash: string;
        payload_json: string;
        expires_at: string;
        verified_at: string | null;
      }
    | undefined;

  if (!row || row.purpose !== params.purpose) {
    return { ok: false, error: "Invalid OTP challenge." };
  }
  if (params.userId && row.user_id && row.user_id !== params.userId) {
    return { ok: false, error: "OTP challenge does not belong to your account." };
  }
  if (row.verified_at) {
    return { ok: false, error: "This verification code has already been used." };
  }
  if (Date.parse(row.expires_at) <= Date.now()) {
    return { ok: false, error: "Verification code expired. Request a new code." };
  }

  const submittedHash = hashOtp(params.code.trim(), row.id);
  const a = Buffer.from(submittedHash, "hex");
  const b = Buffer.from(row.code_hash, "hex");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, error: "Incorrect 6-digit verification code." };
  }

  db.prepare("UPDATE otp_challenges SET verified_at = ? WHERE id = ?").run(
    new Date().toISOString(),
    row.id
  );

  return {
    ok: true,
    mobileNumber: row.mobile_number,
    payload: JSON.parse(row.payload_json || "{}") as Record<string, unknown>,
  };
}

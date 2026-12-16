import { z } from "zod";
import { NextResponse } from "next/server";
import { AuthConflictError, createVerifiedIdUser } from "@/repositories/authRepo";
import { attachSessionCookie } from "@/lib/auth";
import { jsonError } from "@/lib/http";
import { verifyAndConsumeOtp } from "@/lib/otp";

const CompleteSchema = z.object({
  challengeId: z.string().uuid(),
  otp: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit SMS code."),
  password: z.string().min(8, "Password must be at least 8 characters.").max(128),
  email: z.string().email().optional().or(z.literal("")),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = CompleteSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid input.");
    }

    const verified = verifyAndConsumeOtp({
      challengeId: parsed.data.challengeId,
      code: parsed.data.otp,
      purpose: "register",
    });

    if (!verified.ok) {
      return jsonError(400, "INVALID_OTP", verified.error);
    }

    const user = createVerifiedIdUser({
      fullName: String(verified.payload.fullName),
      mobileNumber: verified.mobileNumber,
      dob: String(verified.payload.dob),
      idNumber: String(verified.payload.idNumber),
      password: parsed.data.password,
      email: parsed.data.email || undefined,
    });

    const res = NextResponse.json({ user }, { status: 201 });
    attachSessionCookie(res, req, user.id);
    return res;
  } catch (err) {
    if (err instanceof AuthConflictError) {
      return jsonError(409, "IDENTIFIER_CONFLICT", err.message);
    }
    console.error("POST /api/auth/register/id/complete failed:", err);
    return jsonError(500, "INTERNAL_ERROR", "Unable to complete registration.");
  }
}

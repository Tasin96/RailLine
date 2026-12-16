import { z } from "zod";
import { updateUserPasswordByMobile } from "@/repositories/authRepo";
import { jsonError, jsonOk } from "@/lib/http";
import { verifyAndConsumeOtp } from "@/lib/otp";

const ResetSchema = z.object({
  challengeId: z.string().uuid(),
  otp: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit SMS code."),
  newPassword: z.string().min(8, "New password must be at least 8 characters.").max(128),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = ResetSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid input.");
    }

    const verified = verifyAndConsumeOtp({
      challengeId: parsed.data.challengeId,
      code: parsed.data.otp,
      purpose: "reset_password",
    });

    if (!verified.ok) {
      return jsonError(400, "INVALID_OTP", verified.error);
    }

    updateUserPasswordByMobile(verified.mobileNumber, parsed.data.newPassword);
    return jsonOk({ ok: true });
  } catch (err) {
    console.error("POST /api/auth/reset-password failed:", err);
    return jsonError(500, "INTERNAL_ERROR", "Unable to update password.");
  }
}

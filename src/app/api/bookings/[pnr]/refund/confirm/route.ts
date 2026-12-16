import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/http";
import { verifyAndConsumeOtp } from "@/lib/otp";
import {
  DomainForbiddenError,
  DomainValidationError,
  executeOnlineRefund,
} from "@/repositories/bookingRepo";

const ConfirmRefundSchema = z.object({
  challengeId: z.string().uuid(),
  otp: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit SMS code."),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ pnr: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return jsonError(401, "UNAUTHORIZED", "Authentication required.");
    }

    const { pnr } = await context.params;
    const body = await req.json();
    const parsed = ConfirmRefundSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid OTP.");
    }

    const verified = verifyAndConsumeOtp({
      challengeId: parsed.data.challengeId,
      code: parsed.data.otp,
      purpose: "refund",
      userId: user.id,
    });
    if (!verified.ok) {
      return jsonError(400, "INVALID_OTP", verified.error);
    }
    if (String(verified.payload.pnr).toUpperCase() !== pnr.toUpperCase()) {
      return jsonError(400, "INVALID_OTP", "OTP challenge does not match this ticket PNR.");
    }

    const result = executeOnlineRefund(pnr.toUpperCase(), user.id);
    return jsonOk({ refund: result });
  } catch (err) {
    if (err instanceof DomainForbiddenError) {
      return jsonError(403, "FORBIDDEN", err.message);
    }
    if (err instanceof DomainValidationError) {
      return jsonError(400, "VALIDATION_ERROR", err.message);
    }
    console.error("POST /api/bookings/[pnr]/refund/confirm failed:", err);
    return jsonError(500, "INTERNAL_ERROR", "Unable to complete ticket refund.");
  }
}

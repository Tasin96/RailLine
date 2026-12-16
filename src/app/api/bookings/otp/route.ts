import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { getClientIp, jsonError, jsonOk } from "@/lib/http";
import { issueOtpChallenge } from "@/lib/otp";
import { checkRateLimit } from "@/lib/rateLimit";
import {
  DomainForbiddenError,
  DomainValidationError,
  getActiveHoldForBooking,
} from "@/repositories/bookingRepo";

const OtpReqSchema = z.object({
  holdId: z.string().uuid(),
});

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return jsonError(401, "UNAUTHORIZED", "Authentication required.");
    }

    const ip = getClientIp(req);
    const rate = checkRateLimit(`book-otp:${user.id}:${ip}`, 10, 60_000);
    if (!rate.allowed) {
      return jsonError(429, "RATE_LIMITED", `Too many OTP requests. Retry in ${rate.retryAfterSec}s.`);
    }

    const body = await req.json();
    const parsed = OtpReqSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(400, "VALIDATION_ERROR", "Valid seat hold ID is required.");
    }

    getActiveHoldForBooking(parsed.data.holdId, user.id);
    const challenge = issueOtpChallenge({
      userId: user.id,
      mobileNumber: user.mobileNumber,
      purpose: "purchase",
      payload: { holdId: parsed.data.holdId },
    });

    return jsonOk(challenge, 200);
  } catch (err) {
    if (err instanceof DomainForbiddenError) {
      return jsonError(403, "FORBIDDEN", err.message);
    }
    if (err instanceof DomainValidationError) {
      return jsonError(400, "VALIDATION_ERROR", err.message);
    }
    console.error("POST /api/bookings/otp failed:", err);
    return jsonError(500, "INTERNAL_ERROR", "Unable to send purchase verification code.");
  }
}

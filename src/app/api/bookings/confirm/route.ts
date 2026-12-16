import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/http";
import { verifyAndConsumeOtp } from "@/lib/otp";
import {
  createPendingBookingFromHold,
  DomainForbiddenError,
  DomainValidationError,
} from "@/repositories/bookingRepo";

const ConfirmBookingSchema = z.object({
  holdId: z.string().uuid(),
  challengeId: z.string().uuid(),
  otp: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit verification code."),
  boardingStationId: z.string().min(1),
  passengers: z
    .array(
      z.object({
        fullName: z.string().trim().min(2, "Passenger name is required.").max(120),
        passengerType: z.enum(["adult", "minor"]),
      })
    )
    .min(1)
    .max(4),
});

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return jsonError(401, "UNAUTHORIZED", "Authentication required.");
    }

    const body = await req.json();
    const parsed = ConfirmBookingSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid passenger payload.");
    }

    const verified = verifyAndConsumeOtp({
      challengeId: parsed.data.challengeId,
      code: parsed.data.otp,
      purpose: "purchase",
      userId: user.id,
    });

    if (!verified.ok) {
      return jsonError(400, "INVALID_OTP", verified.error);
    }
    if (verified.payload.holdId !== parsed.data.holdId) {
      return jsonError(400, "INVALID_OTP", "OTP challenge does not match this seat reservation.");
    }

    const booking = createPendingBookingFromHold({
      holdId: parsed.data.holdId,
      userId: user.id,
      boardingStationId: parsed.data.boardingStationId,
      passengers: parsed.data.passengers,
    });

    return jsonOk(booking, 201);
  } catch (err) {
    if (err instanceof DomainForbiddenError) {
      return jsonError(403, "FORBIDDEN", err.message);
    }
    if (err instanceof DomainValidationError) {
      return jsonError(400, "VALIDATION_ERROR", err.message);
    }
    console.error("POST /api/bookings/confirm failed:", err);
    return jsonError(500, "INTERNAL_ERROR", "Unable to confirm passenger booking.");
  }
}

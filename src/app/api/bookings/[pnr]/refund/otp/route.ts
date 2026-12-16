import { getCurrentUser } from "@/lib/auth";
import { getClientIp, jsonError, jsonOk } from "@/lib/http";
import { issueOtpChallenge } from "@/lib/otp";
import { checkRateLimit } from "@/lib/rateLimit";
import {
  DomainForbiddenError,
  getBookingDetailsForOwner,
} from "@/repositories/bookingRepo";

export async function POST(
  req: Request,
  context: { params: Promise<{ pnr: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return jsonError(401, "UNAUTHORIZED", "Authentication required.");
    }

    const ip = getClientIp(req);
    const rate = checkRateLimit(`refund-otp:${user.id}:${ip}`, 10, 60_000);
    if (!rate.allowed) {
      return jsonError(429, "RATE_LIMITED", `Too many refund OTP requests. Retry in ${rate.retryAfterSec}s.`);
    }

    const { pnr } = await context.params;
    const booking = getBookingDetailsForOwner(pnr, user.id);
    if (!booking) {
      return jsonError(404, "BOOKING_NOT_FOUND", "Ticket PNR not found.");
    }
    if (booking.status !== "issued") {
      return jsonError(400, "NOT_REFUNDABLE", `Ticket status '${booking.status}' is not eligible for refund.`);
    }
    if (!booking.refundQuote?.eligible) {
      return jsonError(
        400,
        "NOT_REFUNDABLE",
        booking.refundQuote?.reason ?? "Ticket is not eligible for online refund."
      );
    }

    const challenge = issueOtpChallenge({
      userId: user.id,
      mobileNumber: user.mobileNumber,
      purpose: "refund",
      payload: { pnr: booking.pnr },
    });

    return jsonOk({
      quote: booking.refundQuote,
      ...challenge,
    });
  } catch (err) {
    if (err instanceof DomainForbiddenError) {
      return jsonError(403, "FORBIDDEN", err.message);
    }
    console.error("POST /api/bookings/[pnr]/refund/otp failed:", err);
    return jsonError(500, "INTERNAL_ERROR", "Unable to initiate refund verification.");
  }
}

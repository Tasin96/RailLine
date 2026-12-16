import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/http";
import { getBkashReceiverNumber } from "@/lib/paymentConfig";
import {
  DomainConflictError,
  DomainForbiddenError,
  DomainValidationError,
  processPaymentCheckout,
} from "@/repositories/bookingRepo";

const CheckoutSchema = z.object({
  pnr: z.string().trim().min(4),
  provider: z.enum([
    "bkash",
    "nagad",
    "rocket",
    "upay",
    "tap",
    "visa",
    "mastercard",
    "amex",
    "nexus",
  ]),
  idempotencyKey: z.string().trim().min(8).max(120),
  senderNumber: z.string().trim().regex(/^\+?[0-9]{8,20}$/, "Enter a valid sender mobile number.").optional().or(z.literal("")),
  trxId: z.string().trim().regex(/^[A-Za-z0-9]{4,32}$/, "Transaction ID must be 4–32 alphanumeric characters.").optional().or(z.literal("")),
  simulateOutcome: z.enum(["success", "failed", "timeout_reversal"]).optional(),
});

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return jsonError(401, "UNAUTHORIZED", "Authentication required.");
    }

    const body = await req.json();
    const parsed = CheckoutSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid payment payload.");
    }

    const allowSimulation = process.env.ALLOW_DEMO_PAYMENT_SIMULATION === "true";
    const receiverNumber =
      parsed.data.provider === "bkash" ? getBkashReceiverNumber() || null : null;

    const result = processPaymentCheckout({
      userId: user.id,
      pnr: parsed.data.pnr.toUpperCase(),
      provider: parsed.data.provider,
      idempotencyKey: parsed.data.idempotencyKey,
      receiverNumber,
      senderNumber: parsed.data.senderNumber || null,
      trxId: parsed.data.trxId || null,
      simulateOutcome: allowSimulation ? parsed.data.simulateOutcome ?? "success" : "success",
    });

    return jsonOk({
      ...result,
      pdfUrl: result.bookingStatus === "issued" ? `/api/bookings/${result.pnr}/ticket` : null,
    });
  } catch (err) {
    if (err instanceof DomainForbiddenError) {
      return jsonError(403, "FORBIDDEN", err.message);
    }
    if (err instanceof DomainConflictError) {
      return jsonError(409, "PAYMENT_CONFLICT", err.message);
    }
    if (err instanceof DomainValidationError) {
      return jsonError(400, "VALIDATION_ERROR", err.message);
    }
    console.error("POST /api/payments/checkout failed:", err);
    return jsonError(500, "INTERNAL_ERROR", "Unable to complete checkout.");
  }
}

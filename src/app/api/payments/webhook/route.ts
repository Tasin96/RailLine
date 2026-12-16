import crypto from "node:crypto";
import { z } from "zod";
import { getAppDb } from "@/db";
import { jsonError, jsonOk } from "@/lib/http";

const WebhookSchema = z.object({
  eventId: z.string().min(4),
  paymentId: z.string().min(4),
  status: z.enum(["succeeded", "failed", "reversed"]),
  failureReason: z.string().optional(),
});

function verifyWebhookSignature(rawBody: string, headerSig: string | null): boolean {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET?.trim();
  if (!secret || !headerSig) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(headerSig.trim(), "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-railline-signature");
    if (!verifyWebhookSignature(rawBody, signature)) {
      return jsonError(401, "INVALID_SIGNATURE", "Webhook signature verification failed.");
    }

    const parsed = WebhookSchema.safeParse(JSON.parse(rawBody));
    if (!parsed.success) {
      return jsonError(400, "VALIDATION_ERROR", "Malformed webhook payload.");
    }

    const db = getAppDb();
    const duplicate = db
      .prepare("SELECT id FROM payments WHERE gateway_event_id = ?")
      .get(parsed.data.eventId) as { id: string } | undefined;

    if (duplicate) {
      return jsonOk({ ok: true, idempotent: true });
    }

    const payment = db
      .prepare("SELECT id, booking_id, status FROM payments WHERE id = ?")
      .get(parsed.data.paymentId) as
      | { id: string; booking_id: string; status: string }
      | undefined;

    if (!payment) {
      return jsonError(404, "PAYMENT_NOT_FOUND", "Payment record not found.");
    }

    const nowIso = new Date().toISOString();
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare(
        "UPDATE payments SET status = ?, gateway_event_id = ?, failure_reason = ?, updated_at = ? WHERE id = ?"
      ).run(
        parsed.data.status,
        parsed.data.eventId,
        parsed.data.failureReason ?? null,
        nowIso,
        payment.id
      );

      if (parsed.data.status === "succeeded") {
        db.prepare(
          "UPDATE bookings SET status = 'issued', issued_at = COALESCE(issued_at, ?), updated_at = ? WHERE id = ?"
        ).run(nowIso, nowIso, payment.booking_id);
      } else {
        db.prepare("DELETE FROM seat_segment_locks WHERE booking_id = ?").run(payment.booking_id);
        db.prepare("UPDATE bookings SET status = 'failed', updated_at = ? WHERE id = ?").run(
          nowIso,
          payment.booking_id
        );
      }
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }

    return jsonOk({ ok: true, idempotent: false });
  } catch (err) {
    console.error("POST /api/payments/webhook failed:", err);
    return jsonError(500, "INTERNAL_ERROR", "Webhook processing failed.");
  }
}

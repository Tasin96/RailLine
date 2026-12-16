import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { verifyBotToken } from "@/lib/captcha";
import { getClientIp, jsonError, jsonOk } from "@/lib/http";
import { checkRateLimit } from "@/lib/rateLimit";
import { verifyTicketRecord } from "@/repositories/bookingRepo";

const VerifySchema = z.object({
  ticketType: z.enum(["online", "counter"]),
  pnr: z.string().trim().min(4, "Enter a valid PNR or ticket number.").max(30),
  mobileNumber: z.string().trim().optional(),
  captchaToken: z.string().min(1, "Complete the human verification check."),
});

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return jsonError(401, "UNAUTHORIZED", "Sign in first to verify a ticket.");
    }

    const ip = getClientIp(req);
    const rate = checkRateLimit(`verify:${user.id}:${ip}`, 20, 60_000);
    if (!rate.allowed) {
      return jsonError(429, "RATE_LIMITED", `Too many verification requests. Retry in ${rate.retryAfterSec}s.`);
    }

    const body = await req.json();
    const parsed = VerifySchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid input.");
    }

    if (!verifyBotToken(parsed.data.captchaToken)) {
      return jsonError(400, "BOT_CHECK_FAILED", "Human verification failed.");
    }

    if (parsed.data.ticketType === "online" && !parsed.data.mobileNumber?.trim()) {
      return jsonError(400, "VALIDATION_ERROR", "Mobile number is required for online ticket verification.");
    }

    const ticket = verifyTicketRecord({
      ticketType: parsed.data.ticketType,
      pnr: parsed.data.pnr,
      mobileNumber: parsed.data.mobileNumber,
    });

    if (!ticket) {
      return jsonError(404, "TICKET_NOT_FOUND", "No matching issued ticket was found for these details.");
    }

    return jsonOk({ ticket });
  } catch (err) {
    console.error("POST /api/verify-ticket failed:", err);
    return jsonError(500, "INTERNAL_ERROR", "Unable to verify ticket.");
  }
}

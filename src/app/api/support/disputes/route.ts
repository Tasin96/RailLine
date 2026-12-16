import { z } from "zod";
import { createSupportDispute } from "@/repositories/authRepo";
import { getClientIp, jsonError, jsonOk } from "@/lib/http";
import { checkRateLimit } from "@/lib/rateLimit";

const DisputeSchema = z.object({
  category: z.enum(["identity_claim", "payment_reversal", "technical_support"]),
  mobileNumber: z.string().trim().min(6, "Mobile number is required.").max(20),
  idNumber: z.string().trim().max(40).optional(),
  email: z.string().trim().email("Enter a valid contact email."),
  details: z.string().trim().min(10, "Please describe the issue in at least 10 characters.").max(1000),
});

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit(`support:${ip}`, 10, 60_000);
    if (!rate.allowed) {
      return jsonError(429, "RATE_LIMITED", `Too many support submissions. Retry in ${rate.retryAfterSec}s.`);
    }

    const body = await req.json();
    const parsed = DisputeSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid input.");
    }

    const created = createSupportDispute(parsed.data);
    return jsonOk(created, 201);
  } catch (err) {
    console.error("POST /api/support/disputes failed:", err);
    return jsonError(500, "INTERNAL_ERROR", "Unable to submit support request.");
  }
}

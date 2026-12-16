import { z } from "zod";
import { assertRegistrationIdentifiersAvailable, AuthConflictError } from "@/repositories/authRepo";
import { verifyBotToken } from "@/lib/captcha";
import { getClientIp, jsonError, jsonOk } from "@/lib/http";
import { issueOtpChallenge } from "@/lib/otp";
import { checkRateLimit } from "@/lib/rateLimit";

const RegisterIdSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required.").max(120),
  mobile: z.string().trim().regex(/^\+?[0-9]{8,15}$/, "Enter a valid mobile number (8–15 digits)."),
  idNumber: z.string().trim().min(8, "National ID number must be at least 8 digits.").max(25),
  dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid date of birth."),
  captchaToken: z.string().min(1, "Complete the human check first."),
});

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit(`reg-id:${ip}`, 10, 60_000);
    if (!rate.allowed) {
      return jsonError(429, "RATE_LIMITED", `Too many registration requests. Retry in ${rate.retryAfterSec}s.`);
    }

    const body = await req.json();
    const parsed = RegisterIdSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid input.");
    }

    if (!verifyBotToken(parsed.data.captchaToken)) {
      return jsonError(400, "BOT_CHECK_FAILED", "Human verification failed.");
    }

    assertRegistrationIdentifiersAvailable({
      mobileNumber: parsed.data.mobile,
      idType: "nid",
      idNumber: parsed.data.idNumber,
    });

    const challenge = issueOtpChallenge({
      mobileNumber: parsed.data.mobile,
      purpose: "register",
      payload: {
        fullName: parsed.data.fullName,
        mobile: parsed.data.mobile,
        idNumber: parsed.data.idNumber,
        dob: parsed.data.dob,
      },
    });

    return jsonOk(challenge, 200);
  } catch (err) {
    if (err instanceof AuthConflictError) {
      return jsonError(409, "IDENTIFIER_CONFLICT", err.message);
    }
    console.error("POST /api/auth/register/id failed:", err);
    return jsonError(500, "INTERNAL_ERROR", "Unable to start ID verification.");
  }
}

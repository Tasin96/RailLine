import { z } from "zod";
import { findUserByMobile } from "@/repositories/authRepo";
import { verifyBotToken } from "@/lib/captcha";
import { getClientIp, jsonError, jsonOk } from "@/lib/http";
import { issueOtpChallenge } from "@/lib/otp";
import { checkRateLimit } from "@/lib/rateLimit";

const ForgotSchema = z.object({
  mobile: z.string().trim().min(6, "Phone number is required.").max(20),
  captchaToken: z.string().min(1, "Complete the human check first."),
});

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit(`forgot:${ip}`, 8, 60_000);
    if (!rate.allowed) {
      return jsonError(429, "RATE_LIMITED", `Too many reset requests. Retry in ${rate.retryAfterSec}s.`);
    }

    const body = await req.json();
    const parsed = ForgotSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid phone number.");
    }

    if (!verifyBotToken(parsed.data.captchaToken)) {
      return jsonError(400, "BOT_CHECK_FAILED", "Human verification failed.");
    }

    const user = findUserByMobile(parsed.data.mobile);
    if (!user) {
      return jsonError(404, "ACCOUNT_NOT_FOUND", "No registered account found for that mobile number.");
    }

    const challenge = issueOtpChallenge({
      userId: user.id,
      mobileNumber: user.mobile_number,
      purpose: "reset_password",
    });

    return jsonOk(challenge, 200);
  } catch (err) {
    console.error("POST /api/auth/forgot-password failed:", err);
    return jsonError(500, "INTERNAL_ERROR", "Unable to start password recovery.");
  }
}

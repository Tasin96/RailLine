import { z } from "zod";
import { NextResponse } from "next/server";
import { authenticateUser } from "@/repositories/authRepo";
import { attachSessionCookie } from "@/lib/auth";
import { verifyBotToken } from "@/lib/captcha";
import { getClientIp, jsonError } from "@/lib/http";
import { checkRateLimit } from "@/lib/rateLimit";

const LoginSchema = z.object({
  mobile: z.string().trim().min(6, "Enter a valid mobile number.").max(20),
  password: z.string().min(6, "Password is required.").max(128),
  captchaToken: z.string().min(1, "Please complete the human verification check."),
});

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit(`login:${ip}`, 15, 60_000);
    if (!rate.allowed) {
      return jsonError(429, "RATE_LIMITED", `Too many login attempts. Retry in ${rate.retryAfterSec}s.`);
    }

    const body = await req.json();
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid input.");
    }

    if (!verifyBotToken(parsed.data.captchaToken)) {
      return jsonError(400, "BOT_CHECK_FAILED", "Human verification check failed.");
    }

    const user = authenticateUser(parsed.data.mobile, parsed.data.password);
    if (!user) {
      return jsonError(401, "INVALID_CREDENTIALS", "Mobile number or password is incorrect.");
    }

    const res = NextResponse.json({ user }, { status: 200 });
    attachSessionCookie(res, req, user.id);
    return res;
  } catch (err) {
    console.error("POST /api/auth/login failed:", err);
    return jsonError(500, "INTERNAL_ERROR", "Unable to complete login.");
  }
}

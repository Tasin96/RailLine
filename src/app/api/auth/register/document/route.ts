import { z } from "zod";
import { NextResponse } from "next/server";
import {
  AuthConflictError,
  AuthValidationError,
  createDocumentUser,
} from "@/repositories/authRepo";
import { attachSessionCookie } from "@/lib/auth";
import { getClientIp, jsonError } from "@/lib/http";
import { checkRateLimit } from "@/lib/rateLimit";

const DocFieldsSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required.").max(120),
  email: z.string().trim().email("Enter a valid email address."),
  mobileNumber: z.string().trim().regex(/^\+?[0-9]{8,15}$/, "Enter a valid mobile number."),
  confirmMobile: z.string().trim(),
  idType: z.enum(["birth_cert", "foreign_passport"]),
  idNumber: z.string().trim().min(5, "Identification number is required.").max(40),
  postCode: z.string().trim().min(3, "Post code is required.").max(20),
  dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Valid date of birth is required."),
  address: z.string().trim().min(5, "Address is required.").max(300),
  password: z.string().min(8, "Password must be at least 8 characters.").max(128),
  confirmPassword: z.string(),
});

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit(`reg-doc:${ip}`, 8, 60_000);
    if (!rate.allowed) {
      return jsonError(429, "RATE_LIMITED", `Too many requests. Retry in ${rate.retryAfterSec}s.`);
    }

    const form = await req.formData();
    const file = form.get("document");
    if (!(file instanceof File) || file.size === 0) {
      return jsonError(400, "MISSING_FILE", "Please attach a JPG or PNG identification document.");
    }
    if (file.size > 2 * 1024 * 1024) {
      return jsonError(400, "FILE_TOO_LARGE", "Document image must not exceed 2 MB.");
    }

    const parsed = DocFieldsSchema.safeParse({
      fullName: form.get("fullName"),
      email: form.get("email"),
      mobileNumber: form.get("mobileNumber"),
      confirmMobile: form.get("confirmMobile"),
      idType: form.get("idType"),
      idNumber: form.get("idNumber"),
      postCode: form.get("postCode"),
      dob: form.get("dob"),
      address: form.get("address"),
      password: form.get("password"),
      confirmPassword: form.get("confirmPassword"),
    });

    if (!parsed.success) {
      return jsonError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid input.");
    }
    if (parsed.data.mobileNumber !== parsed.data.confirmMobile) {
      return jsonError(400, "MOBILE_MISMATCH", "Mobile numbers do not match.");
    }
    if (parsed.data.password !== parsed.data.confirmPassword) {
      return jsonError(400, "PASSWORD_MISMATCH", "Passwords do not match.");
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const user = createDocumentUser({
      fullName: parsed.data.fullName,
      email: parsed.data.email,
      mobileNumber: parsed.data.mobileNumber,
      idType: parsed.data.idType,
      idNumber: parsed.data.idNumber,
      postCode: parsed.data.postCode,
      dob: parsed.data.dob,
      address: parsed.data.address,
      password: parsed.data.password,
      docBytes: bytes,
    });

    const res = NextResponse.json({ user }, { status: 201 });
    attachSessionCookie(res, req, user.id);
    return res;
  } catch (err) {
    if (err instanceof AuthValidationError) {
      return jsonError(400, "VALIDATION_ERROR", err.message);
    }
    if (err instanceof AuthConflictError) {
      return jsonError(409, "IDENTIFIER_CONFLICT", err.message);
    }
    console.error("POST /api/auth/register/document failed:", err);
    return jsonError(500, "INTERNAL_ERROR", "Unable to register document account.");
  }
}

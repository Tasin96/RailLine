import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getAppDb } from "@/db";
import { hashPasswordSync, verifyPasswordSync } from "@/db/seed";
import type { AuthUser } from "@/lib/auth";
import type { IdType } from "@/domain/types";

export class AuthConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthConflictError";
  }
}

export class AuthValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthValidationError";
  }
}

export function findUserByMobile(mobileNumber: string) {
  const db = getAppDb();
  return db
    .prepare("SELECT * FROM users WHERE mobile_number = ? LIMIT 1")
    .get(mobileNumber.trim()) as
    | {
        id: string;
        full_name: string;
        mobile_number: string;
        email: string | null;
        dob: string;
        id_type: IdType;
        id_number: string;
        id_verified: number;
        password_hash: string;
        role: "passenger" | "admin";
      }
    | undefined;
}

export function authenticateUser(mobileNumber: string, password: string): AuthUser | null {
  const user = findUserByMobile(mobileNumber);
  if (!user) return null;
  if (!verifyPasswordSync(password, user.password_hash)) return null;

  return {
    id: user.id,
    fullName: user.full_name,
    mobileNumber: user.mobile_number,
    email: user.email,
    dob: user.dob,
    idType: user.id_type,
    idNumber: user.id_number,
    idVerified: Boolean(user.id_verified),
    role: user.role,
  };
}

export function assertRegistrationIdentifiersAvailable(params: {
  mobileNumber: string;
  idType: IdType;
  idNumber: string;
}): void {
  const db = getAppDb();
  const existingMobile = db
    .prepare("SELECT id FROM users WHERE mobile_number = ?")
    .get(params.mobileNumber.trim()) as { id: string } | undefined;
  if (existingMobile) {
    throw new AuthConflictError("This mobile number is already registered.");
  }

  const existingId = db
    .prepare("SELECT id FROM users WHERE id_type = ? AND id_number = ?")
    .get(params.idType, params.idNumber.trim()) as { id: string } | undefined;
  if (existingId) {
    throw new AuthConflictError(
      "This identification number is already linked to an account. If this is unauthorized, file an identity dispute via Contact Us."
    );
  }
}

export function createVerifiedIdUser(params: {
  fullName: string;
  mobileNumber: string;
  dob: string;
  idNumber: string;
  password: string;
  email?: string;
}): AuthUser {
  assertRegistrationIdentifiersAvailable({
    mobileNumber: params.mobileNumber,
    idType: "nid",
    idNumber: params.idNumber,
  });

  const db = getAppDb();
  const id = crypto.randomUUID();
  const nowIso = new Date().toISOString();
  const passHash = hashPasswordSync(params.password);

  db.prepare(
    `INSERT INTO users (id, full_name, mobile_number, email, dob, id_type, id_number, id_verified, password_hash, role, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'nid', ?, 1, ?, 'passenger', ?, ?)`
  ).run(
    id,
    params.fullName.trim(),
    params.mobileNumber.trim(),
    params.email?.trim() ?? null,
    params.dob,
    params.idNumber.trim(),
    passHash,
    nowIso,
    nowIso
  );

  return {
    id,
    fullName: params.fullName.trim(),
    mobileNumber: params.mobileNumber.trim(),
    email: params.email?.trim() ?? null,
    dob: params.dob,
    idType: "nid",
    idNumber: params.idNumber.trim(),
    idVerified: true,
    role: "passenger",
  };
}

export function validateImageMagicBytes(bytes: Uint8Array): "jpg" | "png" | null {
  if (bytes.length < 8) return null;
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "png";
  }
  return null;
}

export function createDocumentUser(params: {
  fullName: string;
  email: string;
  mobileNumber: string;
  idType: "birth_cert" | "foreign_passport";
  idNumber: string;
  postCode: string;
  dob: string;
  address: string;
  password: string;
  docBytes: Uint8Array;
}): AuthUser {
  if (params.docBytes.byteLength > 2 * 1024 * 1024) {
    throw new AuthValidationError("Document image must not exceed 2 MB.");
  }
  const ext = validateImageMagicBytes(params.docBytes);
  if (!ext) {
    throw new AuthValidationError("Uploaded file must be a valid JPG, JPEG, or PNG image.");
  }

  assertRegistrationIdentifiersAvailable({
    mobileNumber: params.mobileNumber,
    idType: params.idType,
    idNumber: params.idNumber,
  });

  const uploadDir = path.join(process.cwd(), "uploads");
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }
  const fileKey = `${crypto.randomUUID()}.${ext}`;
  fs.writeFileSync(path.join(uploadDir, fileKey), params.docBytes);

  const db = getAppDb();
  const id = crypto.randomUUID();
  const nowIso = new Date().toISOString();
  const passHash = hashPasswordSync(params.password);

  db.prepare(
    `INSERT INTO users (
      id, full_name, mobile_number, email, dob, id_type, id_number,
      id_verified, id_doc_url, address, post_code, password_hash, role, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, 'passenger', ?, ?)`
  ).run(
    id,
    params.fullName.trim(),
    params.mobileNumber.trim(),
    params.email.trim(),
    params.dob,
    params.idType,
    params.idNumber.trim(),
    `uploads/${fileKey}`,
    params.address.trim(),
    params.postCode.trim(),
    passHash,
    nowIso,
    nowIso
  );

  return {
    id,
    fullName: params.fullName.trim(),
    mobileNumber: params.mobileNumber.trim(),
    email: params.email.trim(),
    dob: params.dob,
    idType: params.idType,
    idNumber: params.idNumber.trim(),
    idVerified: false,
    role: "passenger",
  };
}

export function updateUserPasswordByMobile(mobileNumber: string, newPassword: string): void {
  const db = getAppDb();
  const passHash = hashPasswordSync(newPassword);
  const res = db
    .prepare("UPDATE users SET password_hash = ?, updated_at = ? WHERE mobile_number = ?")
    .run(passHash, new Date().toISOString(), mobileNumber.trim());
  if (res.changes === 0) {
    throw new AuthValidationError("Account not found for this mobile number.");
  }
}

export function createSupportDispute(params: {
  category: string;
  mobileNumber: string;
  idNumber?: string;
  email: string;
  details: string;
}) {
  const db = getAppDb();
  const id = crypto.randomUUID();
  const ticketRef = `SUP-${crypto.randomInt(100000, 999999)}`;
  const nowIso = new Date().toISOString();

  db.prepare(
    `INSERT INTO support_disputes (id, ticket_ref, category, mobile_number, id_number, email, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    ticketRef,
    params.category,
    params.mobileNumber.trim(),
    params.idNumber?.trim() ?? null,
    params.email.trim(),
    params.details.trim(),
    nowIso
  );

  return { ticketRef, createdAt: nowIso };
}

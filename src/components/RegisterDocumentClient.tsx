"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import { PortalShell } from "@/components/PortalShell";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { DatePicker } from "@/components/ui/DatePicker";
import { Input, Textarea } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";

export function RegisterDocumentClient() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [confirmMobile, setConfirmMobile] = useState("");
  const [idType, setIdType] = useState<"birth_cert" | "foreign_passport" | "">("");
  const [idNumber, setIdNumber] = useState("");
  const [postCode, setPostCode] = useState("");
  const [dob, setDob] = useState("");
  const [address, setAddress] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [docFile, setDocFile] = useState<File | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSubmit =
    Boolean(fullName) &&
    Boolean(email) &&
    Boolean(mobileNumber) &&
    mobileNumber === confirmMobile &&
    Boolean(idType) &&
    Boolean(idNumber) &&
    Boolean(postCode) &&
    Boolean(dob) &&
    Boolean(address) &&
    password.length >= 8 &&
    password === confirmPassword &&
    Boolean(docFile);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docFile || !idType) return;
    setError(null);
    setLoading(true);
    try {
      const form = new FormData();
      form.set("fullName", fullName);
      form.set("email", email);
      form.set("mobileNumber", mobileNumber);
      form.set("confirmMobile", confirmMobile);
      form.set("idType", idType);
      form.set("idNumber", idNumber);
      form.set("postCode", postCode);
      form.set("dob", dob);
      form.set("address", address);
      form.set("password", password);
      form.set("confirmPassword", confirmPassword);
      form.set("document", docFile);

      const res = await fetch("/api/auth/register/document", {
        method: "POST",
        body: form,
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Unable to submit registration.");
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("Network error uploading document.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <PortalShell user={null}>
      <div className="space-y-6">
        <div className="border-b border-border pb-3">
          <h1 className="text-2xl font-bold text-text">
            Registration (Birth Certificate / Foreign Passport)
          </h1>
        </div>

        <form
          onSubmit={handleSubmit}
          className="mx-auto max-w-3xl rounded-lg border border-border bg-bg p-6 shadow-card space-y-5"
        >
          <Banner variant="danger">
            Do NOT upload domestic National Passports here. Use the standard National ID flow for
            adult citizens.
          </Banner>

          {error && <Banner variant="danger">{error}</Banner>}

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Full Name"
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
            <Input
              label="E-mail"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <Input
              label="Mobile Number"
              type="tel"
              autoComplete="tel"
              value={mobileNumber}
              onChange={(e) => setMobileNumber(e.target.value)}
              required
            />
            <Input
              label="Confirm Mobile"
              type="tel"
              value={confirmMobile}
              onChange={(e) => setConfirmMobile(e.target.value)}
              error={
                confirmMobile && mobileNumber !== confirmMobile
                  ? "Mobile numbers do not match."
                  : undefined
              }
              required
            />
            <Select
              label="Identification Type"
              placeholder="Choose Identification Type"
              value={idType}
              onChange={(e) => setIdType(e.target.value as "birth_cert" | "foreign_passport")}
              options={[
                { value: "birth_cert", label: "Birth Certificate (Under 18)" },
                { value: "foreign_passport", label: "Foreign Passport" },
              ]}
            />
            <Input
              label="Identification Number"
              value={idNumber}
              onChange={(e) => setIdNumber(e.target.value)}
              required
            />
            <Input
              label="Post Code"
              value={postCode}
              onChange={(e) => setPostCode(e.target.value)}
              required
            />
            <DatePicker label="Date of Birth" value={dob} onChange={setDob} />
          </div>

          <Textarea
            label="Mailing Address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            required
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="New Password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <Input
              label="Confirm Password"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              error={
                confirmPassword && password !== confirmPassword
                  ? "Passwords do not match."
                  : undefined
              }
              required
            />
          </div>

          <div className="rounded-md border border-dashed border-border-input bg-surface p-5 text-center space-y-2">
            <p className="text-xs font-semibold text-text">
              Upload soft copy of your Birth Certificate or Foreign Passport front page (JPG/JPEG/PNG, max 2 MB)
            </p>
            <p className="text-xs font-bold text-danger">
              PLEASE DO NOT UPLOAD A SELFIE OR UNRELATED PHOTO.
            </p>
            <div className="pt-2 flex flex-col items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-accent px-4 py-2 text-xs font-bold text-on-accent hover:bg-accent-hover">
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>{docFile ? docFile.name : "CHOOSE A FILE"}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  className="sr-only"
                  onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
                />
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <Button type="submit" size="lg" loading={loading} disabled={!canSubmit}>
              SIGN UP
            </Button>
            <Link href="/login" className="text-sm font-bold text-accent hover:underline">
              Already Registered?
            </Link>
          </div>
        </form>
      </div>
    </PortalShell>
  );
}

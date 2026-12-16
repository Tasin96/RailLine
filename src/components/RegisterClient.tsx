"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Info } from "lucide-react";
import { PortalShell } from "@/components/PortalShell";
import { Banner } from "@/components/ui/Banner";
import { BotCheck } from "@/components/ui/BotCheck";
import { Button } from "@/components/ui/Button";
import { DatePicker } from "@/components/ui/DatePicker";
import { VerifyNidIllustration } from "@/components/ui/Illustrations";
import { Input } from "@/components/ui/Input";

export function RegisterClient() {
  const router = useRouter();
  const [step, setStep] = useState<"nid" | "otp">("nid");

  const [fullName, setFullName] = useState("");
  const [mobile, setMobile] = useState("");
  const [idNumber, setIdNumber] = useState("");
  const [dob, setDob] = useState("");
  const [botToken, setBotToken] = useState<string | null>(null);

  const [challengeId, setChallengeId] = useState("");
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleVerifyId = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register/id", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          mobile,
          idNumber,
          dob,
          captchaToken: botToken ?? "",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Unable to verify identity details.");
        return;
      }
      setChallengeId(json.challengeId);
      setDevOtpHint(json.devOtp ?? null);
      setStep("otp");
    } catch {
      setError("Network error during identity verification.");
    } finally {
      setLoading(false);
    }
  };

  const handleComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register/id/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challengeId,
          otp,
          password,
          email,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Unable to complete registration.");
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("Network error completing registration.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <PortalShell user={null}>
      <div className="space-y-8">
        <div className="border-b border-border pb-3">
          <h1 className="text-xl font-bold text-text">Registration</h1>
        </div>

        <div className="mx-auto max-w-sm space-y-5">
          <div className="text-center space-y-2">
            <VerifyNidIllustration />
            <h2 className="text-xl font-bold text-text">Please Verify Your NID</h2>
            <p className="text-xs leading-relaxed text-text-muted">
              Enter the information below to verify and register your NID with RailLine Ticketing
              Service
            </p>
            <p className="text-xs leading-relaxed text-text-muted">
              If your NID is verified through SMS, please use the details used during verification.
            </p>
          </div>

          <Banner variant="info">
            <span className="inline-flex items-center gap-1.5 text-xs">
              <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Please enter your full name exactly as it appears on your NID card.
            </span>
          </Banner>

          {error && <Banner variant="danger">{error}</Banner>}

          {step === "nid" ? (
            <form onSubmit={handleVerifyId} className="space-y-4">
              <Input
                label="Full Name"
                autoComplete="name"
                placeholder="Enter Full Name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
              <Input
                label="Mobile Number"
                type="tel"
                autoComplete="tel"
                placeholder="Enter Mobile Number"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                required
              />
              <Input
                label="NID Number"
                placeholder="Enter NID Number"
                value={idNumber}
                onChange={(e) => setIdNumber(e.target.value)}
                required
              />
              <DatePicker
                label="Select Date of Birth"
                value={dob}
                onChange={setDob}
                max="2020-01-01"
              />
              <BotCheck verified={Boolean(botToken)} onChange={setBotToken} />

              <Button
                type="submit"
                fullWidth
                size="lg"
                loading={loading}
                disabled={!fullName || !mobile || !idNumber || !dob || !botToken}
              >
                Verify
              </Button>
            </form>
          ) : (
            <form onSubmit={handleComplete} className="space-y-4">
              {devOtpHint && (
                <Banner variant="info" title="Test Mode SMS OTP">
                  Use verification code <strong className="font-mono">{devOtpHint}</strong>
                </Banner>
              )}
              <Input
                label="6-Digit SMS Verification Code"
                autoComplete="one-time-code"
                placeholder="123456"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                required
              />
              <Input
                label="Email Address (optional)"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <Input
                label="Create Password"
                type="password"
                autoComplete="new-password"
                placeholder="At least 8 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <Button
                type="submit"
                fullWidth
                size="lg"
                loading={loading}
                disabled={otp.length !== 6 || password.length < 8}
              >
                Complete Registration
              </Button>
            </form>
          )}

          <div className="pt-2 text-center space-y-3">
            <p className="text-xs text-text-muted leading-relaxed">
              If you are under 18 years old or a foreign passport holder, you can register with your
              birth certificate or passport by clicking the submit data button.
            </p>
            <Link
              href="/register/user-info/bc"
              className="inline-flex h-11 w-full items-center justify-center rounded-sm border border-accent text-xs font-bold text-text hover:bg-accent-soft"
            >
              SUBMIT DATA
            </Link>
            <div>
              <Link href="/login" className="text-xs font-bold text-accent hover:underline">
                Already Registered?
              </Link>
            </div>
          </div>
        </div>
      </div>
    </PortalShell>
  );
}

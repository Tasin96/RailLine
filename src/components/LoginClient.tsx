"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Mail } from "lucide-react";
import { Banner } from "./ui/Banner";
import { BotCheck } from "./ui/BotCheck";
import { BrandLogo } from "./ui/BrandLogo";
import { Button } from "./ui/Button";
import { LoginLocomotiveBackdrop } from "./ui/Illustrations";
import { Input } from "./ui/Input";
import { Modal } from "./ui/Modal";

export interface LoginClientProps {
  reason?: string;
  nextPath?: string;
  initialForgotOpen?: boolean;
}

export function LoginClient({
  reason,
  nextPath = "/",
  initialForgotOpen = false,
}: LoginClientProps) {
  const router = useRouter();

  const [mobile, setMobile] = useState("");
  const [password, setPassword] = useState("");
  const [botToken, setBotToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    reason === "login_required" ? "Please login first." : null
  );

  // S05a Forgot Password Modal
  const [forgotOpen, setForgotOpen] = useState(initialForgotOpen);
  const [forgotStep, setForgotStep] = useState<"phone" | "otp" | "done">("phone");
  const [forgotMobile, setForgotMobile] = useState("");
  const [forgotBotToken, setForgotBotToken] = useState<string | null>(null);
  const [challengeId, setChallengeId] = useState("");
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [forgotError, setForgotError] = useState<string | null>(null);
  const [forgotLoading, setForgotLoading] = useState(false);

  // S05b Need Help Modal
  const [helpOpen, setHelpOpen] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mobile,
          password,
          captchaToken: botToken ?? "",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Unable to sign in.");
        return;
      }
      const safeTarget = nextPath.startsWith("/") ? nextPath : "/";
      router.push(safeTarget);
      router.refresh();
    } catch {
      setError("Network error while signing in.");
    } finally {
      setLoading(false);
    }
  };

  const handleRequestResetOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError(null);
    setForgotLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mobile: forgotMobile,
          captchaToken: forgotBotToken ?? "",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setForgotError(json?.error?.message ?? "Unable to start password recovery.");
        return;
      }
      setChallengeId(json.challengeId);
      setDevOtpHint(json.devOtp ?? null);
      setForgotStep("otp");
    } catch {
      setForgotError("Network error requesting OTP.");
    } finally {
      setForgotLoading(false);
    }
  };

  const handleCompleteReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError(null);
    setForgotLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challengeId,
          otp: otpInput,
          newPassword,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setForgotError(json?.error?.message ?? "Unable to reset password.");
        return;
      }
      setForgotStep("done");
    } catch {
      setForgotError("Network error updating password.");
    } finally {
      setForgotLoading(false);
    }
  };

  return (
    <main className="relative min-h-screen bg-bg flex flex-col items-center justify-center overflow-hidden px-4 py-10">
      {/* Split two-tone backdrop matching s05-login */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[62vh] bg-surface-alt"
      >
        <div className="mx-auto flex h-full max-w-6xl items-end justify-end pr-4 pb-2">
          <LoginLocomotiveBackdrop />
        </div>
      </div>

      <div className="relative z-10 w-full max-w-sm space-y-5">
        <div className="flex flex-col items-center text-center">
          <Link
            href="/"
            className="rounded-md p-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <BrandLogo showTagline />
          </Link>
        </div>

        <h1 className="sr-only">Passenger Sign In</h1>

        <div className="rounded-lg border border-border bg-bg p-6 shadow-pop space-y-5">
          <div className="flex items-center justify-between border-b border-border pb-3 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setForgotStep("phone");
                setForgotError(null);
                setForgotOpen(true);
              }}
              className="text-warning hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
            >
              Forgot Password?
            </button>
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              className="text-text-muted hover:text-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
            >
              Need Help?
            </button>
          </div>

          <div className="rounded-md border border-accent/20 bg-accent-soft p-2.5 text-xs text-accent flex items-center justify-between gap-2">
            <span>Demo: 01700000001 / DemoPass#2026</span>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                setMobile("01700000001");
                setPassword("DemoPass#2026");
              }}
            >
              Quick Fill
            </Button>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <Input
              label="Mobile Number"
              type="tel"
              autoComplete="tel"
              placeholder="Enter your mobile number"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              required
            />
            <Input
              label="Password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <BotCheck verified={Boolean(botToken)} onChange={setBotToken} />

            <Button
              type="submit"
              fullWidth
              size="lg"
              loading={loading}
              disabled={!mobile || !password || !botToken}
            >
              LOGIN
            </Button>
          </form>

          <div className="relative py-1 text-center">
            <span className="bg-bg px-3 text-xs font-semibold text-text-muted relative z-10">
              OR
            </span>
            <div className="absolute inset-x-0 top-1/2 h-px bg-border" />
          </div>

          <div className="text-center">
            <Link href="/register" className="text-sm font-bold text-accent underline">
              REGISTER
            </Link>
          </div>
        </div>

        {error && <Banner variant="danger">{error}</Banner>}
      </div>

      {/* S05a Forgot Password Modal */}
      <Modal
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title="Welcome to RailLine"
      >
        <div className="space-y-4">
          {forgotStep === "phone" && (
            <form onSubmit={handleRequestResetOtp} className="space-y-4">
              <p className="text-sm text-text-muted">
                Enter your phone number to continue
              </p>
              {forgotError && <Banner variant="danger">{forgotError}</Banner>}
              <Input
                label="Phone Number"
                type="tel"
                autoComplete="tel"
                placeholder="01700000001"
                value={forgotMobile}
                onChange={(e) => setForgotMobile(e.target.value)}
                required
              />
              <BotCheck verified={Boolean(forgotBotToken)} onChange={setForgotBotToken} />
              <Button
                type="submit"
                fullWidth
                loading={forgotLoading}
                disabled={!forgotMobile || !forgotBotToken}
              >
                NEXT
              </Button>
            </form>
          )}

          {forgotStep === "otp" && (
            <form onSubmit={handleCompleteReset} className="space-y-4">
              <button
                type="button"
                onClick={() => setForgotStep("phone")}
                className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Change mobile number
              </button>
              {forgotError && <Banner variant="danger">{forgotError}</Banner>}
              {devOtpHint && (
                <Banner variant="info" title="Test Mode SMS OTP">
                  Your 6-digit recovery code is <strong className="font-mono">{devOtpHint}</strong>
                </Banner>
              )}
              <Input
                label="6-Digit SMS Code"
                autoComplete="one-time-code"
                placeholder="123456"
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value)}
                required
              />
              <Input
                label="New Password"
                type="password"
                autoComplete="new-password"
                placeholder="At least 8 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
              <Button
                type="submit"
                fullWidth
                loading={forgotLoading}
                disabled={otpInput.length !== 6 || newPassword.length < 8}
              >
                Update Password
              </Button>
            </form>
          )}

          {forgotStep === "done" && (
            <div className="space-y-4">
              <Banner variant="success" title="Password Updated">
                Your password has been updated. You can now sign in with your new password.
              </Banner>
              <Button fullWidth onClick={() => setForgotOpen(false)}>
                Return to Login
              </Button>
            </div>
          )}
        </div>
      </Modal>

      {/* S05b Need Help Modal */}
      <Modal open={helpOpen} onClose={() => setHelpOpen(false)} title="Need Help?">
        <div className="space-y-3 text-sm text-text">
          <div className="flex items-center gap-2 font-semibold">
            <Mail className="h-4 w-4 text-accent" aria-hidden="true" />
            <span>Tech Support Team</span>
          </div>
          <p className="text-text-muted">
            Contact{" "}
            <a href="mailto:support@railline.example" className="font-semibold text-accent underline">
              support@railline.example
            </a>{" "}
            for login or account recovery assistance.
          </p>
        </div>
      </Modal>
    </main>
  );
}

"use client";

import React, { useState } from "react";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import type { AuthUser } from "@/lib/auth";
import { PortalShell } from "./PortalShell";
import { Banner } from "./ui/Banner";
import { BotCheck } from "./ui/BotCheck";
import { Button } from "./ui/Button";
import { Input } from "./ui/Input";

interface VerifiedTicket {
  valid: boolean;
  ticketType: "online" | "counter";
  pnr: string;
  trainName: string;
  trainNumber: string;
  route: string;
  journeyDate: string;
  seatClassCode: string;
  seats: string;
  status: string;
}

export function VerifyTicketClient({ user }: { user: AuthUser }) {
  const [ticketType, setTicketType] = useState<"online" | "counter">("online");
  const [pnr, setPnr] = useState("");
  const [mobileNumber, setMobileNumber] = useState(user.mobileNumber);
  const [botToken, setBotToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<VerifiedTicket | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);
    setLoading(true);
    try {
      const res = await fetch("/api/verify-ticket", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticketType,
          pnr,
          mobileNumber: ticketType === "online" ? mobileNumber : undefined,
          captchaToken: botToken ?? "",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Ticket verification failed.");
        return;
      }
      setResult(json.ticket);
    } catch {
      setError("Network error verifying ticket.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <PortalShell user={user}>
      <div className="mx-auto max-w-2xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-text">Verify Ticket</h1>
          <p className="mt-1 text-sm text-text-muted">
            Check the authenticity and live status of an online e-ticket (e.g.{" "}
            <span className="font-mono font-semibold">RL900101</span>) or station counter ticket
            (e.g. <span className="font-mono font-semibold">CT800501</span>).
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-lg border border-border bg-bg p-6 shadow-card space-y-5"
        >
          <div className="flex gap-2 rounded-md bg-surface p-1 border border-border" role="tablist">
            {(["online", "counter"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={ticketType === tab}
                onClick={() => {
                  setTicketType(tab);
                  setResult(null);
                  setError(null);
                }}
                className={[
                  "flex-1 rounded-sm py-2 text-sm font-semibold transition-colors",
                  ticketType === tab
                    ? "bg-accent text-on-accent shadow-card"
                    : "text-text-muted hover:text-text",
                ].join(" ")}
              >
                {tab === "online" ? "Online Ticket" : "Counter Ticket"}
              </button>
            ))}
          </div>

          <Input
            label={ticketType === "online" ? "PNR / Ticket Number" : "Counter Ticket Number / PNR"}
            placeholder={ticketType === "online" ? "RL900101" : "CT800501"}
            value={pnr}
            onChange={(e) => setPnr(e.target.value)}
            required
          />

          {ticketType === "online" && (
            <Input
              label="Registered Mobile Number"
              type="tel"
              placeholder="01700000001"
              value={mobileNumber}
              onChange={(e) => setMobileNumber(e.target.value)}
              required
            />
          )}

          <BotCheck verified={Boolean(botToken)} onChange={setBotToken} />

          <Button
            type="submit"
            fullWidth
            size="lg"
            loading={loading}
            disabled={!pnr.trim() || !botToken || (ticketType === "online" && !mobileNumber.trim())}
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Verify Ticket
          </Button>
        </form>

        {error && <Banner variant="danger">{error}</Banner>}

        {result && (
          <div className="rounded-lg border border-success/40 bg-bg p-6 shadow-card space-y-3">
            <div className="flex items-center gap-2 text-success font-bold text-lg">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              <span>
                {result.valid ? "Authentic Issued Ticket" : `Ticket Status: ${result.status.toUpperCase()}`}
              </span>
            </div>
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-text-muted">PNR</dt>
                <dd className="font-mono font-bold text-text">{result.pnr}</dd>
              </div>
              <div>
                <dt className="text-text-muted">Train</dt>
                <dd className="font-semibold text-text">
                  {result.trainName} ({result.trainNumber})
                </dd>
              </div>
              <div>
                <dt className="text-text-muted">Route</dt>
                <dd className="font-medium text-text">{result.route}</dd>
              </div>
              <div>
                <dt className="text-text-muted">Journey Date</dt>
                <dd className="font-medium text-text">{result.journeyDate}</dd>
              </div>
              <div>
                <dt className="text-text-muted">Class</dt>
                <dd className="font-medium text-text">{result.seatClassCode}</dd>
              </div>
              <div>
                <dt className="text-text-muted">Seats</dt>
                <dd className="font-medium text-text">{result.seats}</dd>
              </div>
            </dl>
          </div>
        )}
      </div>
    </PortalShell>
  );
}

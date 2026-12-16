"use client";

import React, { useState } from "react";
import { Download, RotateCcw, Ticket } from "lucide-react";
import type { AuthUser } from "@/lib/auth";
import { formatMoney } from "@/domain/pricing";
import type { RefundQuote } from "@/domain/types";
import { PortalShell } from "./PortalShell";
import { Banner } from "./ui/Banner";
import { Button } from "./ui/Button";
import { Input } from "./ui/Input";
import { Modal } from "./ui/Modal";

export interface HistoryBookingItem {
  id: string;
  pnr: string;
  status: string;
  trainName: string;
  trainNumber: string;
  journeyDate: string;
  departureAt: string;
  departureClock: string;
  fromStationName: string;
  toStationName: string;
  boardingStationName: string;
  seatClassCode: string;
  totalMinor: number;
  currency: string;
  isCounterPrinted: boolean;
  isRefundable: boolean;
  passengers: Array<{
    fullName: string;
    passengerType: string;
    coachCode: string;
    seatLabel: string;
  }>;
  refundQuote: RefundQuote | null;
  payment: {
    provider: string;
    receiverNumber: string | null;
    senderNumber: string | null;
    trxId: string | null;
    status: string;
  } | null;
  refundRecord: {
    deductionMinor: number;
    refundMinor: number;
    processedAt: string;
    status: string;
  } | null;
}

export function PurchaseHistoryClient({
  user,
  initialBookings,
}: {
  user: AuthUser;
  initialBookings: HistoryBookingItem[];
}) {
  const [bookings, setBookings] = useState<HistoryBookingItem[]>(initialBookings);
  const [tab, setTab] = useState<"upcoming" | "past">("upcoming");

  // Refund OTP modal state
  const [refundPnr, setRefundPnr] = useState<string | null>(null);
  const [refundQuote, setRefundQuote] = useState<RefundQuote | null>(null);
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState("");
  const [refundLoading, setRefundLoading] = useState(false);
  const [refundError, setRefundError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const nowMs = Date.now();
  const filtered = bookings.filter((b) => {
    const isUpcoming = Date.parse(b.departureAt) >= nowMs && b.status === "issued";
    return tab === "upcoming" ? isUpcoming : !isUpcoming;
  });

  const startRefundFlow = async (pnr: string) => {
    setRefundError(null);
    setSuccessMsg(null);
    setRefundPnr(pnr);
    setOtpInput("");
    setRefundLoading(true);
    try {
      const res = await fetch(`/api/bookings/${pnr}/refund/otp`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        setRefundError(json?.error?.message ?? "Ticket cannot be refunded online.");
        setChallengeId(null);
        return;
      }
      setRefundQuote(json.quote);
      setChallengeId(json.challengeId);
      setDevOtpHint(json.devOtp ?? null);
    } catch {
      setRefundError("Network error initiating refund.");
    } finally {
      setRefundLoading(false);
    }
  };

  const confirmRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundPnr || !challengeId) return;
    setRefundError(null);
    setRefundLoading(true);
    try {
      const res = await fetch(`/api/bookings/${refundPnr}/refund/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeId, otp: otpInput }),
      });
      const json = await res.json();
      if (!res.ok) {
        setRefundError(json?.error?.message ?? "Unable to confirm refund.");
        return;
      }

      // Refresh booking list from server
      const refreshRes = await fetch("/api/bookings");
      if (refreshRes.ok) {
        const refreshed = await refreshRes.json();
        setBookings(refreshed.bookings ?? []);
      }

      setSuccessMsg(
        `Ticket ${refundPnr} refunded successfully. ${formatMoney(
          json.refund.refundMinor,
          json.refund.currency
        )} will be credited back to your original payment method within 8 business days.`
      );
      setRefundPnr(null);
    } catch {
      setRefundError("Network error confirming refund.");
    } finally {
      setRefundLoading(false);
    }
  };

  return (
    <PortalShell user={user} showSecurityBanner={false}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-text">Purchase History</h1>
            <p className="text-sm text-text-muted">
              Download PDF e-tickets or cancel eligible upcoming reservations online via SMS OTP.
            </p>
          </div>

          <div className="inline-flex rounded-md border border-border bg-bg p-1" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "upcoming"}
              onClick={() => setTab("upcoming")}
              className={[
                "rounded-sm px-4 py-1.5 text-sm font-semibold transition-colors",
                tab === "upcoming"
                  ? "bg-accent text-on-accent"
                  : "text-text-muted hover:text-text",
              ].join(" ")}
            >
              Upcoming Journeys
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "past"}
              onClick={() => setTab("past")}
              className={[
                "rounded-sm px-4 py-1.5 text-sm font-semibold transition-colors",
                tab === "past"
                  ? "bg-accent text-on-accent"
                  : "text-text-muted hover:text-text",
              ].join(" ")}
            >
              Past & Refunded
            </button>
          </div>
        </div>

        {successMsg && <Banner variant="success">{successMsg}</Banner>}

        {filtered.length === 0 ? (
          <div className="rounded-lg border border-border bg-bg p-10 text-center shadow-card space-y-2">
            <Ticket className="mx-auto h-10 w-10 text-text-muted" aria-hidden="true" />
            <h2 className="text-lg font-bold text-text">No tickets in this view</h2>
            <p className="text-sm text-text-muted">
              {tab === "upcoming"
                ? "You have no active upcoming reservations."
                : "No completed or refunded journeys recorded yet."}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filtered.map((b) => (
              <article
                key={b.pnr}
                className="rounded-lg border border-border bg-bg p-5 shadow-card space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-accent">{b.pnr}</span>
                      <span
                        className={[
                          "rounded-pill px-2.5 py-0.5 text-xs font-bold uppercase",
                          b.status === "issued"
                            ? "bg-success-soft text-success"
                            : b.status === "refunded"
                            ? "bg-warning-soft text-warning"
                            : "bg-danger-soft text-danger",
                        ].join(" ")}
                      >
                        {b.status}
                      </span>
                      {b.isCounterPrinted && (
                        <span className="rounded-pill bg-surface-alt px-2.5 py-0.5 text-xs font-semibold text-text-muted">
                          Counter Printed
                        </span>
                      )}
                    </div>
                    <h2 className="mt-1 text-lg font-bold text-text">
                      {b.trainName} ({b.trainNumber}) — {b.fromStationName} → {b.toStationName}
                    </h2>
                    <p className="text-xs text-text-muted">
                      {b.journeyDate} • Departs {b.departureClock} • Class {b.seatClassCode} •
                      Boarding: {b.boardingStationName}
                    </p>
                    {b.payment && (
                      <p className="mt-1 text-xs text-text-muted">
                        Payment: <span className="font-semibold uppercase">{b.payment.provider}</span>
                        {b.payment.receiverNumber && (
                          <span> • Receiver: <span className="font-mono">{b.payment.receiverNumber}</span></span>
                        )}
                        {b.payment.trxId && (
                          <span> • TrxID: <span className="font-mono">{b.payment.trxId}</span></span>
                        )}
                      </p>
                    )}
                  </div>

                  <div className="text-right">
                    <p className="text-base font-bold text-text">
                      {formatMoney(b.totalMinor, b.currency)}
                    </p>
                    <p className="text-xs text-text-muted">
                      {b.passengers.map((p) => `${p.coachCode} ${p.seatLabel}`).join(", ")}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-text-muted">
                    Passengers:{" "}
                    <span className="font-medium text-text">
                      {b.passengers.map((p) => p.fullName).join(", ")}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {b.status === "issued" && (
                      <a
                        href={`/api/bookings/${b.pnr}/ticket`}
                        download={`railline-ticket-${b.pnr}.pdf`}
                        className="inline-flex h-9 items-center gap-1.5 rounded-md border border-accent bg-bg px-3 text-xs font-semibold text-accent hover:bg-accent-soft"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        Download PDF
                      </a>
                    )}

                    {b.status === "issued" && Date.parse(b.departureAt) >= nowMs && (
                      <Button
                        variant={b.refundQuote?.eligible ? "danger" : "secondary"}
                        size="sm"
                        disabled={!b.refundQuote?.eligible}
                        onClick={() => void startRefundFlow(b.pnr)}
                        title={b.refundQuote?.reason}
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        {b.refundQuote?.eligible ? "Cancel & Refund" : "Counter Refund Only"}
                      </Button>
                    )}
                  </div>
                </div>

                {b.status === "issued" && b.refundQuote && !b.refundQuote.eligible && (
                  <p className="text-xs font-medium text-warning">{b.refundQuote.reason}</p>
                )}
                {b.refundRecord && (
                  <p className="text-xs font-medium text-success">
                    Refunded {formatMoney(b.refundRecord.refundMinor, b.currency)} (deduction{" "}
                    {formatMoney(b.refundRecord.deductionMinor, b.currency)})
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Refund OTP Confirmation Modal */}
      <Modal
        open={Boolean(refundPnr)}
        onClose={() => setRefundPnr(null)}
        title={`Confirm Online Refund (${refundPnr ?? ""})`}
      >
        <form onSubmit={confirmRefund} className="space-y-4">
          {refundError && <Banner variant="danger">{refundError}</Banner>}

          {refundQuote && (
            <div className="rounded-md border border-border bg-surface p-4 text-sm space-y-1.5">
              <div className="flex justify-between">
                <span className="text-text-muted">Deduction slab</span>
                <span className="font-semibold text-danger">
                  {formatMoney(refundQuote.deductionMinor, refundQuote.currency)} (
                  {refundQuote.deductionPct}%)
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-muted">Service charge (non-refundable)</span>
                <span>
                  {formatMoney(refundQuote.serviceChargeWithheldMinor, refundQuote.currency)}
                </span>
              </div>
              <div className="flex justify-between border-t border-border pt-2 font-bold text-text">
                <span>Net Refund Amount</span>
                <span className="text-success">
                  {formatMoney(refundQuote.refundMinor, refundQuote.currency)}
                </span>
              </div>
            </div>
          )}

          {devOtpHint && (
            <Banner variant="info" title="Test Mode Refund OTP">
              Enter <strong className="font-mono">{devOtpHint}</strong> to release seats and
              process refund.
            </Banner>
          )}

          {challengeId && (
            <>
              <Input
                label="6-Digit SMS Verification Code"
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value)}
                placeholder="123456"
                required
              />
              <Button
                type="submit"
                variant="danger"
                fullWidth
                loading={refundLoading}
                disabled={otpInput.length !== 6}
              >
                Confirm Cancellation & Release Seats
              </Button>
            </>
          )}
        </form>
      </Modal>
    </PortalShell>
  );
}

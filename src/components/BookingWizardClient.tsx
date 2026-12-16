"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, CheckCircle2, Copy, CreditCard, Download, RefreshCw, ShieldCheck, Users } from "lucide-react";
import type { AuthUser } from "@/lib/auth";
import { calculateFareQuote, formatMoney } from "@/domain/pricing";
import type { FareQuote, PassengerType, PaymentProvider, SeatClassCode } from "@/domain/types";
import { PortalShell } from "./PortalShell";
import { Banner } from "./ui/Banner";
import { Button } from "./ui/Button";
import { CoachSeatMap, type CoachSeatItem, type CoachSummary } from "./ui/CoachSeatMap";
import { Input } from "./ui/Input";
import { Select } from "./ui/Select";

interface TripMeta {
  tripId: string;
  trainId: string;
  trainNumber: string;
  trainName: string;
  journeyDate: string;
  departureClock: string;
  arrivalClock: string;
  fromStationId: string;
  fromStationName: string;
  toStationId: string;
  toStationName: string;
  distanceKm: number;
  baseRatePerKmMinor: number;
  isPeakWindow: boolean;
}

export interface BookingWizardClientProps {
  user: AuthUser;
  initialTrip: TripMeta;
  initialSeatClass: SeatClassCode;
  availableClasses: Array<{ code: SeatClassCode; displayName: string }>;
  boardingStations: Array<{ id: string; name: string; code: string }>;
  initialCoaches: CoachSummary[];
  bkashReceiverNumber: string;
}

const PROVIDERS: Array<{ id: PaymentProvider; label: string; group: string }> = [
  { id: "bkash", label: "bKash Wallet", group: "MFS" },
  { id: "nagad", label: "Nagad", group: "MFS" },
  { id: "rocket", label: "Rocket", group: "MFS" },
  { id: "upay", label: "Upay", group: "MFS" },
  { id: "tap", label: "Tap", group: "MFS" },
  { id: "visa", label: "VISA Card", group: "Card" },
  { id: "mastercard", label: "Mastercard", group: "Card" },
  { id: "amex", label: "American Express", group: "Card" },
  { id: "nexus", label: "DBBL Nexus", group: "Card" },
];

export function BookingWizardClient({
  user,
  initialTrip,
  initialSeatClass,
  availableClasses,
  boardingStations,
  initialCoaches,
  bkashReceiverNumber,
}: BookingWizardClientProps) {
  const [step, setStep] = useState<"seats" | "passengers" | "payment" | "confirmed">("seats");
  const [seatClass, setSeatClass] = useState<SeatClassCode>(initialSeatClass);
  const [coaches, setCoaches] = useState<CoachSummary[]>(initialCoaches);
  const [activeCoachId, setActiveCoachId] = useState<string>(initialCoaches[0]?.coachId ?? "");
  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);
  const [loadingClass, setLoadingClass] = useState(false);

  // Hold state
  const [holdId, setHoldId] = useState<string | null>(null);
  const [holdExpiresAt, setHoldExpiresAt] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [holdQuote, setHoldQuote] = useState<FareQuote | null>(null);
  const [heldSeatsMeta, setHeldSeatsMeta] = useState<
    Array<{ seatId: string; seatNumber: string; coachCode: string }>
  >([]);

  // Passenger + OTP state (Step 2)
  const [boardingStationId, setBoardingStationId] = useState<string>(
    boardingStations[0]?.id ?? initialTrip.fromStationId
  );
  const [passengers, setPassengers] = useState<
    Array<{ fullName: string; passengerType: PassengerType }>
  >([{ fullName: user.fullName, passengerType: "adult" }]);
  const [otpChallengeId, setOtpChallengeId] = useState<string | null>(null);
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState("");

  // Payment state (Step 3)
  const [pnr, setPnr] = useState<string | null>(null);
  const [provider, setProvider] = useState<PaymentProvider>("bkash");
  const [senderNumber, setSenderNumber] = useState(user.mobileNumber);
  const [trxId, setTrxId] = useState("");
  const [copiedReceiver, setCopiedReceiver] = useState(false);
  const [paymentReceipt, setPaymentReceipt] = useState<{
    provider: string;
    receiverNumber: string | null;
    senderNumber: string | null;
    trxId: string | null;
  } | null>(null);
  const [simulateOutcome, setSimulateOutcome] = useState<
    "success" | "failed" | "timeout_reversal"
  >("success");
  const [idempotencyKey, setIdempotencyKey] = useState<string>("");
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [paymentMessage, setPaymentMessage] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Live hold timer
  useEffect(() => {
    if (!holdExpiresAt || step === "payment" || step === "confirmed") return;
    const update = () => {
      const remaining = Math.floor((Date.parse(holdExpiresAt) - Date.now()) / 1000);
      if (remaining <= 0) {
        setSecondsLeft(0);
        setHoldId(null);
        setError("Your 5-minute seat hold expired. Please re-select available seats.");
        setStep("seats");
      } else {
        setSecondsLeft(remaining);
      }
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [holdExpiresAt, step]);

  const selectedSeatsPreview = useMemo(() => {
    const items: Array<{ seatId: string; seatNumber: string; coachCode: string; isExtraCoach: boolean }> = [];
    for (const c of coaches) {
      for (const s of c.seats) {
        if (selectedSeatIds.includes(s.seatId)) {
          items.push({
            seatId: s.seatId,
            seatNumber: s.seatNumber,
            coachCode: c.coachCode,
            isExtraCoach: c.isExtraCoach,
          });
        }
      }
    }
    return items;
  }, [coaches, selectedSeatIds]);

  const liveQuote = useMemo(() => {
    if (holdQuote && step !== "seats") return holdQuote;
    if (selectedSeatsPreview.length === 0) return null;
    const hasExtra = selectedSeatsPreview.some((s) => s.isExtraCoach);
    return calculateFareQuote({
      distanceKm: initialTrip.distanceKm,
      baseRatePerKmMinor: initialTrip.baseRatePerKmMinor,
      seatClassCode: seatClass,
      seatCount: selectedSeatsPreview.length,
      isExtraCoach: hasExtra,
    });
  }, [holdQuote, step, selectedSeatsPreview, initialTrip, seatClass]);

  const refreshCoaches = async (targetClass: SeatClassCode) => {
    setLoadingClass(true);
    try {
      const qs = new URLSearchParams({
        from: initialTrip.fromStationId,
        to: initialTrip.toStationId,
        seatClass: targetClass,
      });
      const res = await fetch(`/api/trips/${initialTrip.tripId}/seats?${qs.toString()}`);
      const json = await res.json();
      if (res.ok) {
        setCoaches(json.coaches ?? []);
        setActiveCoachId(json.coaches?.[0]?.coachId ?? "");
      }
    } finally {
      setLoadingClass(false);
    }
  };

  const handleClassChange = async (newClass: SeatClassCode) => {
    setError(null);
    setSeatClass(newClass);
    setSelectedSeatIds([]);
    await refreshCoaches(newClass);
  };

  const releaseHoldAndResetSeats = async () => {
    setError(null);
    if (holdId) {
      try {
        await fetch(`/api/holds/${holdId}`, { method: "DELETE" });
      } catch {
        // Ignore network errors while releasing hold
      }
    }
    setHoldId(null);
    setHoldExpiresAt(null);
    setSecondsLeft(null);
    setHoldQuote(null);
    setHeldSeatsMeta([]);
    setPnr(null);
    setSelectedSeatIds([]);
    setStep("seats");
    await refreshCoaches(seatClass);
  };

  const handleToggleSeat = (seat: CoachSeatItem) => {
    setError(null);
    setSelectedSeatIds((prev) => {
      if (prev.includes(seat.seatId)) {
        return prev.filter((id) => id !== seat.seatId);
      }
      if (prev.length >= 4) return prev;
      return [...prev, seat.seatId];
    });
  };

  const handleLockSeats = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/holds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tripId: initialTrip.tripId,
          fromStationId: initialTrip.fromStationId,
          toStationId: initialTrip.toStationId,
          seatIds: selectedSeatIds,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Unable to lock selected seats.");
        return;
      }

      setHoldId(json.holdId);
      setHoldExpiresAt(json.expiresAt);
      setHoldQuote(json.quote);
      setHeldSeatsMeta(json.seats ?? []);
      setPassengers(
        (json.seats ?? []).map((_: unknown, idx: number) => ({
          fullName: idx === 0 ? user.fullName : "",
          passengerType: "adult" as PassengerType,
        }))
      );
      setOtpChallengeId(null);
      setDevOtpHint(null);
      setOtpCode("");
      setStep("passengers");
    } catch {
      setError("Network error while locking seats.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendBookingOtp = async () => {
    if (!holdId) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/bookings/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ holdId }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Unable to send purchase verification code.");
        return;
      }
      setOtpChallengeId(json.challengeId);
      setDevOtpHint(json.devOtp ?? null);
    } catch {
      setError("Network error sending verification code.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmPassengers = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!holdId || !otpChallengeId) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/bookings/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          holdId,
          challengeId: otpChallengeId,
          otp: otpCode,
          boardingStationId,
          passengers,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Unable to confirm passenger booking.");
        return;
      }
      setPnr(json.pnr);
      setHoldQuote(json.quote);
      setIdempotencyKey(`idem-${json.pnr}-${Date.now()}`);
      setStep("payment");
    } catch {
      setError("Network error confirming booking.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pnr) return;
    setError(null);
    setPaymentMessage(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/payments/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pnr,
          provider,
          idempotencyKey,
          senderNumber: provider === "bkash" ? senderNumber : undefined,
          trxId: provider === "bkash" ? trxId : undefined,
          simulateOutcome,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Payment processing failed.");
        return;
      }

      if (json.bookingStatus === "issued") {
        setPdfUrl(json.pdfUrl);
        setPaymentReceipt({
          provider: json.provider ?? provider,
          receiverNumber: json.receiverNumber ?? null,
          senderNumber: json.senderNumber ?? null,
          trxId: json.trxId ?? null,
        });
        setStep("confirmed");
      } else {
        setError(json.failureReason ?? "Payment was not completed and locked seats were released.");
      }
    } catch {
      setError("Network error during payment checkout.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PortalShell user={user} showSecurityBanner={false}>
      <div className="space-y-6">
        {/* Trip Context Header */}
        <div className="rounded-lg border border-border bg-bg p-5 shadow-card flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">
              {initialTrip.journeyDate} • {initialTrip.departureClock} → {initialTrip.arrivalClock}
            </p>
            <h1 className="text-xl font-bold text-text">
              {initialTrip.trainName} ({initialTrip.trainNumber})
            </h1>
            <p className="text-sm text-text-muted">
              {initialTrip.fromStationName} to {initialTrip.toStationName} ({initialTrip.distanceKm} km)
            </p>
          </div>

          <ol className="flex items-center gap-2 text-xs font-semibold">
            {(["seats", "passengers", "payment", "confirmed"] as const).map((s, idx) => {
              const active = step === s;
              const labels = ["1. Select Seats", "2. Passengers & OTP", "3. Payment", "4. E-Ticket"];
              return (
                <li
                  key={s}
                  className={[
                    "rounded-pill px-3 py-1.5 border",
                    active
                      ? "border-accent bg-accent text-on-accent"
                      : "border-border bg-surface text-text-muted",
                  ].join(" ")}
                >
                  {labels[idx]}
                </li>
              );
            })}
          </ol>
        </div>

        {error && <Banner variant="danger">{error}</Banner>}
        {paymentMessage && <Banner variant="warning">{paymentMessage}</Banner>}

        <div className="grid gap-6 lg:grid-cols-12 items-start">
          {/* Main Step Panel */}
          <div className="lg:col-span-8 space-y-5">
            {step === "seats" && (
              <div className="space-y-4 rounded-lg border border-border bg-bg p-6 shadow-card">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-bold text-text">Select Coach & Seats</h2>
                  <div className="flex flex-wrap gap-1.5">
                    {availableClasses.map((cls) => (
                      <button
                        key={cls.code}
                        type="button"
                        onClick={() => void handleClassChange(cls.code)}
                        className={[
                          "rounded-pill border px-3 py-1 text-xs font-semibold transition-colors",
                          cls.code === seatClass
                            ? "border-accent bg-accent text-on-accent"
                            : "border-border bg-surface text-text hover:bg-surface-alt",
                        ].join(" ")}
                      >
                        {cls.code}
                      </button>
                    ))}
                  </div>
                </div>

                {loadingClass ? (
                  <p className="py-8 text-center text-sm text-text-muted">Loading coach layout...</p>
                ) : (
                  <CoachSeatMap
                    coaches={coaches}
                    activeCoachId={activeCoachId}
                    onSelectCoach={setActiveCoachId}
                    selectedSeatIds={selectedSeatIds}
                    maxSeats={4}
                    onToggleSeat={handleToggleSeat}
                    holdSecondsLeft={secondsLeft}
                  />
                )}
              </div>
            )}

            {step === "passengers" && (
              <form
                onSubmit={handleConfirmPassengers}
                className="space-y-5 rounded-lg border border-border bg-bg p-6 shadow-card"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-lg font-bold text-text">
                    <Users className="h-5 w-5 text-accent" aria-hidden="true" />
                    Passenger Manifest & OTP Confirmation
                  </h2>
                  {secondsLeft !== null && (
                    <span className="rounded-pill bg-accent-soft px-3 py-1 text-xs font-bold text-accent">
                      Hold timer: {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")}
                    </span>
                  )}
                </div>

                <Select
                  label="Boarding Station"
                  value={boardingStationId}
                  onChange={(e) => setBoardingStationId(e.target.value)}
                  options={boardingStations.map((st) => ({
                    value: st.id,
                    label: `${st.name} (${st.code})`,
                  }))}
                />

                <div className="space-y-4">
                  {passengers.map((p, idx) => {
                    const seatMeta = heldSeatsMeta[idx];
                    return (
                      <div
                        key={idx}
                        className="grid gap-3 rounded-md border border-border bg-surface p-4 sm:grid-cols-3"
                      >
                        <div className="sm:col-span-2">
                          <Input
                            label={`Passenger ${idx + 1} (${seatMeta ? `${seatMeta.coachCode} ${seatMeta.seatNumber}` : "Seat"})`}
                            value={p.fullName}
                            onChange={(e) => {
                              const value = e.target.value;
                              setPassengers((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, fullName: value } : item))
                              );
                            }}
                            placeholder="Full name as on ID"
                            required
                          />
                        </div>
                        <Select
                          label="Passenger Type"
                          value={p.passengerType}
                          onChange={(e) => {
                            const passengerType = e.target.value as PassengerType;
                            setPassengers((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, passengerType } : item))
                            );
                          }}
                          options={[
                            { value: "adult", label: "Adult (13+ yrs)" },
                            { value: "minor", label: "Minor (3–12 yrs)" },
                          ]}
                        />
                      </div>
                    );
                  })}
                </div>

                <div className="rounded-md border border-border bg-surface p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-text">SMS Verification</p>
                      <p className="text-xs text-text-muted">
                        Send a one-time 6-digit code to {user.mobileNumber} to lock this reservation.
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      loading={submitting && !otpChallengeId}
                      onClick={handleSendBookingOtp}
                    >
                      {otpChallengeId ? "Resend Code" : "Send Purchase OTP"}
                    </Button>
                  </div>

                  {devOtpHint && (
                    <Banner variant="info" title="Test Mode SMS OTP">
                      Enter <strong className="font-mono">{devOtpHint}</strong> below to verify.
                    </Banner>
                  )}

                  {otpChallengeId && (
                    <Input
                      label="6-Digit Verification Code"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      placeholder="123456"
                      required
                    />
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => void releaseHoldAndResetSeats()}
                  >
                    Back to Seat Map
                  </Button>
                  <Button
                    type="submit"
                    loading={submitting}
                    disabled={
                      !otpChallengeId ||
                      otpCode.length !== 6 ||
                      passengers.some((p) => p.fullName.trim().length < 2)
                    }
                  >
                    Confirm & Proceed to Payment
                  </Button>
                </div>
              </form>
            )}

            {step === "payment" && pnr && (
              <form
                onSubmit={handleCheckout}
                className="space-y-5 rounded-lg border border-border bg-bg p-6 shadow-card"
              >
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-lg font-bold text-text">
                    <CreditCard className="h-5 w-5 text-accent" aria-hidden="true" />
                    Select Payment Method
                  </h2>
                  <span className="rounded-pill bg-accent-soft px-3 py-1 font-mono text-xs font-bold text-accent">
                    PNR: {pnr}
                  </span>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  {PROVIDERS.map((item) => {
                    const selected = provider === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setProvider(item.id)}
                        className={[
                          "rounded-md border p-3 text-left transition-colors",
                          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                          selected
                            ? "border-accent bg-accent-soft text-accent"
                            : "border-border bg-surface text-text hover:bg-surface-alt",
                        ].join(" ")}
                      >
                        <p className="text-sm font-bold">{item.label}</p>
                        <p className="text-xs text-text-muted">{item.group}</p>
                      </button>
                    );
                  })}
                </div>

                {provider === "bkash" && bkashReceiverNumber && (
                  <div className="rounded-md border border-accent/30 bg-accent-soft/60 p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-accent">
                          bKash Payment Receiver
                        </p>
                        <p className="mt-1 text-sm text-text">
                          Send{" "}
                          <strong>
                            {liveQuote
                              ? formatMoney(liveQuote.totalMinor, liveQuote.currency)
                              : ""}
                          </strong>{" "}
                          to bKash number{" "}
                          <strong className="font-mono text-base text-accent">
                            {bkashReceiverNumber}
                          </strong>{" "}
                          using reference <strong className="font-mono">{pnr}</strong>.
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          void navigator.clipboard?.writeText(bkashReceiverNumber);
                          setCopiedReceiver(true);
                          setTimeout(() => setCopiedReceiver(false), 2000);
                        }}
                      >
                        {copiedReceiver ? (
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {copiedReceiver ? "Copied" : "Copy Number"}
                      </Button>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <Input
                        label="Sender bKash Number"
                        type="tel"
                        placeholder="01700000001"
                        value={senderNumber}
                        onChange={(e) => setSenderNumber(e.target.value)}
                      />
                      <Input
                        label="bKash Transaction ID (TrxID)"
                        placeholder="e.g. BKH8A92K10 (optional in sandbox)"
                        value={trxId}
                        onChange={(e) => setTrxId(e.target.value)}
                      />
                    </div>
                  </div>
                )}

                <div className="rounded-md border border-border bg-surface p-4 space-y-2">
                  <Select
                    label="Test Gateway Outcome (Local Sandbox)"
                    value={simulateOutcome}
                    onChange={(e) =>
                      setSimulateOutcome(
                        e.target.value as "success" | "failed" | "timeout_reversal"
                      )
                    }
                    options={[
                      { value: "success", label: "Approve Payment & Issue E-Ticket" },
                      { value: "failed", label: "Simulate Declined Payment" },
                      { value: "timeout_reversal", label: "Simulate Timeout (8-Day Reversal SLA)" },
                    ]}
                  />
                  <p className="text-xs text-text-muted flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4 text-success" aria-hidden="true" />
                    Protected by idempotency key <span className="font-mono">{idempotencyKey}</span>
                  </p>
                </div>

                <Button type="submit" fullWidth size="lg" loading={submitting}>
                  Pay {liveQuote ? formatMoney(liveQuote.totalMinor, liveQuote.currency) : ""} Now
                </Button>
              </form>
            )}

            {step === "confirmed" && pnr && (
              <div className="space-y-5 rounded-lg border border-success/40 bg-bg p-6 shadow-card">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="h-7 w-7 text-success shrink-0" aria-hidden="true" />
                  <div>
                    <h2 className="text-xl font-bold text-text">E-Ticket Issued!</h2>
                    <p className="text-sm text-text-muted">
                      Your reservation is confirmed under PNR{" "}
                      <strong className="font-mono text-text">{pnr}</strong>. A copy is stored in
                      your Purchase History.
                    </p>
                  </div>
                </div>

                <div className="rounded-md border border-border bg-surface p-4 space-y-2 text-sm">
                  <p className="font-bold text-text">Confirmed Seats & Passengers</p>
                  {passengers.map((p, idx) => (
                    <p key={idx} className="text-text-muted">
                      {idx + 1}. <strong className="text-text">{p.fullName}</strong> ({p.passengerType}) —{" "}
                      {heldSeatsMeta[idx]
                        ? `Coach ${heldSeatsMeta[idx].coachCode}, Seat ${heldSeatsMeta[idx].seatNumber}`
                        : "Assigned"}
                    </p>
                  ))}
                  {paymentReceipt && (
                    <p className="pt-2 border-t border-border text-xs text-text-muted">
                      Payment: <strong className="uppercase text-text">{paymentReceipt.provider}</strong>
                      {paymentReceipt.receiverNumber && (
                        <>
                          {" "}• Receiver:{" "}
                          <strong className="font-mono text-text">
                            {paymentReceipt.receiverNumber}
                          </strong>
                        </>
                      )}
                      {paymentReceipt.trxId && (
                        <>
                          {" "}• TrxID:{" "}
                          <strong className="font-mono text-text">{paymentReceipt.trxId}</strong>
                        </>
                      )}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-3">
                  {pdfUrl && (
                    <a
                      href={pdfUrl}
                      download={`railline-ticket-${pnr}.pdf`}
                      className="inline-flex h-11 items-center gap-2 rounded-md bg-accent px-5 text-sm font-semibold text-on-accent shadow-card hover:bg-accent-hover"
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      Download E-Ticket (PDF)
                    </a>
                  )}
                  <Link
                    href="/purchase-history"
                    className="inline-flex h-11 items-center gap-2 rounded-md border border-accent bg-bg px-5 text-sm font-semibold text-accent hover:bg-accent-soft"
                  >
                    View Purchase History
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* Right Summary Card */}
          <aside className="lg:col-span-4 rounded-lg border border-border bg-bg p-5 shadow-card space-y-4">
            <h2 className="text-base font-bold text-text">Fare Summary</h2>

            {selectedSeatsPreview.length === 0 && step === "seats" ? (
              <p className="text-sm text-text-muted">
                Choose 1 to 4 available seats from the coach map to preview itemized fare, VAT, and
                platform charges.
              </p>
            ) : liveQuote ? (
              <div className="space-y-3 text-sm">
                <div className="flex justify-between text-text-muted">
                  <span>Seats ({liveQuote.seatCount})</span>
                  <span className="font-medium text-text">
                    {(step === "seats" ? selectedSeatsPreview : heldSeatsMeta)
                      .map((s) => s.seatNumber)
                      .join(", ")}
                  </span>
                </div>
                <div className="flex justify-between text-text-muted">
                  <span>Base Fare ({seatClass})</span>
                  <span>{formatMoney(liveQuote.baseFareMinor, liveQuote.currency)}</span>
                </div>
                {liveQuote.surchargeMinor > 0 && (
                  <div className="flex justify-between text-warning">
                    <span>Extra Coach Surcharge</span>
                    <span>{formatMoney(liveQuote.surchargeMinor, liveQuote.currency)}</span>
                  </div>
                )}
                <div className="flex justify-between text-text-muted">
                  <span>VAT (15%)</span>
                  <span>{formatMoney(liveQuote.vatMinor, liveQuote.currency)}</span>
                </div>
                <div className="flex justify-between text-text-muted">
                  <span>Service Charge (non-refundable)</span>
                  <span>{formatMoney(liveQuote.serviceChargeMinor, liveQuote.currency)}</span>
                </div>
                <div className="border-t border-border pt-3 flex justify-between text-base font-bold text-text">
                  <span>Total Payable</span>
                  <span>{formatMoney(liveQuote.totalMinor, liveQuote.currency)}</span>
                </div>
              </div>
            ) : null}

            {step === "seats" && (
              <Button
                fullWidth
                size="lg"
                loading={submitting}
                disabled={selectedSeatIds.length === 0}
                onClick={handleLockSeats}
              >
                Continue with {selectedSeatIds.length || 0} Seat(s)
              </Button>
            )}

            {step === "payment" && error && (
              <Button
                variant="secondary"
                fullWidth
                onClick={() => {
                  setIdempotencyKey("");
                  void releaseHoldAndResetSeats();
                }}
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Start New Seat Selection
              </Button>
            )}
          </aside>
        </div>
      </div>
    </PortalShell>
  );
}

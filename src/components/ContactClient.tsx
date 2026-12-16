"use client";

import React, { useState } from "react";
import Link from "next/link";
import type { AuthUser } from "@/lib/auth";
import { PortalShell } from "@/components/PortalShell";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";

const PAYMENT_HOTLINES = [
  { provider: "bKash", helpline: "16247" },
  { provider: "Nagad", helpline: "16167" },
  { provider: "Rocket / DBBL Nexus", helpline: "16216" },
  { provider: "Upay", helpline: "16268" },
  { provider: "Visa / Mastercard", helpline: "N/A" },
];

export function ContactClient({
  user,
  bkashReceiverNumber,
}: {
  user: AuthUser | null;
  bkashReceiverNumber: string;
}) {
  const [policyModalOpen, setPolicyModalOpen] = useState(false);

  const [category, setCategory] = useState("identity_claim");
  const [mobileNumber, setMobileNumber] = useState(user?.mobileNumber ?? "");
  const [idNumber, setIdNumber] = useState("");
  const [email, setEmail] = useState(user?.email ?? "");
  const [details, setDetails] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ticketRef, setTicketRef] = useState<string | null>(null);

  const handleDisputeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setTicketRef(null);
    setLoading(true);
    try {
      const res = await fetch("/api/support/disputes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category, mobileNumber, idNumber, email, details }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Unable to submit support case.");
        return;
      }
      setTicketRef(json.ticketRef);
      setDetails("");
    } catch {
      setError("Network error submitting support case.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <PortalShell user={user}>
      <div className="space-y-6">
        <div className="border-b border-border pb-3">
          <h1 className="text-xl font-bold text-text">Contact Us</h1>
        </div>

        <div className="mx-auto max-w-xl space-y-5">
          {/* Card 1: Hotlines & Official bKash Receiver */}
          <section className="rounded-lg border border-border bg-bg p-6 shadow-card space-y-3">
            <h2 className="text-xs font-medium text-text-muted">
              For refund of unsuccessful purchases and card charging issues
            </h2>
            {bkashReceiverNumber && (
              <div className="flex items-center justify-between rounded-sm border border-accent/25 bg-accent-soft px-3.5 py-2 text-sm">
                <span className="font-bold text-accent">Official bKash Payment Receiver</span>
                <span className="font-mono font-bold text-accent">{bkashReceiverNumber}</span>
              </div>
            )}
            <div className="divide-y divide-border">
              {PAYMENT_HOTLINES.map((row) => (
                <div key={row.provider} className="flex items-center justify-between py-2.5 text-sm">
                  <span className="font-bold text-text">{row.provider}</span>
                  <span className="font-mono font-bold text-warning">{row.helpline}</span>
                </div>
              ))}
            </div>
          </section>

          {/* Card 2: Identity Claim */}
          <section className="rounded-lg border border-border bg-bg p-6 shadow-card space-y-3 text-sm">
            <p className="text-xs text-text-muted">Reach out to our support team to report identity theft!</p>
            <p className="text-text">
              If any user has registered with someone else&apos;s NID using their mobile number, the
              actual NID holder can claim the identity:
            </p>
            <div className="flex items-center justify-between py-1">
              <span className="font-bold text-text">Send an email to</span>
              <a href="mailto:support@railline.example" className="font-semibold text-warning underline">
                support@railline.example
              </a>
            </div>
            <p className="text-xs font-semibold text-text">Must attach with the email:</p>
            <ol className="list-decimal pl-5 text-xs text-text-muted space-y-1">
              <li>A scanned copy of SIM ownership document (mobile number)</li>
              <li>A scanned copy of the NID card</li>
            </ol>
          </section>

          {/* Card 3: Refund & Cancellation */}
          <section className="rounded-lg border border-border bg-bg p-6 shadow-card space-y-3 text-sm">
            <h2 className="text-xs font-medium text-text-muted">Refund and Cancellation</h2>
            <p className="font-bold text-text">For online refund:</p>
            <ol className="list-decimal pl-5 text-xs text-text-muted space-y-1">
              <li>Login to your account</li>
              <li>Go to Purchase History</li>
              <li>Find your ticket and refund it online</li>
            </ol>
            <p className="text-xs text-text">
              If any online ticket is printed from the counter before the journey date, it will not
              be eligible for online refund and must be refunded at the originating station counter.
            </p>
            <button
              type="button"
              onClick={() => setPolicyModalOpen(true)}
              className="text-xs font-semibold text-accent underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              Online Refund Instructions & Ticket Refund Policy
            </button>
          </section>

          {/* Card 4: Support Dispute Form */}
          <form
            onSubmit={handleDisputeSubmit}
            className="rounded-lg border border-border bg-bg p-6 shadow-card space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-text">Tech Support & Dispute Intake</h2>
              <a
                href="mailto:support@railline.example"
                className="text-xs font-semibold text-warning underline"
              >
                support@railline.example
              </a>
            </div>

            {error && <Banner variant="danger">{error}</Banner>}
            {ticketRef && (
              <Banner variant="success" title="Support Ticket Created">
                Reference <strong className="font-mono">{ticketRef}</strong> has been logged.
              </Banner>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <Select
                label="Category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                options={[
                  { value: "identity_claim", label: "National ID Identity Claim" },
                  { value: "payment_reversal", label: "Payment Reversal (> 8 days)" },
                  { value: "technical_support", label: "General Technical Support" },
                ]}
              />
              <Input
                label="Mobile Number"
                type="tel"
                value={mobileNumber}
                onChange={(e) => setMobileNumber(e.target.value)}
                required
              />
              <Input
                label="National ID / PNR (optional)"
                value={idNumber}
                onChange={(e) => setIdNumber(e.target.value)}
              />
              <Input
                label="Contact Email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <Textarea
              label="Case Details"
              placeholder="Include PNR, transaction reference, or SIM ownership claim summary..."
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              required
            />

            <Button type="submit" loading={loading}>
              Submit Support Request
            </Button>
          </form>

          {/* Card 5: Legal Links */}
          <div className="rounded-lg border border-border bg-bg p-5 shadow-card space-y-2 text-xs font-bold text-warning">
            <div>
              <Link href="/terms-and-conditions" className="underline">
                TERMS AND CONDITIONS
              </Link>
            </div>
            <div>
              <Link href="/privacy-policy" className="underline">
                PRIVACY POLICY
              </Link>
            </div>
          </div>
        </div>
      </div>

      <Modal
        open={policyModalOpen}
        onClose={() => setPolicyModalOpen(false)}
        title="REFUND POLICY"
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-4 text-sm leading-relaxed text-text-muted">
          <p>
            1. Online cancellations must be completed via Purchase History with SMS OTP confirmation.
            Seats are released immediately once verified, and refunds return to the original wallet or
            card within 8 business days.
          </p>
          <p>
            2. Online service charges are non-refundable. Tickets printed physically at a station
            counter cannot be refunded online.
          </p>
          <div>
            <p className="font-bold text-text">Domestic Ticket</p>
            <ul className="mt-1 list-disc pl-5 space-y-1">
              <li>&gt; 48 hours prior: BDT 40 or 10% of ticket fare (whichever is more)</li>
              <li>24 to 48 hours: BDT 40 or 25% of ticket fare</li>
              <li>12 to 24 hours: BDT 40 or 50% of ticket fare</li>
              <li>6 to 12 hours: BDT 40 or 75% of ticket fare</li>
              <li>Less than 6 hours: No refund available</li>
            </ul>
          </div>
          <div>
            <p className="font-bold text-text">International Ticket</p>
            <ul className="mt-1 list-disc pl-5 space-y-1">
              <li>&gt; 120 hours: BDT 40 (AC), BDT 20 (First Class), BDT 15 (Other classes)</li>
              <li>96 to 120 hours: 50% of ticket fare</li>
              <li>72 to 96 hours: 75% of ticket fare</li>
              <li>Less than 72 hours: No refund available</li>
            </ul>
          </div>
        </div>
      </Modal>
    </PortalShell>
  );
}

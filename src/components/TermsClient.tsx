"use client";

import { useState } from "react";
import type { AuthUser } from "@/lib/auth";
import { PortalShell } from "@/components/PortalShell";
import { Modal } from "@/components/ui/Modal";

export function TermsClient({ user }: { user: AuthUser | null }) {
  const [tariffOpen, setTariffOpen] = useState(false);

  return (
    <PortalShell user={user}>
      <div className="space-y-6">
        <div className="border-b border-border pb-3">
          <h1 className="text-2xl font-bold text-text">Terms and Conditions</h1>
        </div>

        <article className="mx-auto max-w-3xl rounded-lg border border-border bg-bg p-6 sm:p-8 shadow-card space-y-5 text-sm leading-relaxed text-text-muted">
          <p>
            E-tickets are issued automatically within 30 minutes of successful payment. Always check
            your Purchase History dashboard to download your PDF ticket even if email delivery is
            delayed.
          </p>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-warning">Daily Purchase Quotas</h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>Maximum 4 seats per single booking transaction.</li>
              <li>
                Maximum 2 booking transactions and 8 seats per journey day across distinct train
                numbers, origin stations, and destination stations.
              </li>
              <li>
                Peak holiday travel windows restrict bookings to 1 transaction (maximum 4 seats) and
                are non-refundable.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-text">Payment & Reversal SLA</h2>
            <p>
              RailLine never stores sensitive wallet PINs, OTP codes, or full card credentials. If a
              gateway charges an account without confirming issuance, automatic reversals process
              within 8 business days. Unresolved cases can be escalated to{" "}
              <a href="mailto:support@railline.example" className="font-semibold text-accent underline">
                support@railline.example
              </a>
              .
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-warning">
              Luggage, Passenger Rules & Refund Slabs
            </h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>Tickets are strictly non-transferable; carry valid photo ID when traveling.</li>
              <li>Minor tickets are mandatory for children aged 3 to 12 years.</li>
              <li>
                Free luggage allowances: AC classes 56 kg, First Class 37.5 kg, S-Chair / Shovan
                28 kg, Shulov 23 kg.
              </li>
              <li>
                Domestic refund deductions: &gt;48h max(BDT 40, 10%); 24–48h 25%; 12–24h 50%; 6–12h
                75%; &lt;6h no refund. Service charges are non-refundable.
              </li>
            </ul>
            <p>
              Operational carriage downgrades or unavailable reserved seating are governed by the{" "}
              <button
                type="button"
                onClick={() => setTariffOpen(true)}
                className="font-semibold text-accent underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                Carrier Coaching Tariff Rules
              </button>
              .
            </p>
          </section>
        </article>
      </div>

      <Modal open={tariffOpen} onClose={() => setTariffOpen(false)} title="Carrier Coaching Tariff Rules">
        <div className="space-y-3 text-sm text-text-muted">
          <p>1. Reservation holds require full settlement prior to lock expiry.</p>
          <p>
            2. Passengers traveling without reserved accommodation due to carriage faults may request
            a fare-difference adjustment or full fare refund within 3 hours of train departure.
          </p>
        </div>
      </Modal>
    </PortalShell>
  );
}

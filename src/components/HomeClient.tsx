"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Info } from "lucide-react";
import type { AuthUser } from "@/lib/auth";
import type { SeatClassDto, StationDto } from "@/repositories/catalogRepo";
import { PortalShell } from "./PortalShell";
import { useLocale } from "./LocaleContext";
import { Autocomplete } from "./ui/Autocomplete";
import { Banner } from "./ui/Banner";
import { BotCheck } from "./ui/BotCheck";
import { Button } from "./ui/Button";
import { DataTable } from "./ui/DataTable";
import { DatePicker } from "./ui/DatePicker";
import {
  HeroTrainBanner,
  PurchaseTravelerIllustration,
  StepPayIllustration,
  StepSearchIllustration,
  StepSelectIllustration,
} from "./ui/Illustrations";
import { Input } from "./ui/Input";
import { Modal } from "./ui/Modal";
import { Select } from "./ui/Select";

export interface HomeClientProps {
  user: AuthUser | null;
  stations: StationDto[];
  seatClasses: SeatClassDto[];
  minDate: string;
  maxDate: string;
}

const PURCHASE_GUIDELINES = [
  "Tickets can be bought online ten days in advance.",
  "You can pay for the tickets using mobile financial services: bKash, Nagad, Rocket, Upay, Tap or debit/credit cards: Mastercard, Visa, AMEX, DBBL Nexus.",
  "In case of payment or transaction failure, the deducted amount will be refunded by your bank or MFS provider within 8 business days.",
  "In case money has been deducted from your card or mobile wallet without receiving a confirmation, the deducted amount will be reversed within 8 business days.",
  "If you have not received your ticket copy via email, check your Spam/Junk folder or download your PDF copy directly from Purchase History after signing in.",
  "Download and verify only official RailLine web links before entering credentials or OTP codes.",
  "Avoid unauthorized third-party sellers or unverified apps claiming to distribute e-tickets.",
  "20% additional charge for Shovan class seat and 30% additional charge for Snigdha and upper-class seats apply when purchasing extra coach tickets.",
  "Review the Seat Type Guide below before locking seats for day or overnight travel.",
];

const PAYMENT_BADGES = [
  "bKash",
  "Nagad",
  "Rocket",
  "Upay",
  "tap",
  "VISA",
  "MasterCard",
  "AMEX",
  "DBBL NEXUS",
];

export function HomeClient({
  user,
  stations,
  seatClasses,
  minDate,
  maxDate,
}: HomeClientProps) {
  const router = useRouter();
  const { t } = useLocale();

  const [disclaimerOpen, setDisclaimerOpen] = useState(false);
  const [tariffOpen, setTariffOpen] = useState(false);
  const [fromText, setFromText] = useState("");
  const [toText, setToText] = useState("");
  const [journeyDate, setJourneyDate] = useState("");
  const [seatClass, setSeatClass] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  // S03 In-Page Login Gate Modal
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [loginMobile, setLoginMobile] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [botToken, setBotToken] = useState<string | null>(null);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem("railline_disclaimer_ack") !== "1") {
        setDisclaimerOpen(true);
      }
    } catch {
      setDisclaimerOpen(true);
    }
  }, []);

  const stationOptions = useMemo(
    () =>
      stations.map((s) => ({
        value: s.id,
        label: s.name,
        sublabel: `${s.code} • ${s.city}`,
      })),
    [stations]
  );

  const classOptions = useMemo(
    () =>
      seatClasses.map((c) => ({
        value: c.code,
        label: c.code,
      })),
    [seatClasses]
  );

  const canSubmitSearch =
    Boolean(fromText.trim()) &&
    Boolean(toText.trim()) &&
    Boolean(journeyDate) &&
    Boolean(seatClass);

  const buildSearchUrl = () => {
    const params = new URLSearchParams({
      from: fromText.trim(),
      to: toText.trim(),
      date: journeyDate,
      seatClass,
    });
    return `/search?${params.toString()}`;
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!canSubmitSearch) return;

    const matchStation = (input: string) => {
      const q = input.trim().toLowerCase();
      return stations.some(
        (s) => s.name.toLowerCase() === q || s.code.toLowerCase() === q
      );
    };

    if (!matchStation(fromText)) {
      setFormError("Please select a valid origin station from the list.");
      return;
    }
    if (!matchStation(toText)) {
      setFormError("Please select a valid destination station from the list.");
      return;
    }
    if (fromText.trim().toLowerCase() === toText.trim().toLowerCase()) {
      setFormError("Origin and destination stations must be different.");
      return;
    }

    if (!user) {
      setLoginModalOpen(true);
      return;
    }

    router.push(buildSearchUrl());
  };

  const handleModalLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mobile: loginMobile,
          password: loginPassword,
          captchaToken: botToken ?? "",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setLoginError(json?.error?.message ?? "Unable to sign in.");
        return;
      }
      setLoginModalOpen(false);
      router.push(buildSearchUrl());
      router.refresh();
    } catch {
      setLoginError("Network error while signing in.");
    } finally {
      setLoginLoading(false);
    }
  };

  const acknowledgeDisclaimer = () => {
    try {
      sessionStorage.setItem("railline_disclaimer_ack", "1");
    } catch {
      // Ignore storage failures
    }
    setDisclaimerOpen(false);
  };

  return (
    <PortalShell user={user}>
      <div className="space-y-16">
        {/* Hero Section: Borderless 2x2 search form on left + wide train banner on right */}
        <section aria-label="Journey search" className="grid items-start gap-8 lg:grid-cols-12">
          <h1 className="sr-only">RailLine Intercity E-Ticketing — Search Trains</h1>
          <form onSubmit={handleSearchSubmit} className="lg:col-span-6 space-y-5 pt-2">
            {formError && <Banner variant="danger">{formError}</Banner>}

            <div className="grid gap-4 sm:grid-cols-2">
              <Autocomplete
                label="From"
                placeholder="From Station"
                options={stationOptions}
                value={fromText}
                onChange={setFromText}
                emptyText="No search results."
              />
              <Autocomplete
                label="To"
                placeholder="To Station"
                options={stationOptions}
                value={toText}
                onChange={setToText}
                emptyText="No search results."
              />
              <DatePicker
                label="Date of Journey"
                value={journeyDate}
                onChange={setJourneyDate}
                min={minDate}
                max={maxDate}
              />
              <Select
                label="Choose Class"
                placeholder="Choose a Class"
                options={classOptions}
                value={seatClass}
                onChange={(e) => setSeatClass(e.target.value)}
              />
            </div>

            <Button type="submit" fullWidth size="lg" disabled={!canSubmitSearch}>
              {t.searchBtn}
            </Button>
          </form>

          <div className="lg:col-span-6">
            <HeroTrainBanner />
          </div>
        </section>

        {/* Borderless 3-Step Strip matching reference layout */}
        <section aria-labelledby="how-to-book" className="grid gap-10 py-4 md:grid-cols-3">
          <h2 id="how-to-book" className="sr-only">
            How to book tickets
          </h2>
          <div className="space-y-3 text-left sm:px-4">
            <StepSearchIllustration />
            <h3 className="text-2xl font-bold text-text">Search</h3>
            <p className="text-sm text-text-muted">
              Choose your origin, destination, journey dates and search for trains
            </p>
          </div>

          <div className="space-y-3 text-left sm:px-4">
            <StepSelectIllustration />
            <h3 className="text-2xl font-bold text-text">Select</h3>
            <p className="text-sm text-text-muted">
              Select your desired trip and choose your seats
            </p>
          </div>

          <div className="space-y-3 text-left sm:px-4">
            <StepPayIllustration />
            <h3 className="text-2xl font-bold text-text">Pay</h3>
            <p className="text-sm text-text-muted">
              Pay for the tickets via Debit / Credit Cards or MFS
            </p>
          </div>
        </section>

        {/* Instructions + Seat Type Guide */}
        <section className="grid items-start gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5 flex items-center justify-center pt-4">
            <PurchaseTravelerIllustration />
          </div>

          <div className="lg:col-span-7 space-y-6">
            <div className="space-y-4">
              <h2 className="text-2xl font-bold text-text">Instructions to Purchase Tickets</h2>
              <ul className="space-y-3.5 text-sm text-text">
                {PURCHASE_GUIDELINES.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-3">
                    <span
                      aria-hidden="true"
                      className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-pill bg-accent text-on-accent"
                    >
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                    <span className="leading-relaxed">{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-3 pl-9">
              <h3 className="text-sm font-bold text-text">
                Seat Type Guide (for better understanding before purchase):
              </h3>
              <DataTable
                caption="Seat Type Guide"
                columns={[
                  {
                    key: "name",
                    header: "Seat Type",
                    render: (r) => <span className="font-medium">{r.displayName}</span>,
                  },
                  { key: "desc", header: "Description", render: (r) => r.description },
                ]}
                rows={seatClasses}
                rowKey={(r) => r.code}
              />
            </div>
          </div>
        </section>

        {/* Payment Partners Strip & Attribution */}
        <section className="space-y-0">
          <div className="border-y border-border py-6">
            <div className="flex flex-wrap items-center justify-center gap-3">
              {PAYMENT_BADGES.map((badge) => (
                <span
                  key={badge}
                  className="rounded-sm border border-border bg-bg px-3.5 py-1.5 text-xs font-bold text-text shadow-card"
                >
                  {badge}
                </span>
              ))}
            </div>
          </div>
          <div className="bg-surface px-4 py-5 text-center text-xs font-semibold text-text-muted">
            Electronic tickets are issued by the RailLine Integrated Ticketing Platform with
            256-bit transport security and real-time coach locking.
          </div>
        </section>
      </div>

      {/* S01: Disclaimer Bottom Sheet */}
      <Modal
        open={disclaimerOpen}
        onClose={acknowledgeDisclaimer}
        variant="bottom-sheet"
        title="Disclaimer"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3 text-sm leading-relaxed text-text">
            <Info className="h-6 w-6 shrink-0 text-warning mt-0.5" aria-hidden="true" />
            <div className="space-y-2">
              <p>
                In case of any concerns or grievance against tickets purchased through RailLine,
                notify support within 2 hours by emailing{" "}
                <a href="mailto:support@railline.example" className="font-semibold text-accent underline">
                  support@railline.example
                </a>{" "}
                with your PNR details.
              </p>
              <p>
                For station counter or onboard inconveniences, file grievances through the train
                conductor under{" "}
                <button
                  type="button"
                  onClick={() => setTariffOpen(true)}
                  className="font-semibold text-accent underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  Carrier Coaching Tariff Rules
                </button>
                .
              </p>
              <p className="font-bold">
                I acknowledge that I have fully read, understand and agree to the{" "}
                <Link href="/terms-and-conditions" className="text-accent underline">
                  Terms and Conditions
                </Link>{" "}
                of RailLine.
              </p>
            </div>
          </div>
          <Button variant="pill" size="lg" className="shrink-0 px-8" onClick={acknowledgeDisclaimer}>
            I AGREE
          </Button>
        </div>
      </Modal>

      <Modal
        open={tariffOpen}
        onClose={() => setTariffOpen(false)}
        title="Carrier Coaching Tariff Rules"
      >
        <div className="space-y-3 text-sm text-text-muted">
          <p>1. Passengers must carry valid photo ID matching the passenger manifest.</p>
          <p>2. Tickets are strictly non-transferable and subject to conductor inspection.</p>
          <p>
            3. Where reserved seating is unavailable due to operational carriage changes, passengers
            may claim class-difference or full refunds within 3 hours of departure.
          </p>
        </div>
      </Modal>

      {/* S03: In-Page Login Gate Modal */}
      <Modal
        open={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        title="LOGIN"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleModalLogin} className="space-y-4">
          {loginError && <Banner variant="danger">{loginError}</Banner>}

          <div className="rounded-md border border-accent/20 bg-accent-soft p-3 text-xs text-accent flex items-center justify-between gap-2">
            <span>Demo passenger: 01700000001 / DemoPass#2026</span>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                setLoginMobile("01700000001");
                setLoginPassword("DemoPass#2026");
              }}
            >
              Fill Demo
            </Button>
          </div>

          <Input
            label="Mobile number"
            type="tel"
            autoComplete="tel"
            placeholder="01700000001"
            value={loginMobile}
            onChange={(e) => setLoginMobile(e.target.value)}
            required
          />
          <Input
            label="Password"
            type="password"
            autoComplete="current-password"
            placeholder="Password"
            value={loginPassword}
            onChange={(e) => setLoginPassword(e.target.value)}
            required
          />
          <BotCheck verified={Boolean(botToken)} onChange={setBotToken} />

          <div className="flex items-center justify-between text-xs font-semibold">
            <Link href="/register" className="text-accent hover:underline">
              Register
            </Link>
            <Link href="/login?forgot=1" className="text-warning hover:underline">
              Forgot Password?
            </Link>
          </div>

          <Button
            type="submit"
            fullWidth
            loading={loginLoading}
            disabled={!loginMobile || !loginPassword || !botToken}
          >
            LOGIN
          </Button>
        </form>
      </Modal>
    </PortalShell>
  );
}

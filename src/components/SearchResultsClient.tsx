"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Clock, TrainFront } from "lucide-react";
import type { AuthUser } from "@/lib/auth";
import type { SeatClassDto, StationDto } from "@/repositories/catalogRepo";
import type { SearchTripResult } from "@/repositories/bookingRepo";
import { formatMoney } from "@/domain/pricing";
import { PortalShell } from "./PortalShell";
import { Autocomplete } from "./ui/Autocomplete";
import { Banner } from "./ui/Banner";
import { Button } from "./ui/Button";
import { DatePicker } from "./ui/DatePicker";
import { Select } from "./ui/Select";
import { Skeleton } from "./ui/Skeleton";

export interface SearchResultsClientProps {
  user: AuthUser;
  stations: StationDto[];
  seatClasses: SeatClassDto[];
  minDate: string;
  maxDate: string;
  initialFrom: string;
  initialTo: string;
  initialDate: string;
  initialClass: string;
}

export function SearchResultsClient({
  user,
  stations,
  seatClasses,
  minDate,
  maxDate,
  initialFrom,
  initialTo,
  initialDate,
  initialClass,
}: SearchResultsClientProps) {
  const router = useRouter();
  const [fromText, setFromText] = useState(initialFrom);
  const [toText, setToText] = useState(initialTo);
  const [date, setDate] = useState(initialDate || minDate);
  const [seatClass, setSeatClass] = useState(initialClass || "SNIGDHA");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [trips, setTrips] = useState<SearchTripResult[]>([]);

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
    () => seatClasses.map((c) => ({ value: c.code, label: c.code })),
    [seatClasses]
  );

  const fetchTrips = async (qFrom: string, qTo: string, qDate: string, qClass: string) => {
    if (!qFrom || !qTo || !qDate) return;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        from: qFrom,
        to: qTo,
        date: qDate,
        seatClass: qClass,
      });
      const res = await fetch(`/api/trips/search?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Unable to load available trains.");
        setTrips([]);
        return;
      }
      setTrips(json.trips ?? []);
    } catch {
      setError("Network error while fetching trains.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialFrom && initialTo && initialDate) {
      void fetchTrips(initialFrom, initialTo, initialDate, initialClass || "SNIGDHA");
    }
  }, [initialFrom, initialTo, initialDate, initialClass]);

  const handleModifySearch = (e: React.FormEvent) => {
    e.preventDefault();
    const qs = new URLSearchParams({
      from: fromText.trim(),
      to: toText.trim(),
      date,
      seatClass,
    });
    router.push(`/search?${qs.toString()}`);
    void fetchTrips(fromText.trim(), toText.trim(), date, seatClass);
  };

  return (
    <PortalShell user={user} showSecurityBanner={false}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold text-text">Available Trains</h1>
            <p className="text-sm text-text-muted">
              Select a train and travel class to choose seats on the coach layout map.
            </p>
          </div>
        </div>

        {/* Modify Search Bar */}
        <form
          onSubmit={handleModifySearch}
          className="grid gap-3 rounded-lg border border-border bg-bg p-4 shadow-card sm:grid-cols-2 lg:grid-cols-5 lg:items-end"
        >
          <Autocomplete
            label="From"
            value={fromText}
            onChange={setFromText}
            options={stationOptions}
          />
          <Autocomplete
            label="To"
            value={toText}
            onChange={setToText}
            options={stationOptions}
          />
          <DatePicker
            label="Date"
            value={date}
            onChange={setDate}
            min={minDate}
            max={maxDate}
          />
          <Select
            label="Preferred Class"
            value={seatClass}
            onChange={(e) => setSeatClass(e.target.value)}
            options={classOptions}
          />
          <Button type="submit" size="lg" disabled={!fromText || !toText || !date}>
            Modify Search
          </Button>
        </form>

        {error && <Banner variant="danger">{error}</Banner>}

        {loading ? (
          <div className="space-y-4">
            <Skeleton className="h-44 w-full" />
            <Skeleton className="h-44 w-full" />
          </div>
        ) : trips.length === 0 ? (
          <div className="rounded-lg border border-border bg-bg p-10 text-center shadow-card space-y-2">
            <TrainFront className="mx-auto h-10 w-10 text-text-muted" aria-hidden="true" />
            <h2 className="text-lg font-bold text-text">No scheduled trains found</h2>
            <p className="text-sm text-text-muted">
              No direct operating trains match this station pair and date (some trains observe weekly
              off-days). Try another date or route.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {trips.map((trip) => (
              <article
                key={trip.tripId}
                className="rounded-lg border border-border bg-bg p-5 shadow-card space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg font-bold text-accent">
                        {trip.trainName} ({trip.trainNumber})
                      </h2>
                      {trip.isPeakWindow && (
                        <span className="rounded-pill bg-warning-soft px-2.5 py-0.5 text-xs font-bold text-warning">
                          Peak Window (Non-refundable)
                        </span>
                      )}
                      {trip.isInternational && (
                        <span className="rounded-pill bg-accent-soft px-2.5 py-0.5 text-xs font-bold text-accent">
                          International
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-text-muted">
                      {trip.fromStation.name} ({trip.departureClock})
                      <ArrowRight className="mx-2 inline h-3.5 w-3.5" aria-hidden="true" />
                      {trip.toStation.name} ({trip.arrivalClock})
                    </p>
                  </div>

                  <div className="flex items-center gap-2 text-xs font-semibold text-text-muted">
                    <Clock className="h-4 w-4 text-accent" aria-hidden="true" />
                    <span>
                      {Math.floor(trip.durationMins / 60)}h {trip.durationMins % 60}m • {trip.distanceKm} km
                    </span>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {trip.classes.map((cls) => {
                    const soldOut = cls.availableSeats === 0;
                    const isPreferred = cls.seatClassCode === seatClass;

                    return (
                      <div
                        key={cls.seatClassCode}
                        className={[
                          "flex flex-col justify-between rounded-md border p-4 transition-colors",
                          isPreferred ? "border-accent bg-accent-soft/40" : "border-border bg-surface",
                        ].join(" ")}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold text-text">{cls.seatClassCode}</p>
                            <p className="text-xs text-text-muted">{cls.displayName}</p>
                          </div>
                          <span
                            className={[
                              "rounded-pill px-2.5 py-0.5 text-xs font-bold",
                              soldOut
                                ? "bg-danger-soft text-danger"
                                : "bg-success-soft text-success",
                            ].join(" ")}
                          >
                            {soldOut ? "Sold Out" : `${cls.availableSeats} Available`}
                          </span>
                        </div>

                        <div className="mt-4 flex items-end justify-between gap-2">
                          <div>
                            <p className="text-base font-bold text-text">
                              {formatMoney(cls.fareQuote.baseFareMinor + cls.fareQuote.vatMinor)}
                            </p>
                            <p className="text-[11px] text-text-muted">
                              Incl. 15% VAT (+ {formatMoney(cls.fareQuote.serviceChargeMinor)} fee)
                            </p>
                          </div>
                          <Button
                            size="sm"
                            disabled={soldOut}
                            onClick={() => {
                              const q = new URLSearchParams({
                                from: trip.fromStation.id,
                                to: trip.toStation.id,
                                seatClass: cls.seatClassCode,
                              });
                              router.push(`/book/${trip.tripId}?${q.toString()}`);
                            }}
                          >
                            Book Now
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </PortalShell>
  );
}

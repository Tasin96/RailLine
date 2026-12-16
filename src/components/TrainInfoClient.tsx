"use client";

import React, { useMemo, useState } from "react";
import type { AuthUser } from "@/lib/auth";
import type { TrainDetailDto } from "@/repositories/catalogRepo";
import { PortalShell } from "./PortalShell";
import { Autocomplete } from "./ui/Autocomplete";
import { Banner } from "./ui/Banner";
import { Button } from "./ui/Button";
import { TrainScheduleEmptyIllustration } from "./ui/Illustrations";
import { RouteTimeline } from "./ui/RouteTimeline";

export interface TrainInfoClientProps {
  user: AuthUser | null;
  trains: Array<{ id: string; trainNumber: string; name: string; runsOnMask: number; offDay: string | null }>;
}

const WEEK_DAYS = [
  { label: "Fri", bit: 32 },
  { label: "Sat", bit: 64 },
  { label: "Sun", bit: 1 },
  { label: "Mon", bit: 2 },
  { label: "Tue", bit: 4 },
  { label: "Wed", bit: 8 },
  { label: "Thu", bit: 16 },
];

export function TrainInfoClient({ user, trains }: TrainInfoClientProps) {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<TrainDetailDto | null>(null);

  const options = useMemo(
    () =>
      trains.map((t) => ({
        value: t.trainNumber,
        label: `${t.name} (${t.trainNumber})`,
        sublabel: t.offDay ? `Off-day: ${t.offDay}` : "Runs daily",
      })),
    [trains]
  );

  const handleLookup = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/trains?train=${encodeURIComponent(query.trim())}`);
      const json = await res.json();
      if (!res.ok) {
        setDetail(null);
        setError(json?.error?.message ?? "Train schedule not found.");
        return;
      }
      setDetail(json.train);
    } catch {
      setError("Network error while looking up train schedule.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <PortalShell user={user}>
      <div className="space-y-6">
        <h1 className="sr-only">Train Information</h1>

        <div className="grid gap-6 lg:grid-cols-12 items-start">
          <form
            onSubmit={handleLookup}
            className="lg:col-span-4 rounded-lg border border-border bg-accent-soft/50 p-5 shadow-card space-y-4"
          >
            <h2 className="text-base font-bold text-text">Select Your Preferred Train</h2>
            <div className="rounded-md bg-bg p-3 border border-border">
              <Autocomplete
                label="TRAIN NAME"
                placeholder="SELECT TRAIN"
                options={options}
                value={query}
                onChange={setQuery}
                emptyText="No matching trains."
              />
            </div>
            <Button type="submit" fullWidth loading={loading} disabled={!query.trim()}>
              SEARCH
            </Button>
          </form>

          <div className="lg:col-span-8 rounded-lg border border-border bg-bg p-6 shadow-card">
            {error && <Banner variant="danger">{error}</Banner>}

            {!detail && !error && (
              <div className="py-10 text-center space-y-4">
                <TrainScheduleEmptyIllustration />
                <p className="text-sm font-medium text-text-muted max-w-md mx-auto">
                  Please select your preferred train to see the detailed information of your selected
                  train.
                </p>
              </div>
            )}

            {detail && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
                  <h2 className="text-lg font-bold text-warning">
                    {detail.name} ({detail.trainNumber})
                  </h2>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-medium text-text-muted">Runs On:</span>
                    {WEEK_DAYS.map((day) => {
                      const active = (detail.runsOnMask & day.bit) !== 0;
                      return (
                        <span
                          key={day.label}
                          className={
                            active
                              ? "font-semibold text-success"
                              : "font-semibold text-danger"
                          }
                        >
                          {day.label}
                          {!active && <sup className="ml-0.5 text-[10px]">(off day)</sup>}
                        </span>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="inline-block border-b-2 border-accent pb-1 text-sm font-semibold text-accent">
                    Routes
                  </span>
                </div>

                <RouteTimeline
                  stops={detail.stops}
                  totalDurationLabel={detail.totalDurationLabel}
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </PortalShell>
  );
}

"use client";

import { Armchair, Check, Lock } from "lucide-react";

export type SeatVisualState = "available" | "selected" | "occupied";

export interface CoachSeatItem {
  seatId: string;
  seatNumber: string;
  rowIndex: number;
  colIndex: number;
  berthLevel: string | null;
  state: SeatVisualState;
}

export interface CoachSummary {
  coachId: string;
  coachCode: string;
  seatClassCode: string;
  layoutType: "2x2" | "2x3" | "cabin_4" | "cabin_2";
  isExtraCoach: boolean;
  availableCount: number;
  seats: CoachSeatItem[];
}

export interface CoachSeatMapProps {
  coaches: CoachSummary[];
  activeCoachId: string;
  onSelectCoach: (coachId: string) => void;
  selectedSeatIds: string[];
  maxSeats: number;
  onToggleSeat: (seat: CoachSeatItem) => void;
  holdSecondsLeft: number | null;
}

/**
 * Interactive carriage seat map with coach tabs, status legend, and live hold countdown.
 */
export function CoachSeatMap({
  coaches,
  activeCoachId,
  onSelectCoach,
  selectedSeatIds,
  maxSeats,
  onToggleSeat,
  holdSecondsLeft,
}: CoachSeatMapProps) {
  const activeCoach = coaches.find((c) => c.coachId === activeCoachId) ?? coaches[0];

  if (!activeCoach) {
    return (
      <div className="rounded-md border border-border bg-bg p-6 text-center text-sm text-text-muted">
        No coaches configured for this travel class.
      </div>
    );
  }

  const maxRow = Math.max(0, ...activeCoach.seats.map((s) => s.rowIndex));
  const maxCol = Math.max(0, ...activeCoach.seats.map((s) => s.colIndex));
  const seatLookup = new Map<string, CoachSeatItem>();
  for (const s of activeCoach.seats) {
    seatLookup.set(`${s.rowIndex}:${s.colIndex}`, s);
  }

  const formatCountdown = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Train coaches">
          {coaches.map((coach) => {
            const isSelected = coach.coachId === activeCoach.coachId;
            return (
              <button
                key={coach.coachId}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => onSelectCoach(coach.coachId)}
                className={[
                  "rounded-md border px-3 py-2 text-xs font-semibold transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                  isSelected
                    ? "border-accent bg-accent text-on-accent"
                    : "border-border bg-bg text-text hover:bg-surface-alt",
                ].join(" ")}
              >
                <span>Coach {coach.coachCode}</span>
                <span className={isSelected ? "ml-1.5 opacity-90" : "ml-1.5 text-text-muted"}>
                  ({coach.availableCount} free)
                </span>
                {coach.isExtraCoach && (
                  <span className="ml-1.5 rounded-pill bg-warning-soft px-1.5 py-0.5 text-[10px] font-bold text-warning">
                    Extra
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {holdSecondsLeft !== null && (
          <div
            role="status"
            aria-live="polite"
            className={[
              "rounded-pill border px-3 py-1.5 text-xs font-bold",
              holdSecondsLeft <= 60
                ? "border-danger/30 bg-danger-soft text-danger"
                : "border-accent/30 bg-accent-soft text-accent",
            ].join(" ")}
          >
            Seat hold timer: {formatCountdown(Math.max(0, holdSecondsLeft))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-4 rounded-md border border-border bg-surface px-4 py-2.5 text-xs text-text">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-4 w-4 rounded-sm border border-border-input bg-bg" />
          Available
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-4 w-4 rounded-sm bg-accent" />
          Selected / Held ({selectedSeatIds.length}/{maxSeats} max)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-4 w-4 rounded-sm bg-surface-alt border border-border" />
          Booked / Occupied
        </span>
      </div>

      <div className="rounded-lg border border-border bg-bg p-5 shadow-card">
        <div className="mb-3 flex items-center justify-between text-xs font-medium text-text-muted">
          <span>Front of Coach {activeCoach.coachCode}</span>
          <span>Layout: {activeCoach.layoutType.toUpperCase()}</span>
        </div>

        <div className="space-y-2.5 overflow-x-auto pb-1">
          {Array.from({ length: maxRow + 1 }).map((_, rowIdx) => (
            <div key={rowIdx} className="flex items-center justify-center gap-2">
              {Array.from({ length: maxCol + 1 }).map((__, colIdx) => {
                const seat = seatLookup.get(`${rowIdx}:${colIdx}`);
                const addAisleGap =
                  (activeCoach.layoutType === "2x2" && colIdx === 2) ||
                  (activeCoach.layoutType === "2x3" && colIdx === 2) ||
                  ((activeCoach.layoutType === "cabin_4" || activeCoach.layoutType === "cabin_2") && colIdx === 1);

                if (!seat) {
                  return (
                    <div
                      key={`${rowIdx}-${colIdx}`}
                      className={`h-11 w-14 ${addAisleGap ? "ml-6" : ""}`}
                    />
                  );
                }

                const isSelected = selectedSeatIds.includes(seat.seatId) || seat.state === "selected";
                const isOccupied = seat.state === "occupied" && !isSelected;
                const capReached = !isSelected && selectedSeatIds.length >= maxSeats;

                return (
                  <button
                    key={seat.seatId}
                    type="button"
                    disabled={isOccupied || capReached}
                    aria-pressed={isSelected}
                    aria-label={`Coach ${activeCoach.coachCode} Seat ${seat.seatNumber} ${
                      isOccupied ? "Booked" : isSelected ? "Selected" : "Available"
                    }`}
                    onClick={() => onToggleSeat(seat)}
                    className={[
                      "flex h-12 w-16 flex-col items-center justify-center rounded-sm border text-xs font-semibold transition-colors",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1",
                      addAisleGap ? "ml-6" : "",
                      isSelected
                        ? "border-accent bg-accent text-on-accent shadow-card"
                        : isOccupied
                        ? "cursor-not-allowed border-border bg-surface-alt text-text-muted opacity-60"
                        : capReached
                        ? "cursor-not-allowed border-border bg-surface text-text-muted opacity-50"
                        : "border-border-input bg-bg text-text hover:border-accent hover:bg-accent-soft",
                    ].join(" ")}
                  >
                    <span className="inline-flex items-center gap-1">
                      {isSelected ? (
                        <Check className="h-3 w-3" aria-hidden="true" />
                      ) : isOccupied ? (
                        <Lock className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <Armchair className="h-3 w-3" aria-hidden="true" />
                      )}
                      {seat.seatNumber}
                    </span>
                    {seat.berthLevel && (
                      <span className="text-[10px] font-normal opacity-80">{seat.berthLevel}</span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

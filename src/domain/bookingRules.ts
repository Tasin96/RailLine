import type { ExistingDayBooking, QuotaCandidate } from "./types";

export const MAX_SEATS_PER_TRANSACTION = 4;
export const MAX_TRANSACTIONS_PER_DAY = 2;
export const MAX_SEATS_PER_DAY = 8;
export const MAX_ADVANCE_DAYS = 10;
export const SEAT_HOLD_DURATION_SECONDS = 300; // 5-minute lock window

/**
 * Returns true if two directed route stop intervals [fromA, toA) and [fromB, toB) overlap.
 * Complexity: O(1).
 */
export function segmentsOverlap(
  fromA: number,
  toA: number,
  fromB: number,
  toB: number
): boolean {
  if (toA <= fromA || toB <= fromB) {
    throw new Error("Stop interval end must be strictly greater than start.");
  }
  return fromA < toB && fromB < toA;
}

/**
 * Formats a UTC Date into YYYY-MM-DD in Asia/Dhaka (UTC+6) without relying on system local TZ.
 */
export function toOperatorDateString(utcDate: Date): string {
  const offsetMs = 6 * 60 * 60 * 1000;
  const shifted = new Date(utcDate.getTime() + offsetMs);
  return shifted.toISOString().slice(0, 10);
}

/**
 * Validates that a YYYY-MM-DD journey date falls within [today, today + maxAdvanceDays].
 */
export function isDateWithinAdvanceWindow(
  journeyDate: string,
  nowUtc: Date = new Date(),
  maxAdvanceDays: number = MAX_ADVANCE_DAYS
): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(journeyDate)) return false;
  const minDateStr = toOperatorDateString(nowUtc);
  const maxDate = new Date(Date.parse(`${minDateStr}T00:00:00Z`) + maxAdvanceDays * 86400 * 1000);
  const maxDateStr = maxDate.toISOString().slice(0, 10);
  return journeyDate >= minDateStr && journeyDate <= maxDateStr;
}

/**
 * Enforces anti-hoarding booking quotas per journey day.
 * Complexity: O(k) where k is the user's active bookings on that date (k <= 2).
 */
export function validateDailyBookingQuota(
  existingTodayBookings: ExistingDayBooking[],
  candidate: QuotaCandidate
): { ok: true } | { ok: false; error: string } {
  if (candidate.seatCount < 1 || candidate.seatCount > MAX_SEATS_PER_TRANSACTION) {
    return {
      ok: false,
      error: `You can book between 1 and ${MAX_SEATS_PER_TRANSACTION} seats in a single transaction.`,
    };
  }

  const activeBookings = existingTodayBookings.filter(
    (b) => b.status === "issued" || b.status === "pending_payment"
  );

  const usedSeats = activeBookings.reduce((sum, b) => sum + b.seatCount, 0);

  if (candidate.isPeakWindow) {
    if (activeBookings.length >= 1) {
      return {
        ok: false,
        error: "Peak travel window allows at most 1 transaction per journey day.",
      };
    }
    if (usedSeats + candidate.seatCount > MAX_SEATS_PER_TRANSACTION) {
      return {
        ok: false,
        error: `Peak travel window allows at most ${MAX_SEATS_PER_TRANSACTION} seats total.`,
      };
    }
    return { ok: true };
  }

  if (activeBookings.length >= MAX_TRANSACTIONS_PER_DAY) {
    return {
      ok: false,
      error: `Daily limit reached: maximum ${MAX_TRANSACTIONS_PER_DAY} transactions allowed per journey day.`,
    };
  }

  if (usedSeats + candidate.seatCount > MAX_SEATS_PER_DAY) {
    return {
      ok: false,
      error: `Daily limit reached: maximum ${MAX_SEATS_PER_DAY} seats allowed per journey day.`,
    };
  }

  for (const prev of activeBookings) {
    if (prev.trainId === candidate.trainId) {
      return {
        ok: false,
        error: "A second daily booking must use a different train number.",
      };
    }
    if (prev.fromStationId === candidate.fromStationId) {
      return {
        ok: false,
        error: "A second daily booking must use a different origin station.",
      };
    }
    if (prev.toStationId === candidate.toStationId) {
      return {
        ok: false,
        error: "A second daily booking must use a different destination station.",
      };
    }
  }

  return { ok: true };
}

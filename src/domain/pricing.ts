import type { FareQuote, RefundQuote, SeatClassCode } from "./types";

const CLASS_RATE_MULTIPLIER: Record<SeatClassCode, number> = {
  SHULOV: 0.75,
  SHOVAN: 1.0,
  S_CHAIR: 1.2,
  F_CHAIR: 1.55,
  F_SEAT: 1.7,
  F_BERTH: 2.35,
  AC_CHAIR: 1.95,
  SNIGDHA: 1.95,
  AC_S: 2.35,
  AC_B: 3.45,
};

const VAT_RATE = 0.15;
export const SERVICE_CHARGE_PER_SEAT_MINOR = 2000; // BDT 20.00 per seat in minor units (paisa)
const MIN_DOMESTIC_DEDUCTION_MINOR = 4000; // BDT 40.00

/**
 * Formats integer minor units (e.g. paisa) into readable currency string.
 */
export function formatMoney(minor: number, currency = "BDT"): string {
  const major = (minor / 100).toFixed(2);
  return `${currency} ${major}`;
}

/**
 * Calculates itemized fare including extra-coach surcharge, 15% VAT, and per-seat service charge.
 * Complexity: O(1) time and space.
 */
export function calculateFareQuote(params: {
  distanceKm: number;
  baseRatePerKmMinor: number;
  seatClassCode: SeatClassCode;
  seatCount: number;
  isExtraCoach?: boolean;
  currency?: string;
}): FareQuote {
  const {
    distanceKm,
    baseRatePerKmMinor,
    seatClassCode,
    seatCount,
    isExtraCoach = false,
    currency = "BDT",
  } = params;

  if (distanceKm <= 0) throw new Error("Distance must be positive.");
  if (seatCount < 1 || seatCount > 4) throw new Error("Seat count must be between 1 and 4.");

  const multiplier = CLASS_RATE_MULTIPLIER[seatClassCode];
  const rawUnit = Math.round((distanceKm * baseRatePerKmMinor * multiplier) / 500) * 500;
  const unitBaseMinor = Math.max(4500, rawUnit);
  const baseFareMinor = unitBaseMinor * seatCount;

  let surchargeRate = 0;
  if (isExtraCoach) {
    surchargeRate =
      seatClassCode === "SHOVAN" || seatClassCode === "SHULOV" || seatClassCode === "S_CHAIR"
        ? 0.2
        : 0.3;
  }

  const surchargeMinor = Math.round(baseFareMinor * surchargeRate);
  const taxableMinor = baseFareMinor + surchargeMinor;
  const vatMinor = Math.round(taxableMinor * VAT_RATE);
  const serviceChargeMinor = SERVICE_CHARGE_PER_SEAT_MINOR * seatCount;
  const totalMinor = taxableMinor + vatMinor + serviceChargeMinor;

  return {
    seatCount,
    unitBaseMinor,
    baseFareMinor,
    surchargeMinor,
    vatMinor,
    serviceChargeMinor,
    totalMinor,
    currency,
  };
}

/**
 * Computes time-tiered refund deduction according to carrier refund rules.
 * Service charges are always non-refundable; printed counter tickets & peak bookings are rejected.
 * Complexity: O(1) time and space.
 */
export function calculateRefundQuote(params: {
  baseFareMinor: number;
  surchargeMinor?: number;
  vatMinor: number;
  serviceChargeMinor: number;
  seatCount: number;
  seatClassCode: SeatClassCode;
  hoursBeforeDeparture: number;
  isCounterPrinted: boolean;
  isRefundable: boolean;
  isInternational?: boolean;
  currency?: string;
}): RefundQuote {
  const {
    baseFareMinor,
    surchargeMinor = 0,
    vatMinor,
    serviceChargeMinor,
    seatCount,
    seatClassCode,
    hoursBeforeDeparture,
    isCounterPrinted,
    isRefundable,
    isInternational = false,
    currency = "BDT",
  } = params;

  const ticketFareMinor = baseFareMinor + surchargeMinor + vatMinor;

  if (!isRefundable) {
    return {
      eligible: false,
      reason: "Peak-window / holiday tickets are non-refundable.",
      hoursBeforeDeparture,
      deductionPct: 100,
      deductionMinor: ticketFareMinor,
      refundMinor: 0,
      serviceChargeWithheldMinor: serviceChargeMinor,
      currency,
    };
  }

  if (isCounterPrinted) {
    return {
      eligible: false,
      reason:
        "This ticket was printed at a station counter and can only be refunded at the originating station counter.",
      hoursBeforeDeparture,
      deductionPct: 100,
      deductionMinor: ticketFareMinor,
      refundMinor: 0,
      serviceChargeWithheldMinor: serviceChargeMinor,
      currency,
    };
  }

  if (isInternational) {
    if (hoursBeforeDeparture < 72) {
      return {
        eligible: false,
        reason: "No online refund is permitted within 72 hours of international departure.",
        hoursBeforeDeparture,
        deductionPct: 100,
        deductionMinor: ticketFareMinor,
        refundMinor: 0,
        serviceChargeWithheldMinor: serviceChargeMinor,
        currency,
      };
    }

    let deductionMinor = 0;
    let deductionPct = 0;
    if (hoursBeforeDeparture >= 120) {
      const flatPerSeat =
        seatClassCode.startsWith("AC") || seatClassCode === "SNIGDHA"
          ? 4000
          : seatClassCode.startsWith("F_")
          ? 2000
          : 1500;
      deductionMinor = Math.min(ticketFareMinor, flatPerSeat * seatCount);
    } else if (hoursBeforeDeparture >= 96) {
      deductionPct = 50;
      deductionMinor = Math.round(ticketFareMinor * 0.5);
    } else {
      deductionPct = 75;
      deductionMinor = Math.round(ticketFareMinor * 0.75);
    }

    return {
      eligible: true,
      hoursBeforeDeparture,
      deductionPct,
      deductionMinor,
      refundMinor: Math.max(0, ticketFareMinor - deductionMinor),
      serviceChargeWithheldMinor: serviceChargeMinor,
      currency,
    };
  }

  // Domestic ticket tiers
  if (hoursBeforeDeparture < 6) {
    return {
      eligible: false,
      reason: "No refund is available less than 6 hours before departure.",
      hoursBeforeDeparture,
      deductionPct: 100,
      deductionMinor: ticketFareMinor,
      refundMinor: 0,
      serviceChargeWithheldMinor: serviceChargeMinor,
      currency,
    };
  }

  let deductionPct = 10;
  if (hoursBeforeDeparture < 12) {
    deductionPct = 75;
  } else if (hoursBeforeDeparture < 24) {
    deductionPct = 50;
  } else if (hoursBeforeDeparture < 48) {
    deductionPct = 25;
  }

  const rawDeduction = Math.max(
    MIN_DOMESTIC_DEDUCTION_MINOR * seatCount,
    Math.round(ticketFareMinor * (deductionPct / 100))
  );
  const deductionMinor = Math.min(ticketFareMinor, rawDeduction);

  return {
    eligible: true,
    hoursBeforeDeparture,
    deductionPct,
    deductionMinor,
    refundMinor: Math.max(0, ticketFareMinor - deductionMinor),
    serviceChargeWithheldMinor: serviceChargeMinor,
    currency,
  };
}

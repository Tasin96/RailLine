import { describe, expect, it } from "vitest";
import {
  isDateWithinAdvanceWindow,
  segmentsOverlap,
  validateDailyBookingQuota,
} from "@/domain/bookingRules";
import { generateTicketPdfBytes } from "@/domain/pdfTicket";
import { calculateFareQuote, calculateRefundQuote } from "@/domain/pricing";

describe("segment & advance window rules", () => {
  it("allows adjacent non-overlapping legs and catches overlapping legs", () => {
    expect(segmentsOverlap(0, 1, 1, 3)).toBe(false);
    expect(segmentsOverlap(1, 2, 0, 1)).toBe(false);
    expect(segmentsOverlap(0, 2, 1, 3)).toBe(true);
    expect(segmentsOverlap(1, 3, 0, 2)).toBe(true);
    expect(() => segmentsOverlap(2, 2, 0, 1)).toThrow();
  });

  it("enforces today..+10d advance booking window in operator TZ", () => {
    const nowUtc = new Date("2026-12-16T18:30:00Z"); // 2026-12-17 00:30 in UTC+6
    expect(isDateWithinAdvanceWindow("2026-12-16", nowUtc)).toBe(false);
    expect(isDateWithinAdvanceWindow("2026-12-17", nowUtc)).toBe(true);
    expect(isDateWithinAdvanceWindow("2026-12-27", nowUtc)).toBe(true);
    expect(isDateWithinAdvanceWindow("2026-12-28", nowUtc)).toBe(false);
    expect(isDateWithinAdvanceWindow("invalid-date", nowUtc)).toBe(false);
  });
});

describe("fare & refund calculations", () => {
  it("computes VAT, extra coach surcharges, and non-refundable service fees", () => {
    const standard = calculateFareQuote({
      distanceKm: 200,
      baseRatePerKmMinor: 180,
      seatClassCode: "SNIGDHA",
      seatCount: 2,
      isExtraCoach: false,
    });
    expect(standard.surchargeMinor).toBe(0);
    expect(standard.serviceChargeMinor).toBe(4000);
    expect(standard.vatMinor).toBe(Math.round(standard.baseFareMinor * 0.15));
    expect(standard.totalMinor).toBe(
      standard.baseFareMinor + standard.vatMinor + standard.serviceChargeMinor
    );

    const extraSnigdha = calculateFareQuote({
      distanceKm: 200,
      baseRatePerKmMinor: 180,
      seatClassCode: "SNIGDHA",
      seatCount: 1,
      isExtraCoach: true,
    });
    expect(extraSnigdha.surchargeMinor).toBe(Math.round(extraSnigdha.baseFareMinor * 0.3));

    const extraShovan = calculateFareQuote({
      distanceKm: 200,
      baseRatePerKmMinor: 180,
      seatClassCode: "SHOVAN",
      seatCount: 1,
      isExtraCoach: true,
    });
    expect(extraShovan.surchargeMinor).toBe(Math.round(extraShovan.baseFareMinor * 0.2));
  });

  it("enforces domestic and international refund slabs plus printed/peak guards", () => {
    const base = {
      baseFareMinor: 100000,
      vatMinor: 15000,
      serviceChargeMinor: 2000,
      seatCount: 1,
      seatClassCode: "SNIGDHA" as const,
    };

    const gt48 = calculateRefundQuote({
      ...base,
      hoursBeforeDeparture: 60,
      isCounterPrinted: false,
      isRefundable: true,
    });
    expect(gt48.eligible).toBe(true);
    expect(gt48.deductionMinor).toBe(11500);
    expect(gt48.refundMinor).toBe(103500);

    const h30 = calculateRefundQuote({
      ...base,
      hoursBeforeDeparture: 30,
      isCounterPrinted: false,
      isRefundable: true,
    });
    expect(h30.deductionPct).toBe(25);

    const h5 = calculateRefundQuote({
      ...base,
      hoursBeforeDeparture: 5,
      isCounterPrinted: false,
      isRefundable: true,
    });
    expect(h5.eligible).toBe(false);

    const printed = calculateRefundQuote({
      ...base,
      hoursBeforeDeparture: 72,
      isCounterPrinted: true,
      isRefundable: true,
    });
    expect(printed.eligible).toBe(false);

    const peak = calculateRefundQuote({
      ...base,
      hoursBeforeDeparture: 72,
      isCounterPrinted: false,
      isRefundable: false,
    });
    expect(peak.eligible).toBe(false);

    const intl = calculateRefundQuote({
      ...base,
      hoursBeforeDeparture: 130,
      isCounterPrinted: false,
      isRefundable: true,
      isInternational: true,
    });
    expect(intl.eligible).toBe(true);
    expect(intl.deductionMinor).toBe(4000);
  });
});

describe("daily & peak quota limits", () => {
  it("allows second booking only on different train, origin, and destination", () => {
    const existing = [
      {
        trainId: "tr-701",
        fromStationId: "st-mc",
        toStationId: "st-hb",
        seatCount: 4,
        status: "issued" as const,
      },
    ];

    expect(
      validateDailyBookingQuota(existing, {
        seatCount: 4,
        trainId: "tr-705",
        fromStationId: "st-aj",
        toStationId: "st-hc",
        isPeakWindow: false,
      })
    ).toEqual({ ok: true });

    expect(
      validateDailyBookingQuota(existing, {
        seatCount: 2,
        trainId: "tr-701",
        fromStationId: "st-aj",
        toStationId: "st-hc",
        isPeakWindow: false,
      }).ok
    ).toBe(false);

    expect(
      validateDailyBookingQuota(existing, {
        seatCount: 2,
        trainId: "tr-705",
        fromStationId: "st-mc",
        toStationId: "st-hc",
        isPeakWindow: false,
      }).ok
    ).toBe(false);

    expect(
      validateDailyBookingQuota(existing, {
        seatCount: 2,
        trainId: "tr-705",
        fromStationId: "st-aj",
        toStationId: "st-hc",
        isPeakWindow: true,
      }).ok
    ).toBe(false);
  });
});

describe("PDF ticket generator", () => {
  it("produces a valid PDF 1.4 byte stream containing PNR and passenger", () => {
    const bytes = generateTicketPdfBytes({
      pnr: "RL999888",
      status: "issued",
      trainName: "METRO EXPRESS",
      trainNumber: "701",
      journeyDate: "2026-12-20",
      departureTime: "07:00 AM",
      fromStation: "Metro Central",
      toStation: "Harbor Bay",
      boardingStation: "Metro Central",
      seatClass: "SNIGDHA",
      baseFareMinor: 100000,
      vatMinor: 15000,
      serviceChargeMinor: 2000,
      totalMinor: 117000,
      currency: "BDT",
      issuedAt: "2026-12-16T15:00:00Z",
      passengers: [
        { fullName: "Amina Rahman", passengerType: "adult", coachCode: "KA", seatLabel: "KA-5" },
      ],
    });
    const text = Buffer.from(bytes).toString("utf8");
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(text).toContain("RL999888");
    expect(text).toContain("Amina Rahman");
  });
});

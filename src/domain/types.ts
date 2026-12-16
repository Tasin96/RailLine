export const SEAT_CLASS_CODES = [
  "AC_B",
  "AC_S",
  "SNIGDHA",
  "F_BERTH",
  "F_SEAT",
  "F_CHAIR",
  "S_CHAIR",
  "SHOVAN",
  "SHULOV",
  "AC_CHAIR",
] as const;

export type SeatClassCode = (typeof SEAT_CLASS_CODES)[number];

export type IdType = "nid" | "birth_cert" | "foreign_passport";
export type PassengerType = "adult" | "minor";
export type BookingStatus = "pending_payment" | "issued" | "cancelled" | "refunded" | "failed";
export type PaymentProvider =
  | "bkash"
  | "nagad"
  | "rocket"
  | "upay"
  | "tap"
  | "visa"
  | "mastercard"
  | "amex"
  | "nexus";

export interface FareQuote {
  seatCount: number;
  unitBaseMinor: number;
  baseFareMinor: number;
  surchargeMinor: number;
  vatMinor: number;
  serviceChargeMinor: number;
  totalMinor: number;
  currency: string;
}

export interface RefundQuote {
  eligible: boolean;
  reason?: string;
  hoursBeforeDeparture: number;
  deductionPct: number;
  deductionMinor: number;
  refundMinor: number;
  serviceChargeWithheldMinor: number;
  currency: string;
}

export interface QuotaCandidate {
  seatCount: number;
  trainId: string;
  fromStationId: string;
  toStationId: string;
  isPeakWindow: boolean;
}

export interface ExistingDayBooking {
  trainId: string;
  fromStationId: string;
  toStationId: string;
  seatCount: number;
  status: BookingStatus;
}

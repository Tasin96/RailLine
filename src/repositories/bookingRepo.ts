import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { getAppDb } from "@/db";
import {
  isDateWithinAdvanceWindow,
  MAX_SEATS_PER_TRANSACTION,
  SEAT_HOLD_DURATION_SECONDS,
  validateDailyBookingQuota,
} from "@/domain/bookingRules";
import { calculateFareQuote, calculateRefundQuote } from "@/domain/pricing";
import type {
  BookingStatus,
  ExistingDayBooking,
  FareQuote,
  PassengerType,
  PaymentProvider,
  RefundQuote,
  SeatClassCode,
} from "@/domain/types";

export class DomainConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DomainConflictError";
  }
}

export class DomainValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DomainValidationError";
  }
}

export class DomainForbiddenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DomainForbiddenError";
  }
}

function purgeExpiredSeatHolds(db: DatabaseSync): void {
  const nowIso = new Date().toISOString();
  const pendingCutoffIso = new Date(Date.now() - 15 * 60 * 1000).toISOString();

  db.prepare(
    `DELETE FROM seat_segment_locks
     WHERE hold_id IN (SELECT id FROM seat_holds WHERE status = 'active' AND expires_at <= ?)`
  ).run(nowIso);
  db.prepare(
    `UPDATE seat_holds SET status = 'expired' WHERE status = 'active' AND expires_at <= ?`
  ).run(nowIso);

  // Release abandoned unpaid checkouts after 15 minutes
  db.prepare(
    `DELETE FROM seat_segment_locks
     WHERE booking_id IN (SELECT id FROM bookings WHERE status = 'pending_payment' AND created_at <= ?)`
  ).run(pendingCutoffIso);
  db.prepare(
    `UPDATE bookings SET status = 'failed', updated_at = ? WHERE status = 'pending_payment' AND created_at <= ?`
  ).run(nowIso, pendingCutoffIso);
}

function generatePnr(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 6; i++) {
    suffix += chars[crypto.randomInt(0, chars.length)];
  }
  return `RL${suffix}`;
}

export interface SearchTripClassAvailability {
  seatClassCode: SeatClassCode;
  displayName: string;
  totalSeats: number;
  availableSeats: number;
  hasExtraCoach: boolean;
  fareQuote: FareQuote;
}

export interface SearchTripResult {
  tripId: string;
  trainId: string;
  trainNumber: string;
  trainName: string;
  journeyDate: string;
  departureAt: string;
  departureClock: string;
  arrivalClock: string;
  durationMins: number;
  distanceKm: number;
  isPeakWindow: boolean;
  isInternational: boolean;
  fromStation: { id: string; name: string; code: string; stopOrder: number };
  toStation: { id: string; name: string; code: string; stopOrder: number };
  classes: SearchTripClassAvailability[];
}

function formatClockMinutes(baseClock: string, deltaMins: number): string {
  const [hh = 0, mm = 0] = baseClock.split(":").map(Number);
  const total = ((hh * 60 + mm + deltaMins) % 1440 + 1440) % 1440;
  const h24 = Math.floor(total / 60);
  const m = total % 60;
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${period}`;
}

export function searchTrips(params: {
  fromStationIdOrName: string;
  toStationIdOrName: string;
  journeyDate: string;
  seatClassCode?: string;
}): SearchTripResult[] {
  if (!isDateWithinAdvanceWindow(params.journeyDate)) {
    throw new DomainValidationError(
      "Journey date must be between today and 10 days ahead."
    );
  }

  const db = getAppDb();
  purgeExpiredSeatHolds(db);

  const findStation = db.prepare(
    "SELECT id, code, name FROM stations WHERE id = ? OR LOWER(name) = LOWER(?) OR LOWER(code) = LOWER(?) LIMIT 1"
  );
  const fromSt = findStation.get(
    params.fromStationIdOrName,
    params.fromStationIdOrName,
    params.fromStationIdOrName
  ) as { id: string; code: string; name: string } | undefined;
  const toSt = findStation.get(
    params.toStationIdOrName,
    params.toStationIdOrName,
    params.toStationIdOrName
  ) as { id: string; code: string; name: string } | undefined;

  if (!fromSt || !toSt) {
    throw new DomainValidationError("Selected origin or destination station was not found.");
  }
  if (fromSt.id === toSt.id) {
    throw new DomainValidationError("Origin and destination stations must be different.");
  }

  const tripRows = db
    .prepare(
      `SELECT ti.id AS trip_id, ti.train_id, ti.journey_date, ti.departure_at,
              ti.is_peak_window, ti.base_rate_per_km_minor,
              tr.train_number, tr.name AS train_name, tr.is_international,
              fs.stop_order AS from_order, fs.departure_offset_mins AS from_dep_off, fs.distance_km AS from_km,
              ts.stop_order AS to_order, ts.arrival_offset_mins AS to_arr_off, ts.distance_km AS to_km,
              orig.departure_clock AS origin_clock
       FROM trip_instances ti
       JOIN trains tr ON tr.id = ti.train_id
       JOIN train_stops fs ON fs.train_id = tr.id AND fs.station_id = ?
       JOIN train_stops ts ON ts.train_id = tr.id AND ts.station_id = ?
       JOIN train_stops orig ON orig.train_id = tr.id AND orig.stop_order = 0
       WHERE ti.journey_date = ? AND ti.status = 'scheduled' AND fs.stop_order < ts.stop_order
       ORDER BY ti.departure_at ASC`
    )
    .all(fromSt.id, toSt.id, params.journeyDate) as Array<{
    trip_id: string;
    train_id: string;
    journey_date: string;
    departure_at: string;
    is_peak_window: number;
    base_rate_per_km_minor: number;
    train_number: string;
    train_name: string;
    is_international: number;
    from_order: number;
    from_dep_off: number | null;
    from_km: number;
    to_order: number;
    to_arr_off: number | null;
    to_km: number;
    origin_clock: string;
  }>;

  const results: SearchTripResult[] = [];

  for (const row of tripRows) {
    const distanceKm = Math.max(10, row.to_km - row.from_km);
    const depOff = row.from_dep_off ?? 0;
    const arrOff = row.to_arr_off ?? depOff + 60;
    const durationMins = Math.max(15, arrOff - depOff);

    // Compute per-class totals & occupied seats over [from_order, to_order) in O(coaches + locks)
    const classStats = db
      .prepare(
        `SELECT sc.code, sc.display_name,
                COUNT(DISTINCT s.id) AS total_seats,
                MAX(c.is_extra_coach) AS has_extra,
                COUNT(DISTINCT CASE WHEN ssl.id IS NOT NULL THEN s.id END) AS occupied_seats
         FROM coaches c
         JOIN seat_classes sc ON sc.code = c.seat_class_code
         JOIN seats s ON s.coach_id = c.id
         LEFT JOIN seat_segment_locks ssl
           ON ssl.trip_instance_id = ?
          AND ssl.seat_id = s.id
          AND ssl.segment_index >= ?
          AND ssl.segment_index < ?
         WHERE c.train_id = ?
         GROUP BY sc.code, sc.display_name, sc.sort_order
         ORDER BY sc.sort_order ASC`
      )
      .all(row.trip_id, row.from_order, row.to_order, row.train_id) as Array<{
      code: SeatClassCode;
      display_name: string;
      total_seats: number;
      has_extra: number;
      occupied_seats: number;
    }>;

    const classes: SearchTripClassAvailability[] = classStats.map((cs) => ({
      seatClassCode: cs.code,
      displayName: cs.display_name,
      totalSeats: cs.total_seats,
      availableSeats: Math.max(0, cs.total_seats - cs.occupied_seats),
      hasExtraCoach: Boolean(cs.has_extra),
      fareQuote: calculateFareQuote({
        distanceKm,
        baseRatePerKmMinor: row.base_rate_per_km_minor,
        seatClassCode: cs.code,
        seatCount: 1,
        isExtraCoach: false,
      }),
    }));

    // Sort requested class first if provided
    if (params.seatClassCode) {
      classes.sort((a, b) => {
        if (a.seatClassCode === params.seatClassCode) return -1;
        if (b.seatClassCode === params.seatClassCode) return 1;
        return 0;
      });
    }

    results.push({
      tripId: row.trip_id,
      trainId: row.train_id,
      trainNumber: row.train_number,
      trainName: row.train_name,
      journeyDate: row.journey_date,
      departureAt: row.departure_at,
      departureClock: formatClockMinutes(row.origin_clock, depOff),
      arrivalClock: formatClockMinutes(row.origin_clock, arrOff),
      durationMins,
      distanceKm,
      isPeakWindow: Boolean(row.is_peak_window),
      isInternational: Boolean(row.is_international),
      fromStation: { id: fromSt.id, name: fromSt.name, code: fromSt.code, stopOrder: row.from_order },
      toStation: { id: toSt.id, name: toSt.name, code: toSt.code, stopOrder: row.to_order },
      classes,
    });
  }

  return results;
}

export function getTripSeatMap(params: {
  tripId: string;
  fromStationId: string;
  toStationId: string;
  seatClassCode: SeatClassCode;
  currentUserId: string;
}) {
  const db = getAppDb();
  purgeExpiredSeatHolds(db);

  const trip = db
    .prepare(
      `SELECT ti.id, ti.train_id, ti.journey_date, ti.departure_at, ti.is_peak_window, ti.base_rate_per_km_minor,
              tr.train_number, tr.name AS train_name, tr.is_international,
              fs.stop_order AS from_order, fs.distance_km AS from_km, fs.departure_offset_mins AS from_dep,
              ts.stop_order AS to_order, ts.distance_km AS to_km, ts.arrival_offset_mins AS to_arr,
              orig.departure_clock AS origin_clock,
              fst.name AS from_name, tst.name AS to_name
       FROM trip_instances ti
       JOIN trains tr ON tr.id = ti.train_id
       JOIN train_stops fs ON fs.train_id = tr.id AND fs.station_id = ?
       JOIN train_stops ts ON ts.train_id = tr.id AND ts.station_id = ?
       JOIN train_stops orig ON orig.train_id = tr.id AND orig.stop_order = 0
       JOIN stations fst ON fst.id = fs.station_id
       JOIN stations tst ON tst.id = ts.station_id
       WHERE ti.id = ? AND fs.stop_order < ts.stop_order`
    )
    .get(params.fromStationId, params.toStationId, params.tripId) as
    | {
        id: string;
        train_id: string;
        journey_date: string;
        departure_at: string;
        is_peak_window: number;
        base_rate_per_km_minor: number;
        train_number: string;
        train_name: string;
        is_international: number;
        from_order: number;
        from_km: number;
        from_dep: number | null;
        to_order: number;
        to_km: number;
        to_arr: number | null;
        origin_clock: string;
        from_name: string;
        to_name: string;
      }
    | undefined;

  if (!trip) {
    throw new DomainValidationError("Trip or station segment not found.");
  }

  // Boarding options between [from_order, to_order)
  const boardingStationRows = db
    .prepare(
      `SELECT s.id, s.name, s.code, ts.stop_order
       FROM train_stops ts
       JOIN stations s ON s.id = ts.station_id
       WHERE ts.train_id = ? AND ts.stop_order >= ? AND ts.stop_order < ?
       ORDER BY ts.stop_order ASC`
    )
    .all(trip.train_id, trip.from_order, trip.to_order) as Array<{
    id: string;
    name: string;
    code: string;
    stop_order: number;
  }>;
  const boardingStations = boardingStationRows.map((b) => ({
    id: b.id,
    name: b.name,
    code: b.code,
    stopOrder: b.stop_order,
  }));

  const activeHold = db
    .prepare(
      `SELECT id, seat_ids_json, expires_at, seat_class_code
       FROM seat_holds
       WHERE user_id = ? AND trip_instance_id = ? AND status = 'active' AND expires_at > ?
       ORDER BY created_at DESC LIMIT 1`
    )
    .get(params.currentUserId, trip.id, new Date().toISOString()) as
    | { id: string; seat_ids_json: string; expires_at: string; seat_class_code: string }
    | undefined;

  const myHeldSeatIds = new Set<string>(
    activeHold ? (JSON.parse(activeHold.seat_ids_json) as string[]) : []
  );

  const coachesRows = db
    .prepare(
      `SELECT id, coach_code, seat_class_code, layout_type, is_extra_coach
       FROM coaches
       WHERE train_id = ? AND seat_class_code = ?
       ORDER BY sort_order ASC`
    )
    .all(trip.train_id, params.seatClassCode) as Array<{
    id: string;
    coach_code: string;
    seat_class_code: string;
    layout_type: "2x2" | "2x3" | "cabin_4" | "cabin_2";
    is_extra_coach: number;
  }>;

  const lockedRows = db
    .prepare(
      `SELECT DISTINCT seat_id, hold_id
       FROM seat_segment_locks
       WHERE trip_instance_id = ? AND segment_index >= ? AND segment_index < ?`
    )
    .all(trip.id, trip.from_order, trip.to_order) as Array<{
    seat_id: string;
    hold_id: string | null;
  }>;

  const lockedSeatSet = new Set(lockedRows.map((l) => l.seat_id));

  const coaches = coachesRows.map((c) => {
    const seats = db
      .prepare(
        "SELECT id, seat_number, row_index, col_index, berth_level FROM seats WHERE coach_id = ? ORDER BY row_index, col_index"
      )
      .all(c.id) as Array<{
      id: string;
      seat_number: string;
      row_index: number;
      col_index: number;
      berth_level: string | null;
    }>;

    const mapped = seats.map((s) => {
      const heldByMe = myHeldSeatIds.has(s.id);
      const isOccupied = !heldByMe && lockedSeatSet.has(s.id);
      return {
        seatId: s.id,
        seatNumber: s.seat_number,
        rowIndex: s.row_index,
        colIndex: s.col_index,
        berthLevel: s.berth_level,
        state: heldByMe ? ("selected" as const) : isOccupied ? ("occupied" as const) : ("available" as const),
      };
    });

    return {
      coachId: c.id,
      coachCode: c.coach_code,
      seatClassCode: c.seat_class_code,
      layoutType: c.layout_type,
      isExtraCoach: Boolean(c.is_extra_coach),
      availableCount: mapped.filter((m) => m.state === "available").length,
      seats: mapped,
    };
  });

  const availableClasses = db
    .prepare(
      `SELECT DISTINCT sc.code, sc.display_name
       FROM coaches c JOIN seat_classes sc ON sc.code = c.seat_class_code
       WHERE c.train_id = ? ORDER BY sc.sort_order ASC`
    )
    .all(trip.train_id) as Array<{ code: SeatClassCode; display_name: string }>;

  const distanceKm = Math.max(10, trip.to_km - trip.from_km);

  return {
    trip: {
      tripId: trip.id,
      trainId: trip.train_id,
      trainNumber: trip.train_number,
      trainName: trip.train_name,
      journeyDate: trip.journey_date,
      departureClock: formatClockMinutes(trip.origin_clock, trip.from_dep ?? 0),
      arrivalClock: formatClockMinutes(trip.origin_clock, trip.to_arr ?? 60),
      fromStationId: params.fromStationId,
      fromStationName: trip.from_name,
      toStationId: params.toStationId,
      toStationName: trip.to_name,
      distanceKm,
      baseRatePerKmMinor: trip.base_rate_per_km_minor,
      isPeakWindow: Boolean(trip.is_peak_window),
    },
    availableClasses: availableClasses.map((c) => ({ code: c.code, displayName: c.display_name })),
    boardingStations,
    coaches,
    activeHold: activeHold
      ? {
          holdId: activeHold.id,
          expiresAt: activeHold.expires_at,
          seatIds: Array.from(myHeldSeatIds),
          seatClassCode: activeHold.seat_class_code,
        }
      : null,
  };
}

function getUserDayBookings(
  db: DatabaseSync,
  userId: string,
  journeyDate: string
): ExistingDayBooking[] {
  const rows = db
    .prepare(
      `SELECT ti.train_id, b.from_station_id, b.to_station_id, b.seat_count, b.status
       FROM bookings b
       JOIN trip_instances ti ON ti.id = b.trip_instance_id
       WHERE b.user_id = ? AND ti.journey_date = ? AND b.status IN ('issued', 'pending_payment')`
    )
    .all(userId, journeyDate) as Array<{
    train_id: string;
    from_station_id: string;
    to_station_id: string;
    seat_count: number;
    status: BookingStatus;
  }>;

  return rows.map((r) => ({
    trainId: r.train_id,
    fromStationId: r.from_station_id,
    toStationId: r.to_station_id,
    seatCount: r.seat_count,
    status: r.status,
  }));
}

export function createSeatHold(params: {
  userId: string;
  tripId: string;
  fromStationId: string;
  toStationId: string;
  seatIds: string[];
}) {
  const uniqueSeatIds = Array.from(new Set(params.seatIds));
  if (uniqueSeatIds.length < 1 || uniqueSeatIds.length > MAX_SEATS_PER_TRANSACTION) {
    throw new DomainValidationError(
      `Select between 1 and ${MAX_SEATS_PER_TRANSACTION} seats.`
    );
  }

  const db = getAppDb();
  db.exec("BEGIN IMMEDIATE");
  try {
    purgeExpiredSeatHolds(db);

    const trip = db
      .prepare(
        `SELECT ti.id, ti.train_id, ti.journey_date, ti.is_peak_window, ti.base_rate_per_km_minor,
                fs.stop_order AS from_order, fs.distance_km AS from_km,
                ts.stop_order AS to_order, ts.distance_km AS to_km
         FROM trip_instances ti
         JOIN train_stops fs ON fs.train_id = ti.train_id AND fs.station_id = ?
         JOIN train_stops ts ON ts.train_id = ti.train_id AND ts.station_id = ?
         WHERE ti.id = ? AND ti.status = 'scheduled' AND fs.stop_order < ts.stop_order`
      )
      .get(params.fromStationId, params.toStationId, params.tripId) as
      | {
          id: string;
          train_id: string;
          journey_date: string;
          is_peak_window: number;
          base_rate_per_km_minor: number;
          from_order: number;
          from_km: number;
          to_order: number;
          to_km: number;
        }
      | undefined;

    if (!trip) {
      throw new DomainValidationError("Invalid trip or route segment.");
    }

    // Check daily quota before placing lock
    const dayBookings = getUserDayBookings(db, params.userId, trip.journey_date);
    const quota = validateDailyBookingQuota(dayBookings, {
      seatCount: uniqueSeatIds.length,
      trainId: trip.train_id,
      fromStationId: params.fromStationId,
      toStationId: params.toStationId,
      isPeakWindow: Boolean(trip.is_peak_window),
    });
    if (!quota.ok) {
      throw new DomainValidationError(quota.error);
    }

    // Release any previous active hold held by this user
    db.prepare(
      "DELETE FROM seat_segment_locks WHERE hold_id IN (SELECT id FROM seat_holds WHERE user_id = ? AND status = 'active')"
    ).run(params.userId);
    db.prepare(
      "UPDATE seat_holds SET status = 'released' WHERE user_id = ? AND status = 'active'"
    ).run(params.userId);

    // Verify all requested seats belong to this train & determine class / extra coach
    const placeholders = uniqueSeatIds.map(() => "?").join(",");
    const seatDetails = db
      .prepare(
        `SELECT s.id AS seat_id, s.seat_number, c.coach_code, c.seat_class_code, c.is_extra_coach
         FROM seats s
         JOIN coaches c ON c.id = s.coach_id
         WHERE c.train_id = ? AND s.id IN (${placeholders})`
      )
      .all(trip.train_id, ...uniqueSeatIds) as Array<{
      seat_id: string;
      seat_number: string;
      coach_code: string;
      seat_class_code: SeatClassCode;
      is_extra_coach: number;
    }>;

    if (seatDetails.length !== uniqueSeatIds.length) {
      throw new DomainValidationError("One or more selected seats do not belong to this train.");
    }

    const classSet = new Set(seatDetails.map((s) => s.seat_class_code));
    const firstSeat = seatDetails[0];
    if (!firstSeat || classSet.size !== 1) {
      throw new DomainValidationError("All seats in one booking must share the same travel class.");
    }

    const seatClassCode = firstSeat.seat_class_code;
    const hasExtraCoach = seatDetails.some((s) => s.is_extra_coach === 1);

    const holdId = crypto.randomUUID();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + SEAT_HOLD_DURATION_SECONDS * 1000).toISOString();

    db.prepare(
      `INSERT INTO seat_holds (
        id, user_id, trip_instance_id, from_station_id, to_station_id,
        from_stop_order, to_stop_order, seat_class_code, seat_ids_json,
        is_extra_coach, expires_at, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`
    ).run(
      holdId,
      params.userId,
      trip.id,
      params.fromStationId,
      params.toStationId,
      trip.from_order,
      trip.to_order,
      seatClassCode,
      JSON.stringify(uniqueSeatIds),
      hasExtraCoach ? 1 : 0,
      expiresAt,
      now.toISOString()
    );

    const insertLock = db.prepare(
      "INSERT INTO seat_segment_locks (id, trip_instance_id, seat_id, segment_index, hold_id, expires_at) VALUES (?, ?, ?, ?, ?, ?)"
    );

    for (const seatId of uniqueSeatIds) {
      for (let seg = trip.from_order; seg < trip.to_order; seg++) {
        try {
          insertLock.run(crypto.randomUUID(), trip.id, seatId, seg, holdId, expiresAt);
        } catch {
          throw new DomainConflictError(
            "One or more selected seats were just reserved by another traveler. Please choose different seats."
          );
        }
      }
    }

    const distanceKm = Math.max(10, trip.to_km - trip.from_km);
    const quote = calculateFareQuote({
      distanceKm,
      baseRatePerKmMinor: trip.base_rate_per_km_minor,
      seatClassCode,
      seatCount: uniqueSeatIds.length,
      isExtraCoach: hasExtraCoach,
    });

    db.exec("COMMIT");

    return {
      holdId,
      expiresAt,
      quote,
      seats: seatDetails.map((s) => ({
        seatId: s.seat_id,
        seatNumber: s.seat_number,
        coachCode: s.coach_code,
        seatClassCode: s.seat_class_code,
        isExtraCoach: Boolean(s.is_extra_coach),
      })),
    };
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function releaseSeatHold(holdId: string, userId: string): void {
  const db = getAppDb();
  const hold = db
    .prepare("SELECT id, user_id FROM seat_holds WHERE id = ?")
    .get(holdId) as { id: string; user_id: string } | undefined;

  if (!hold) return;
  if (hold.user_id !== userId) {
    throw new DomainForbiddenError("You cannot release another user's seat hold.");
  }

  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare("DELETE FROM seat_segment_locks WHERE hold_id = ?").run(holdId);
    db.prepare("UPDATE seat_holds SET status = 'released' WHERE id = ?").run(holdId);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function getActiveHoldForBooking(holdId: string, userId: string) {
  const db = getAppDb();
  purgeExpiredSeatHolds(db);

  const hold = db
    .prepare(
      `SELECT sh.*, ti.train_id, ti.journey_date, ti.is_peak_window, ti.base_rate_per_km_minor,
              fs.distance_km AS from_km, ts.distance_km AS to_km
       FROM seat_holds sh
       JOIN trip_instances ti ON ti.id = sh.trip_instance_id
       JOIN train_stops fs ON fs.train_id = ti.train_id AND fs.station_id = sh.from_station_id
       JOIN train_stops ts ON ts.train_id = ti.train_id AND ts.station_id = sh.to_station_id
       WHERE sh.id = ?`
    )
    .get(holdId) as
    | {
        id: string;
        user_id: string;
        trip_instance_id: string;
        from_station_id: string;
        to_station_id: string;
        from_stop_order: number;
        to_stop_order: number;
        seat_class_code: SeatClassCode;
        seat_ids_json: string;
        is_extra_coach: number;
        expires_at: string;
        status: string;
        train_id: string;
        journey_date: string;
        is_peak_window: number;
        base_rate_per_km_minor: number;
        from_km: number;
        to_km: number;
      }
    | undefined;

  if (!hold) {
    throw new DomainValidationError("Seat hold not found.");
  }
  if (hold.user_id !== userId) {
    throw new DomainForbiddenError("This seat hold belongs to another user.");
  }
  if (hold.status !== "active" || Date.parse(hold.expires_at) <= Date.now()) {
    throw new DomainValidationError("Your seat hold has expired. Please re-select your seats.");
  }
  return hold;
}

export function createPendingBookingFromHold(params: {
  holdId: string;
  userId: string;
  boardingStationId: string;
  passengers: Array<{ fullName: string; passengerType: PassengerType }>;
}) {
  const db = getAppDb();
  db.exec("BEGIN IMMEDIATE");
  try {
    purgeExpiredSeatHolds(db);

    const hold = db
      .prepare(
        `SELECT sh.*, ti.train_id, ti.journey_date, ti.is_peak_window, ti.base_rate_per_km_minor,
                fs.distance_km AS from_km, ts.distance_km AS to_km
         FROM seat_holds sh
         JOIN trip_instances ti ON ti.id = sh.trip_instance_id
         JOIN train_stops fs ON fs.train_id = ti.train_id AND fs.station_id = sh.from_station_id
         JOIN train_stops ts ON ts.train_id = ti.train_id AND ts.station_id = sh.to_station_id
         WHERE sh.id = ?`
      )
      .get(params.holdId) as
      | {
          id: string;
          user_id: string;
          trip_instance_id: string;
          from_station_id: string;
          to_station_id: string;
          from_stop_order: number;
          to_stop_order: number;
          seat_class_code: SeatClassCode;
          seat_ids_json: string;
          is_extra_coach: number;
          expires_at: string;
          status: string;
          train_id: string;
          journey_date: string;
          is_peak_window: number;
          base_rate_per_km_minor: number;
          from_km: number;
          to_km: number;
        }
      | undefined;

    if (!hold) throw new DomainValidationError("Seat hold not found.");
    if (hold.user_id !== params.userId) {
      throw new DomainForbiddenError("Cannot book another user's seat hold.");
    }
    if (hold.status !== "active" || Date.parse(hold.expires_at) <= Date.now()) {
      throw new DomainValidationError("Seat hold expired before confirmation.");
    }

    const seatIds = JSON.parse(hold.seat_ids_json) as string[];
    if (params.passengers.length !== seatIds.length) {
      throw new DomainValidationError("Passenger list must match selected seat count.");
    }

    const dayBookings = getUserDayBookings(db, params.userId, hold.journey_date);
    const quota = validateDailyBookingQuota(dayBookings, {
      seatCount: seatIds.length,
      trainId: hold.train_id,
      fromStationId: hold.from_station_id,
      toStationId: hold.to_station_id,
      isPeakWindow: Boolean(hold.is_peak_window),
    });
    if (!quota.ok) {
      throw new DomainValidationError(quota.error);
    }

    const boardingStop = db
      .prepare(
        "SELECT stop_order FROM train_stops WHERE train_id = ? AND station_id = ? AND stop_order >= ? AND stop_order < ?"
      )
      .get(hold.train_id, params.boardingStationId, hold.from_stop_order, hold.to_stop_order) as
      | { stop_order: number }
      | undefined;

    if (!boardingStop) {
      throw new DomainValidationError("Invalid boarding station for this journey.");
    }

    const distanceKm = Math.max(10, hold.to_km - hold.from_km);
    const quote = calculateFareQuote({
      distanceKm,
      baseRatePerKmMinor: hold.base_rate_per_km_minor,
      seatClassCode: hold.seat_class_code,
      seatCount: seatIds.length,
      isExtraCoach: Boolean(hold.is_extra_coach),
    });

    const bookingId = crypto.randomUUID();
    const pnr = generatePnr();
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO bookings (
        id, pnr, user_id, trip_instance_id, from_station_id, to_station_id, boarding_station_id,
        from_stop_order, to_stop_order, seat_class_code, seat_count,
        base_fare_minor, surcharge_minor, vat_minor, service_charge_minor, total_minor,
        currency, status, is_counter_printed, is_refundable, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_payment', 0, ?, ?, ?)`
    ).run(
      bookingId,
      pnr,
      params.userId,
      hold.trip_instance_id,
      hold.from_station_id,
      hold.to_station_id,
      params.boardingStationId,
      hold.from_stop_order,
      hold.to_stop_order,
      hold.seat_class_code,
      seatIds.length,
      quote.baseFareMinor,
      quote.surchargeMinor,
      quote.vatMinor,
      quote.serviceChargeMinor,
      quote.totalMinor,
      quote.currency,
      hold.is_peak_window ? 0 : 1,
      nowIso,
      nowIso
    );

    const placeholders = seatIds.map(() => "?").join(",");
    const seatMetaRows = db
      .prepare(
        `SELECT s.id, s.seat_number, c.coach_code
         FROM seats s JOIN coaches c ON c.id = s.coach_id
         WHERE s.id IN (${placeholders})`
      )
      .all(...seatIds) as Array<{ id: string; seat_number: string; coach_code: string }>;
    const seatMetaMap = new Map(seatMetaRows.map((r) => [r.id, r]));

    const insertPassenger = db.prepare(
      `INSERT INTO booking_passengers (id, booking_id, seat_id, coach_code, seat_label, full_name, passenger_type, is_primary)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );

    seatIds.forEach((seatId, idx) => {
      const meta = seatMetaMap.get(seatId);
      const passenger = params.passengers[idx];
      if (!passenger) {
        throw new DomainValidationError("Passenger list must match selected seat count.");
      }
      insertPassenger.run(
        crypto.randomUUID(),
        bookingId,
        seatId,
        meta?.coach_code ?? "C1",
        meta?.seat_number ?? seatId,
        passenger.fullName.trim(),
        passenger.passengerType,
        idx === 0 ? 1 : 0
      );
    });

    // Convert segment locks from hold -> permanent booking lock
    db.prepare(
      "UPDATE seat_segment_locks SET hold_id = NULL, booking_id = ?, expires_at = NULL WHERE hold_id = ?"
    ).run(bookingId, hold.id);
    db.prepare("UPDATE seat_holds SET status = 'converted' WHERE id = ?").run(hold.id);

    db.exec("COMMIT");

    return {
      bookingId,
      pnr,
      status: "pending_payment" as const,
      quote,
    };
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function processPaymentCheckout(params: {
  userId: string;
  pnr: string;
  provider: PaymentProvider;
  idempotencyKey: string;
  receiverNumber?: string | null;
  senderNumber?: string | null;
  trxId?: string | null;
  simulateOutcome?: "success" | "failed" | "timeout_reversal";
}) {
  const db = getAppDb();

  // Check idempotency key first
  const existingPay = db
    .prepare(
      `SELECT p.*, b.pnr, b.status AS booking_status
       FROM payments p JOIN bookings b ON b.id = p.booking_id
       WHERE p.idempotency_key = ?`
    )
    .get(params.idempotencyKey) as
    | {
        id: string;
        booking_id: string;
        user_id: string;
        provider: string;
        amount_minor: number;
        currency: string;
        receiver_number: string | null;
        sender_number: string | null;
        trx_id: string | null;
        status: string;
        failure_reason: string | null;
        pnr: string;
        booking_status: string;
      }
    | undefined;

  if (existingPay) {
    if (existingPay.user_id !== params.userId) {
      throw new DomainForbiddenError("Idempotency key belongs to another account.");
    }
    return {
      paymentId: existingPay.id,
      pnr: existingPay.pnr,
      provider: existingPay.provider,
      receiverNumber: existingPay.receiver_number,
      senderNumber: existingPay.sender_number,
      trxId: existingPay.trx_id,
      paymentStatus: existingPay.status,
      bookingStatus: existingPay.booking_status,
      failureReason: existingPay.failure_reason,
      idempotentReplay: true,
    };
  }

  db.exec("BEGIN IMMEDIATE");
  try {
    const booking = db
      .prepare("SELECT id, pnr, user_id, total_minor, currency, status FROM bookings WHERE pnr = ?")
      .get(params.pnr) as
      | {
          id: string;
          pnr: string;
          user_id: string;
          total_minor: number;
          currency: string;
          status: BookingStatus;
        }
      | undefined;

    if (!booking) throw new DomainValidationError("Booking PNR not found.");
    if (booking.user_id !== params.userId) {
      throw new DomainForbiddenError("You do not have permission to pay for this booking.");
    }
    if (booking.status === "issued") {
      throw new DomainConflictError("This booking has already been paid and issued.");
    }
    if (booking.status !== "pending_payment") {
      throw new DomainValidationError(`Cannot pay for booking in status '${booking.status}'.`);
    }

    const outcome = params.simulateOutcome ?? "success";
    const nowIso = new Date().toISOString();
    const paymentId = crypto.randomUUID();
    const gatewayEventId = `evt_${crypto.randomUUID()}`;
    const receiverNumber = params.receiverNumber?.trim() || null;
    const senderNumber = params.senderNumber?.trim() || null;
    const trxId = params.trxId?.trim() || null;

    if (outcome === "success") {
      db.prepare(
        `INSERT INTO payments (
           id, booking_id, user_id, provider, amount_minor, currency,
           receiver_number, sender_number, trx_id,
           idempotency_key, gateway_event_id, status, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'succeeded', ?, ?)`
      ).run(
        paymentId,
        booking.id,
        params.userId,
        params.provider,
        booking.total_minor,
        booking.currency,
        receiverNumber,
        senderNumber,
        trxId,
        params.idempotencyKey,
        gatewayEventId,
        nowIso,
        nowIso
      );

      db.prepare(
        "UPDATE bookings SET status = 'issued', issued_at = ?, updated_at = ? WHERE id = ?"
      ).run(nowIso, nowIso, booking.id);

      db.exec("COMMIT");
      return {
        paymentId,
        pnr: booking.pnr,
        provider: params.provider,
        receiverNumber,
        senderNumber,
        trxId,
        paymentStatus: "succeeded",
        bookingStatus: "issued",
        failureReason: null,
        idempotentReplay: false,
      };
    }

    const isReversal = outcome === "timeout_reversal";
    const payStatus = isReversal ? "reversed" : "failed";
    const reason = isReversal
      ? "Payment gateway timed out after debit; automatic reversal queued (within 8 business days)."
      : "Payment declined by gateway.";

    db.prepare(
      `INSERT INTO payments (
         id, booking_id, user_id, provider, amount_minor, currency,
         receiver_number, sender_number, trx_id,
         idempotency_key, gateway_event_id, status, failure_reason, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      paymentId,
      booking.id,
      params.userId,
      params.provider,
      booking.total_minor,
      booking.currency,
      receiverNumber,
      senderNumber,
      trxId,
      params.idempotencyKey,
      gatewayEventId,
      payStatus,
      reason,
      nowIso,
      nowIso
    );

    // Release locks and mark booking failed so seats return immediately
    db.prepare("DELETE FROM seat_segment_locks WHERE booking_id = ?").run(booking.id);
    db.prepare("UPDATE bookings SET status = 'failed', updated_at = ? WHERE id = ?").run(
      nowIso,
      booking.id
    );

    db.exec("COMMIT");
    return {
      paymentId,
      pnr: booking.pnr,
      provider: params.provider,
      receiverNumber,
      senderNumber,
      trxId,
      paymentStatus: payStatus,
      bookingStatus: "failed",
      failureReason: reason,
      idempotentReplay: false,
    };
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function getBookingDetailsForOwner(pnr: string, userId: string) {
  const db = getAppDb();
  const row = db
    .prepare(
      `SELECT b.*, ti.journey_date, ti.departure_at, tr.name AS train_name, tr.train_number, tr.is_international,
              fs.name AS from_station_name, ts.name AS to_station_name, bs.name AS boarding_station_name,
              orig.departure_clock AS origin_clock, fstop.departure_offset_mins AS from_dep_off
       FROM bookings b
       JOIN trip_instances ti ON ti.id = b.trip_instance_id
       JOIN trains tr ON tr.id = ti.train_id
       JOIN stations fs ON fs.id = b.from_station_id
       JOIN stations ts ON ts.id = b.to_station_id
       JOIN stations bs ON bs.id = b.boarding_station_id
       JOIN train_stops orig ON orig.train_id = tr.id AND orig.stop_order = 0
       JOIN train_stops fstop ON fstop.train_id = tr.id AND fstop.station_id = b.from_station_id
       WHERE b.pnr = ?`
    )
    .get(pnr) as
    | {
        id: string;
        pnr: string;
        user_id: string;
        seat_class_code: SeatClassCode;
        seat_count: number;
        base_fare_minor: number;
        surcharge_minor: number;
        vat_minor: number;
        service_charge_minor: number;
        total_minor: number;
        currency: string;
        status: BookingStatus;
        is_counter_printed: number;
        is_refundable: number;
        issued_at: string | null;
        created_at: string;
        journey_date: string;
        departure_at: string;
        train_name: string;
        train_number: string;
        is_international: number;
        from_station_name: string;
        to_station_name: string;
        boarding_station_name: string;
        origin_clock: string;
        from_dep_off: number | null;
      }
    | undefined;

  if (!row) return null;
  if (row.user_id !== userId) {
    throw new DomainForbiddenError("You are not authorized to access this ticket.");
  }

  const passengers = db
    .prepare(
      "SELECT full_name, passenger_type, coach_code, seat_label, is_primary FROM booking_passengers WHERE booking_id = ? ORDER BY is_primary DESC"
    )
    .all(row.id) as Array<{
    full_name: string;
    passenger_type: PassengerType;
    coach_code: string;
    seat_label: string;
    is_primary: number;
  }>;

  const refund = db
    .prepare("SELECT * FROM refund_requests WHERE booking_id = ?")
    .get(row.id) as
    | {
        deduction_minor: number;
        refund_minor: number;
        processed_at: string;
        status: string;
      }
    | undefined;

  const paymentRow = db
    .prepare(
      "SELECT provider, receiver_number, sender_number, trx_id, status FROM payments WHERE booking_id = ? ORDER BY created_at DESC LIMIT 1"
    )
    .get(row.id) as
    | {
        provider: string;
        receiver_number: string | null;
        sender_number: string | null;
        trx_id: string | null;
        status: string;
      }
    | undefined;

  const hoursBeforeDeparture =
    (Date.parse(row.departure_at) - Date.now()) / (1000 * 60 * 60);

  const refundQuote: RefundQuote | null =
    row.status === "issued"
      ? calculateRefundQuote({
          baseFareMinor: row.base_fare_minor,
          surchargeMinor: row.surcharge_minor,
          vatMinor: row.vat_minor,
          serviceChargeMinor: row.service_charge_minor,
          seatCount: row.seat_count,
          seatClassCode: row.seat_class_code,
          hoursBeforeDeparture,
          isCounterPrinted: Boolean(row.is_counter_printed),
          isRefundable: Boolean(row.is_refundable),
          isInternational: Boolean(row.is_international),
          currency: row.currency,
        })
      : null;

  return {
    id: row.id,
    pnr: row.pnr,
    status: row.status,
    trainName: row.train_name,
    trainNumber: row.train_number,
    journeyDate: row.journey_date,
    departureAt: row.departure_at,
    departureClock: formatClockMinutes(row.origin_clock, row.from_dep_off ?? 0),
    fromStationName: row.from_station_name,
    toStationName: row.to_station_name,
    boardingStationName: row.boarding_station_name,
    seatClassCode: row.seat_class_code,
    seatCount: row.seat_count,
    baseFareMinor: row.base_fare_minor,
    surchargeMinor: row.surcharge_minor,
    vatMinor: row.vat_minor,
    serviceChargeMinor: row.service_charge_minor,
    totalMinor: row.total_minor,
    currency: row.currency,
    isCounterPrinted: Boolean(row.is_counter_printed),
    isRefundable: Boolean(row.is_refundable),
    issuedAt: row.issued_at ?? row.created_at,
    passengers: passengers.map((p) => ({
      fullName: p.full_name,
      passengerType: p.passenger_type,
      coachCode: p.coach_code,
      seatLabel: p.seat_label,
    })),
    refundQuote,
    payment: paymentRow
      ? {
          provider: paymentRow.provider,
          receiverNumber: paymentRow.receiver_number,
          senderNumber: paymentRow.sender_number,
          trxId: paymentRow.trx_id,
          status: paymentRow.status,
        }
      : null,
    refundRecord: refund
      ? {
          deductionMinor: refund.deduction_minor,
          refundMinor: refund.refund_minor,
          processedAt: refund.processed_at,
          status: refund.status,
        }
      : null,
  };
}

export function listBookingsForOwner(userId: string) {
  const db = getAppDb();
  const rows = db
    .prepare(
      "SELECT pnr FROM bookings WHERE user_id = ? ORDER BY created_at DESC LIMIT 50"
    )
    .all(userId) as Array<{ pnr: string }>;

  return rows
    .map((r) => getBookingDetailsForOwner(r.pnr, userId))
    .filter((b): b is NonNullable<typeof b> => Boolean(b));
}

export function executeOnlineRefund(pnr: string, userId: string) {
  const db = getAppDb();
  db.exec("BEGIN IMMEDIATE");
  try {
    const details = getBookingDetailsForOwner(pnr, userId);
    if (!details) throw new DomainValidationError("Ticket not found.");
    if (details.status !== "issued") {
      throw new DomainValidationError(`Ticket is in '${details.status}' status and cannot be refunded.`);
    }
    if (!details.refundQuote || !details.refundQuote.eligible) {
      throw new DomainValidationError(
        details.refundQuote?.reason ?? "Ticket is not eligible for online refund."
      );
    }

    const nowIso = new Date().toISOString();
    const refundId = crypto.randomUUID();

    db.prepare(
      `INSERT INTO refund_requests (
        id, booking_id, user_id, channel, hours_before_departure,
        deduction_minor, refund_minor, currency, otp_verified_at, status, processed_at
      ) VALUES (?, ?, ?, 'online', ?, ?, ?, ?, ?, 'approved', ?)`
    ).run(
      refundId,
      details.id,
      userId,
      details.refundQuote.hoursBeforeDeparture,
      details.refundQuote.deductionMinor,
      details.refundQuote.refundMinor,
      details.currency,
      nowIso,
      nowIso
    );

    db.prepare("DELETE FROM seat_segment_locks WHERE booking_id = ?").run(details.id);
    db.prepare("UPDATE bookings SET status = 'refunded', updated_at = ? WHERE id = ?").run(
      nowIso,
      details.id
    );

    db.exec("COMMIT");

    return {
      refundId,
      pnr,
      deductionMinor: details.refundQuote.deductionMinor,
      refundMinor: details.refundQuote.refundMinor,
      currency: details.currency,
      processedAt: nowIso,
    };
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function verifyTicketRecord(params: {
  ticketType: "online" | "counter";
  pnr: string;
  mobileNumber?: string;
}) {
  const db = getAppDb();
  const normalizedPnr = params.pnr.trim().toUpperCase();

  if (params.ticketType === "counter") {
    const ct = db
      .prepare("SELECT * FROM counter_tickets WHERE UPPER(pnr) = ?")
      .get(normalizedPnr) as
      | {
          pnr: string;
          train_name: string;
          train_number: string;
          from_station: string;
          to_station: string;
          journey_date: string;
          seat_class_code: string;
          coach_code: string;
          seat_labels: string;
          status: string;
        }
      | undefined;

    if (!ct) return null;
    return {
      valid: ct.status === "issued",
      ticketType: "counter" as const,
      pnr: ct.pnr,
      trainName: ct.train_name,
      trainNumber: ct.train_number,
      route: `${ct.from_station} → ${ct.to_station}`,
      journeyDate: ct.journey_date,
      seatClassCode: ct.seat_class_code,
      seats: ct.seat_labels,
      status: ct.status,
    };
  }

  const online = db
    .prepare(
      `SELECT b.pnr, b.status, b.seat_class_code, ti.journey_date,
              tr.name AS train_name, tr.train_number,
              fs.name AS from_name, ts.name AS to_name,
              u.mobile_number
       FROM bookings b
       JOIN users u ON u.id = b.user_id
       JOIN trip_instances ti ON ti.id = b.trip_instance_id
       JOIN trains tr ON tr.id = ti.train_id
       JOIN stations fs ON fs.id = b.from_station_id
       JOIN stations ts ON ts.id = b.to_station_id
       WHERE UPPER(b.pnr) = ?`
    )
    .get(normalizedPnr) as
    | {
        pnr: string;
        status: string;
        seat_class_code: string;
        journey_date: string;
        train_name: string;
        train_number: string;
        from_name: string;
        to_name: string;
        mobile_number: string;
      }
    | undefined;

  if (!online) return null;
  if (params.mobileNumber && online.mobile_number !== params.mobileNumber.trim()) {
    return null;
  }

  const passengers = db
    .prepare(
      `SELECT bp.coach_code, bp.seat_label
       FROM booking_passengers bp
       JOIN bookings b ON b.id = bp.booking_id
       WHERE UPPER(b.pnr) = ?`
    )
    .all(normalizedPnr) as Array<{ coach_code: string; seat_label: string }>;

  return {
    valid: online.status === "issued",
    ticketType: "online" as const,
    pnr: online.pnr,
    trainName: online.train_name,
    trainNumber: online.train_number,
    route: `${online.from_name} → ${online.to_name}`,
    journeyDate: online.journey_date,
    seatClassCode: online.seat_class_code,
    seats: passengers.map((p) => `${p.coach_code} ${p.seat_label}`).join(", "),
    status: online.status,
  };
}

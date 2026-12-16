import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { toOperatorDateString } from "../domain/bookingRules";

export function hashPasswordSync(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPasswordSync(password: string, stored: string): boolean {
  const [salt, keyHex] = stored.split(":");
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const existing = Buffer.from(keyHex, "hex");
  if (derived.length !== existing.length) return false;
  return crypto.timingSafeEqual(derived, existing);
}

/**
 * Populates deterministic local rail corridor seed data if stations table is empty.
 */
export function ensureSeeded(db: DatabaseSync): void {
  const row = db.prepare("SELECT COUNT(*) AS cnt FROM stations").get() as { cnt: number };
  if (row.cnt > 0) return;

  db.exec("BEGIN IMMEDIATE");
  try {
    const nowIso = new Date().toISOString();

    // 1. Stations
    const stations = [
      { id: "st-da", code: "DA", name: "Dhaka", city: "Dhaka" },
      { id: "st-bba", code: "BBA", name: "Biman_Bandar", city: "Dhaka North" },
      { id: "st-dc", code: "DC", name: "Dhaka_Cantonment", city: "Dhaka" },
      { id: "st-bhz", code: "BHZ", name: "Bhairab_Bazar", city: "Kishoreganj" },
      { id: "st-com", code: "COM", name: "Cumilla", city: "Cumilla" },
      { id: "st-fen", code: "FEN", name: "Feni", city: "Feni" },
      { id: "st-ctg", code: "CTG", name: "Chattogram", city: "Chattogram" },
      { id: "st-syl", code: "SYL", name: "Sylhet", city: "Sylhet" },
      { id: "st-raj", code: "RAJ", name: "Rajshahi", city: "Rajshahi" },
      { id: "st-khl", code: "KHL", name: "Khulna", city: "Khulna" },
      { id: "st-cxb", code: "CXB", name: "Coxs_Bazar", city: "Cox's Bazar" },
      { id: "st-bdr", code: "BDR", name: "Border_Terminal", city: "Border Crossing" },
    ];
    const insertStation = db.prepare(
      "INSERT INTO stations (id, code, name, city, is_computerized) VALUES (?, ?, ?, ?, 1)"
    );
    for (const s of stations) {
      insertStation.run(s.id, s.code, s.name, s.city);
    }

    // 2. Seat Classes
    const seatClasses = [
      ["AC_B", "AC-B (AC Berth)", "AC cabin berth (nighttime)", 56, 30, 1],
      ["AC_S", "AC-S (AC Seat)", "AC cabin seat (daytime)", 56, 30, 2],
      ["SNIGDHA", "Snigdha", "AC chair", 56, 30, 3],
      ["F_BERTH", "F-Berth (First Class Berth)", "Non-AC cabin berth (nighttime)", 37.5, 30, 4],
      ["F_SEAT", "F-Seat (First Class Seat)", "Non-AC cabin seat (daytime)", 37.5, 30, 5],
      ["F_CHAIR", "F-Chair (First Class Chair)", "Non-AC first-class chair", 37.5, 30, 6],
      ["S_CHAIR", "S-Chair (Shovan Chair)", "Non-AC chair", 28, 20, 7],
      ["SHOVAN", "Shovan", "Non-AC flat bench seat", 28, 20, 8],
      ["SHULOV", "Shulov", "Non-AC wooden bench seat", 23, 20, 9],
      ["AC_CHAIR", "AC-Chair", "Standard air-conditioned chair", 56, 30, 10],
    ] as const;

    const insertClass = db.prepare(
      "INSERT INTO seat_classes (code, display_name, description, free_luggage_kg, extra_coach_surcharge_pct, sort_order) VALUES (?, ?, ?, ?, ?, ?)"
    );
    for (const c of seatClasses) {
      insertClass.run(...c);
    }

    // 3. Trains (Bitmask: Sun=1, Mon=2, Tue=4, Wed=8, Thu=16, Fri=32, Sat=64)
    const trains = [
      {
        id: "tr-702",
        number: "702",
        name: "SUBORNO EXPRESS",
        mask: 127 & ~2, // off Mon
        offDay: "Mon",
        duration: 295,
        intl: 0,
        stops: [
          { id: "st-da", order: 0, arr: null, halt: 0, dep: 0, km: 0, clock: "16:30" },
          { id: "st-bba", order: 1, arr: 23, halt: 5, dep: 28, km: 22, clock: "16:58" },
          { id: "st-ctg", order: 2, arr: 295, halt: 0, dep: null, km: 346, clock: "21:25" },
        ],
      },
      {
        id: "tr-701",
        number: "701",
        name: "SUBORNO EXPRESS",
        mask: 127 & ~2, // off Mon
        offDay: "Mon",
        duration: 295,
        intl: 0,
        stops: [
          { id: "st-ctg", order: 0, arr: null, halt: 0, dep: 0, km: 0, clock: "07:30" },
          { id: "st-bba", order: 1, arr: 267, halt: 5, dep: 272, km: 324, clock: "12:02" },
          { id: "st-da", order: 2, arr: 295, halt: 0, dep: null, km: 346, clock: "12:25" },
        ],
      },
      {
        id: "tr-787",
        number: "787",
        name: "SONAR BANGLA EXPRESS",
        mask: 127 & ~4, // off Tue (covers Mon!)
        offDay: "Tue",
        duration: 295,
        intl: 0,
        stops: [
          { id: "st-da", order: 0, arr: null, halt: 0, dep: 0, km: 0, clock: "07:00" },
          { id: "st-bba", order: 1, arr: 23, halt: 5, dep: 28, km: 22, clock: "07:28" },
          { id: "st-com", order: 2, arr: 165, halt: 5, dep: 170, km: 192, clock: "09:50" },
          { id: "st-ctg", order: 3, arr: 295, halt: 0, dep: null, km: 346, clock: "11:55" },
        ],
      },
      {
        id: "tr-717",
        number: "717",
        name: "PARABAT EXPRESS",
        mask: 127 & ~4, // off Tue
        offDay: "Tue",
        duration: 400,
        intl: 0,
        stops: [
          { id: "st-da", order: 0, arr: null, halt: 0, dep: 0, km: 0, clock: "06:20" },
          { id: "st-bba", order: 1, arr: 23, halt: 5, dep: 28, km: 22, clock: "06:48" },
          { id: "st-bhz", order: 2, arr: 115, halt: 5, dep: 120, km: 88, clock: "08:20" },
          { id: "st-syl", order: 3, arr: 400, halt: 0, dep: null, km: 319, clock: "13:00" },
        ],
      },
      {
        id: "tr-753",
        number: "753",
        name: "SILKCITY EXPRESS",
        mask: 127 & ~1, // off Sun
        offDay: "Sun",
        duration: 340,
        intl: 0,
        stops: [
          { id: "st-da", order: 0, arr: null, halt: 0, dep: 0, km: 0, clock: "14:30" },
          { id: "st-bba", order: 1, arr: 23, halt: 5, dep: 28, km: 22, clock: "14:58" },
          { id: "st-raj", order: 2, arr: 340, halt: 0, dep: null, km: 343, clock: "20:10" },
        ],
      },
      {
        id: "tr-813",
        number: "813",
        name: "COXS BAZAR EXPRESS",
        mask: 127 & ~2, // off Mon
        offDay: "Mon",
        duration: 525,
        intl: 0,
        stops: [
          { id: "st-da", order: 0, arr: null, halt: 0, dep: 0, km: 0, clock: "22:30" },
          { id: "st-bba", order: 1, arr: 23, halt: 5, dep: 28, km: 22, clock: "22:58" },
          { id: "st-ctg", order: 2, arr: 310, halt: 20, dep: 330, km: 346, clock: "04:00" },
          { id: "st-cxb", order: 3, arr: 525, halt: 0, dep: null, km: 495, clock: "07:15" },
        ],
      },
      {
        id: "tr-801",
        number: "801",
        name: "INTERNATIONAL EXPRESS",
        mask: 127 & ~16, // off Thu
        offDay: "Thu",
        duration: 480,
        intl: 1,
        stops: [
          { id: "st-dc", order: 0, arr: null, halt: 0, dep: 0, km: 0, clock: "08:10" },
          { id: "st-khl", order: 1, arr: 300, halt: 15, dep: 315, km: 260, clock: "13:25" },
          { id: "st-bdr", order: 2, arr: 480, halt: 0, dep: null, km: 390, clock: "16:10" },
        ],
      },
    ];

    const insertTrain = db.prepare(
      "INSERT INTO trains (id, train_number, name, runs_on_mask, off_day, total_duration_mins, is_international) VALUES (?, ?, ?, ?, ?, ?, ?)"
    );
    const insertStop = db.prepare(
      "INSERT INTO train_stops (id, train_id, station_id, stop_order, arrival_offset_mins, halt_mins, departure_offset_mins, distance_km, departure_clock) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
    );
    const insertCoach = db.prepare(
      "INSERT INTO coaches (id, train_id, coach_code, seat_class_code, layout_type, total_seats, is_extra_coach, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    );
    const insertSeat = db.prepare(
      "INSERT INTO seats (id, coach_id, seat_number, row_index, col_index, berth_level) VALUES (?, ?, ?, ?, ?, ?)"
    );

    for (const tr of trains) {
      insertTrain.run(tr.id, tr.number, tr.name, tr.mask, tr.offDay, tr.duration, tr.intl);
      for (const st of tr.stops) {
        insertStop.run(
          `ts-${tr.number}-${st.order}`,
          tr.id,
          st.id,
          st.order,
          st.arr,
          st.halt,
          st.dep,
          st.km,
          st.clock
        );
      }

      const coachConfigs: Array<{
        code: string;
        cls: string;
        layout: "2x2" | "2x3" | "cabin_4" | "cabin_2";
        rows: number;
        cols: number;
        extra: number;
      }> = [
        { code: "KA", cls: "SNIGDHA", layout: "2x2", rows: 6, cols: 4, extra: 0 },
        { code: "KHA", cls: "SNIGDHA", layout: "2x2", rows: 6, cols: 4, extra: 1 },
        { code: "GA", cls: "S_CHAIR", layout: "2x2", rows: 7, cols: 4, extra: 0 },
        { code: "GHA", cls: "AC_B", layout: "cabin_4", rows: 4, cols: 2, extra: 0 },
        { code: "CHA", cls: "SHOVAN", layout: "2x3", rows: 6, cols: 5, extra: 0 },
        { code: "JA", cls: "F_CHAIR", layout: "2x2", rows: 5, cols: 4, extra: 0 },
      ];

      coachConfigs.forEach((cc, cIdx) => {
        const coachId = `coach-${tr.number}-${cc.code}`;
        const totalSeats = cc.rows * cc.cols;
        insertCoach.run(
          coachId,
          tr.id,
          cc.code,
          cc.cls,
          cc.layout,
          totalSeats,
          cc.extra,
          cIdx + 1
        );

        let seatIdx = 1;
        for (let r = 0; r < cc.rows; r++) {
          for (let c = 0; c < cc.cols; c++) {
            const seatNum = `${cc.code}-${seatIdx}`;
            const berthLevel =
              cc.layout === "cabin_4"
                ? c === 0
                  ? "lower"
                  : "upper"
                : c === 0 || c === cc.cols - 1
                ? "window"
                : "aisle";
            insertSeat.run(
              `seat-${tr.number}-${cc.code}-${seatIdx}`,
              coachId,
              seatNum,
              r,
              c,
              berthLevel
            );
            seatIdx++;
          }
        }
      });
    }

    // 4. Trip instances for today - 2 through today + 11 days
    const insertTrip = db.prepare(
      "INSERT INTO trip_instances (id, train_id, journey_date, departure_at, is_peak_window, base_rate_per_km_minor, status) VALUES (?, ?, ?, ?, ?, ?, ?)"
    );
    const todayDhaka = toOperatorDateString(new Date());
    const baseMidnightUtc = Date.parse(`${todayDhaka}T00:00:00Z`);

    let sampleUpcomingTripId1 = "";
    let sampleUpcomingDate1 = "";
    let sampleUpcomingTripId2 = "";
    let samplePastTripId = "";

    for (let offset = -2; offset <= 11; offset++) {
      const dayDate = new Date(baseMidnightUtc + offset * 86400 * 1000);
      const dateStr = dayDate.toISOString().slice(0, 10);
      const weekday = dayDate.getUTCDay();
      const bit = 1 << weekday;

      for (const tr of trains) {
        if ((tr.mask & bit) === 0 && offset >= 0) continue;

        const firstClock = tr.stops[0]?.clock ?? "08:00";
        const [hh = 8, mm = 0] = firstClock.split(":").map(Number);
        const depUtcMs =
          Date.parse(`${dateStr}T00:00:00Z`) + (hh * 60 + mm - 360) * 60 * 1000;
        const depIso = new Date(depUtcMs).toISOString();
        const tripId = `trip-${tr.number}-${dateStr}`;
        const status = offset < 0 ? "departed" : "scheduled";
        const isPeak = offset === 10 ? 1 : 0;

        insertTrip.run(tripId, tr.id, dateStr, depIso, isPeak, 180, status);

        if (tr.number === "702" && offset === 6) {
          sampleUpcomingTripId1 = tripId;
          sampleUpcomingDate1 = dateStr;
        }
        if (tr.number === "702" && offset === 8) {
          sampleUpcomingTripId2 = tripId;
        }
        if (tr.number === "702" && offset === -2 && !samplePastTripId) {
          samplePastTripId = tripId;
        }
      }
    }

    if (!sampleUpcomingTripId1) {
      const fallbackDate = new Date(baseMidnightUtc + 7 * 86400 * 1000).toISOString().slice(0, 10);
      sampleUpcomingTripId1 = `trip-702-${fallbackDate}`;
      sampleUpcomingDate1 = fallbackDate;
      db.prepare(
        "INSERT OR IGNORE INTO trip_instances (id, train_id, journey_date, departure_at, is_peak_window, base_rate_per_km_minor, status) VALUES (?, 'tr-702', ?, ?, 0, 180, 'scheduled')"
      ).run(sampleUpcomingTripId1, fallbackDate, new Date(Date.parse(`${fallbackDate}T10:30:00Z`)).toISOString());
    }
    if (!sampleUpcomingTripId2) {
      const fallbackDate2 = new Date(baseMidnightUtc + 9 * 86400 * 1000).toISOString().slice(0, 10);
      sampleUpcomingTripId2 = `trip-702-${fallbackDate2}`;
      db.prepare(
        "INSERT OR IGNORE INTO trip_instances (id, train_id, journey_date, departure_at, is_peak_window, base_rate_per_km_minor, status) VALUES (?, 'tr-702', ?, ?, 0, 180, 'scheduled')"
      ).run(sampleUpcomingTripId2, fallbackDate2, new Date(Date.parse(`${fallbackDate2}T10:30:00Z`)).toISOString());
    }
    if (!samplePastTripId) {
      const pastDate = new Date(baseMidnightUtc - 2 * 86400 * 1000).toISOString().slice(0, 10);
      samplePastTripId = `trip-702-${pastDate}`;
      db.prepare(
        "INSERT OR IGNORE INTO trip_instances (id, train_id, journey_date, departure_at, is_peak_window, base_rate_per_km_minor, status) VALUES (?, 'tr-702', ?, ?, 0, 180, 'departed')"
      ).run(samplePastTripId, pastDate, new Date(Date.parse(`${pastDate}T10:30:00Z`)).toISOString());
    }

    // 5. Demo Users
    const demoPassHash = hashPasswordSync("DemoPass#2026");
    const insertUser = db.prepare(
      "INSERT INTO users (id, full_name, mobile_number, email, dob, id_type, id_number, id_verified, password_hash, role, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'nid', ?, 1, ?, 'passenger', ?, ?)"
    );
    insertUser.run(
      "user-demo-1",
      "Amina Rahman",
      "01700000001",
      "amina@railline.example",
      "1995-01-01",
      "1995010100001",
      demoPassHash,
      nowIso,
      nowIso
    );
    insertUser.run(
      "user-demo-2",
      "Tariq Hasan",
      "01700000002",
      "tariq@railline.example",
      "1996-02-02",
      "1996020200002",
      demoPassHash,
      nowIso,
      nowIso
    );

    // 6. Sample Bookings & Segment Locks for Demo User 1 (Dhaka -> Chattogram on 702)
    const insertBooking = db.prepare(
      `INSERT INTO bookings (
        id, pnr, user_id, trip_instance_id, from_station_id, to_station_id, boarding_station_id,
        from_stop_order, to_stop_order, seat_class_code, seat_count,
        base_fare_minor, surcharge_minor, vat_minor, service_charge_minor, total_minor,
        currency, status, is_counter_printed, is_refundable, issued_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'st-da', 'st-ctg', 'st-da', 0, 2, 'SNIGDHA', 1, 121500, 0, 18225, 2000, 141725, 'BDT', 'issued', ?, 1, ?, ?, ?)`
    );
    const insertPassenger = db.prepare(
      "INSERT INTO booking_passengers (id, booking_id, seat_id, coach_code, seat_label, full_name, passenger_type, is_primary) VALUES (?, ?, ?, 'KA', ?, 'Amina Rahman', 'adult', 1)"
    );
    const insertLock = db.prepare(
      "INSERT INTO seat_segment_locks (id, trip_instance_id, seat_id, segment_index, booking_id) VALUES (?, ?, ?, ?, ?)"
    );
    const insertPayment = db.prepare(
      "INSERT INTO payments (id, booking_id, user_id, provider, amount_minor, currency, idempotency_key, gateway_event_id, status, created_at, updated_at) VALUES (?, ?, 'user-demo-1', 'bkash', 141725, 'BDT', ?, ?, 'succeeded', ?, ?)"
    );

    insertBooking.run("bk-seed-1", "RL900101", "user-demo-1", sampleUpcomingTripId1, 0, nowIso, nowIso, nowIso);
    insertPassenger.run("bp-seed-1", "bk-seed-1", "seat-702-KA-1", "KA-1");
    for (let seg = 0; seg < 2; seg++) {
      insertLock.run(`lock-seed-1-${seg}`, sampleUpcomingTripId1, "seat-702-KA-1", seg, "bk-seed-1");
    }
    insertPayment.run("pay-seed-1", "bk-seed-1", "seed-idem-1", "seed-evt-1", nowIso, nowIso);

    insertBooking.run("bk-seed-2", "RL900102", "user-demo-1", sampleUpcomingTripId2, 1, nowIso, nowIso, nowIso);
    insertPassenger.run("bp-seed-2", "bk-seed-2", "seat-702-KA-2", "KA-2");
    for (let seg = 0; seg < 2; seg++) {
      insertLock.run(`lock-seed-2-${seg}`, sampleUpcomingTripId2, "seat-702-KA-2", seg, "bk-seed-2");
    }
    insertPayment.run("pay-seed-2", "bk-seed-2", "seed-idem-2", "seed-evt-2", nowIso, nowIso);

    insertBooking.run("bk-seed-3", "RL900103", "user-demo-1", samplePastTripId, 0, nowIso, nowIso, nowIso);
    insertPassenger.run("bp-seed-3", "bk-seed-3", "seat-702-KA-3", "KA-3");
    insertPayment.run("pay-seed-3", "bk-seed-3", "seed-idem-3", "seed-evt-3", nowIso, nowIso);

    db.prepare(
      "INSERT INTO counter_tickets (pnr, train_name, train_number, from_station, to_station, journey_date, seat_class_code, coach_code, seat_labels, status) VALUES ('CT800501', 'SUBORNO EXPRESS', '702', 'Dhaka', 'Chattogram', ?, 'S_CHAIR', 'GA', 'GA-10, GA-11', 'issued')"
    ).run(sampleUpcomingDate1);

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

/**
 * Ensures scheduled trip instances exist for the rolling [today, today + 11] window.
 */
export function ensureRollingTripWindow(db: DatabaseSync): void {
  const todayDhaka = toOperatorDateString(new Date());
  const baseMidnightUtc = Date.parse(`${todayDhaka}T00:00:00Z`);

  const trains = db
    .prepare(
      `SELECT t.id, t.train_number, t.runs_on_mask, ts.departure_clock
       FROM trains t
       JOIN train_stops ts ON ts.train_id = t.id AND ts.stop_order = 0`
    )
    .all() as Array<{
    id: string;
    train_number: string;
    runs_on_mask: number;
    departure_clock: string | null;
  }>;

  const insertTrip = db.prepare(
    "INSERT OR IGNORE INTO trip_instances (id, train_id, journey_date, departure_at, is_peak_window, base_rate_per_km_minor, status) VALUES (?, ?, ?, ?, 0, 180, 'scheduled')"
  );

  for (let offset = 0; offset <= 11; offset++) {
    const dayDate = new Date(baseMidnightUtc + offset * 86400 * 1000);
    const dateStr = dayDate.toISOString().slice(0, 10);
    const bit = 1 << dayDate.getUTCDay();

    for (const tr of trains) {
      if ((tr.runs_on_mask & bit) === 0) continue;
      const clock = tr.departure_clock ?? "08:00";
      const [hh = 8, mm = 0] = clock.split(":").map(Number);
      const depUtcMs = Date.parse(`${dateStr}T00:00:00Z`) + (hh * 60 + mm - 360) * 60 * 1000;
      insertTrip.run(
        `trip-${tr.train_number}-${dateStr}`,
        tr.id,
        dateStr,
        new Date(depUtcMs).toISOString()
      );
    }
  }
}

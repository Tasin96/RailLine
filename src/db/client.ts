import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

let cachedDb: DatabaseSync | null = null;
let cachedPath: string | null = null;

function createTables(db: DatabaseSync): void {
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      mobile_number TEXT NOT NULL UNIQUE,
      email TEXT,
      dob TEXT NOT NULL,
      id_type TEXT NOT NULL CHECK (id_type IN ('nid', 'birth_cert', 'foreign_passport')),
      id_number TEXT NOT NULL,
      id_verified INTEGER NOT NULL DEFAULT 0,
      id_doc_url TEXT,
      address TEXT,
      post_code TEXT,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'passenger' CHECK (role IN ('passenger', 'admin')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (id_type, id_number)
    );
    CREATE INDEX IF NOT EXISTS idx_users_mobile ON users (mobile_number);

    CREATE TABLE IF NOT EXISTS stations (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL UNIQUE,
      city TEXT NOT NULL,
      is_computerized INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS seat_classes (
      code TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      description TEXT NOT NULL,
      free_luggage_kg REAL NOT NULL,
      extra_coach_surcharge_pct INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS trains (
      id TEXT PRIMARY KEY,
      train_number TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      runs_on_mask INTEGER NOT NULL,
      off_day TEXT,
      total_duration_mins INTEGER NOT NULL,
      is_international INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS train_stops (
      id TEXT PRIMARY KEY,
      train_id TEXT NOT NULL REFERENCES trains(id) ON DELETE CASCADE,
      station_id TEXT NOT NULL REFERENCES stations(id) ON DELETE RESTRICT,
      stop_order INTEGER NOT NULL,
      arrival_offset_mins INTEGER,
      halt_mins INTEGER NOT NULL DEFAULT 0,
      departure_offset_mins INTEGER,
      distance_km INTEGER NOT NULL DEFAULT 0,
      departure_clock TEXT,
      UNIQUE (train_id, stop_order),
      UNIQUE (train_id, station_id)
    );
    CREATE INDEX IF NOT EXISTS idx_train_stops_train ON train_stops (train_id, stop_order);

    CREATE TABLE IF NOT EXISTS coaches (
      id TEXT PRIMARY KEY,
      train_id TEXT NOT NULL REFERENCES trains(id) ON DELETE CASCADE,
      coach_code TEXT NOT NULL,
      seat_class_code TEXT NOT NULL REFERENCES seat_classes(code) ON DELETE RESTRICT,
      layout_type TEXT NOT NULL CHECK (layout_type IN ('2x2', '2x3', 'cabin_4', 'cabin_2')),
      total_seats INTEGER NOT NULL,
      is_extra_coach INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      UNIQUE (train_id, coach_code)
    );
    CREATE INDEX IF NOT EXISTS idx_coaches_train_class ON coaches (train_id, seat_class_code);

    CREATE TABLE IF NOT EXISTS seats (
      id TEXT PRIMARY KEY,
      coach_id TEXT NOT NULL REFERENCES coaches(id) ON DELETE CASCADE,
      seat_number TEXT NOT NULL,
      row_index INTEGER NOT NULL,
      col_index INTEGER NOT NULL,
      berth_level TEXT,
      UNIQUE (coach_id, seat_number)
    );
    CREATE INDEX IF NOT EXISTS idx_seats_coach ON seats (coach_id, row_index, col_index);

    CREATE TABLE IF NOT EXISTS trip_instances (
      id TEXT PRIMARY KEY,
      train_id TEXT NOT NULL REFERENCES trains(id) ON DELETE CASCADE,
      journey_date TEXT NOT NULL,
      departure_at TEXT NOT NULL,
      is_peak_window INTEGER NOT NULL DEFAULT 0,
      base_rate_per_km_minor INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'departed', 'cancelled')),
      UNIQUE (train_id, journey_date)
    );
    CREATE INDEX IF NOT EXISTS idx_trip_instances_date ON trip_instances (journey_date, status);

    CREATE TABLE IF NOT EXISTS otp_challenges (
      id TEXT PRIMARY KEY,
      user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
      mobile_number TEXT NOT NULL,
      purpose TEXT NOT NULL CHECK (purpose IN ('register', 'reset_password', 'purchase', 'refund')),
      code_hash TEXT NOT NULL,
      payload_json TEXT NOT NULL DEFAULT '{}',
      expires_at TEXT NOT NULL,
      verified_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS seat_holds (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      trip_instance_id TEXT NOT NULL REFERENCES trip_instances(id) ON DELETE CASCADE,
      from_station_id TEXT NOT NULL REFERENCES stations(id) ON DELETE RESTRICT,
      to_station_id TEXT NOT NULL REFERENCES stations(id) ON DELETE RESTRICT,
      from_stop_order INTEGER NOT NULL,
      to_stop_order INTEGER NOT NULL,
      seat_class_code TEXT NOT NULL REFERENCES seat_classes(code) ON DELETE RESTRICT,
      seat_ids_json TEXT NOT NULL,
      is_extra_coach INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'released', 'converted', 'expired')),
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_seat_holds_user ON seat_holds (user_id, status, expires_at);

    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY,
      pnr TEXT NOT NULL UNIQUE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      trip_instance_id TEXT NOT NULL REFERENCES trip_instances(id) ON DELETE RESTRICT,
      from_station_id TEXT NOT NULL REFERENCES stations(id) ON DELETE RESTRICT,
      to_station_id TEXT NOT NULL REFERENCES stations(id) ON DELETE RESTRICT,
      boarding_station_id TEXT NOT NULL REFERENCES stations(id) ON DELETE RESTRICT,
      from_stop_order INTEGER NOT NULL,
      to_stop_order INTEGER NOT NULL,
      seat_class_code TEXT NOT NULL REFERENCES seat_classes(code) ON DELETE RESTRICT,
      seat_count INTEGER NOT NULL CHECK (seat_count BETWEEN 1 AND 4),
      base_fare_minor INTEGER NOT NULL,
      surcharge_minor INTEGER NOT NULL DEFAULT 0,
      vat_minor INTEGER NOT NULL,
      service_charge_minor INTEGER NOT NULL,
      total_minor INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'BDT',
      status TEXT NOT NULL DEFAULT 'pending_payment' CHECK (status IN ('pending_payment', 'issued', 'cancelled', 'refunded', 'failed')),
      is_counter_printed INTEGER NOT NULL DEFAULT 0,
      is_refundable INTEGER NOT NULL DEFAULT 1,
      issued_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_bookings_user_created ON bookings (user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS booking_passengers (
      id TEXT PRIMARY KEY,
      booking_id TEXT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
      seat_id TEXT NOT NULL REFERENCES seats(id) ON DELETE RESTRICT,
      coach_code TEXT NOT NULL,
      seat_label TEXT NOT NULL,
      full_name TEXT NOT NULL,
      passenger_type TEXT NOT NULL CHECK (passenger_type IN ('adult', 'minor')),
      is_primary INTEGER NOT NULL DEFAULT 0,
      UNIQUE (booking_id, seat_id)
    );

    CREATE TABLE IF NOT EXISTS seat_segment_locks (
      id TEXT PRIMARY KEY,
      trip_instance_id TEXT NOT NULL REFERENCES trip_instances(id) ON DELETE CASCADE,
      seat_id TEXT NOT NULL REFERENCES seats(id) ON DELETE RESTRICT,
      segment_index INTEGER NOT NULL,
      hold_id TEXT REFERENCES seat_holds(id) ON DELETE CASCADE,
      booking_id TEXT REFERENCES bookings(id) ON DELETE CASCADE,
      expires_at TEXT,
      UNIQUE (trip_instance_id, seat_id, segment_index)
    );
    CREATE INDEX IF NOT EXISTS idx_locks_hold ON seat_segment_locks (hold_id);
    CREATE INDEX IF NOT EXISTS idx_locks_booking ON seat_segment_locks (booking_id);

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      booking_id TEXT NOT NULL REFERENCES bookings(id) ON DELETE RESTRICT,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      provider TEXT NOT NULL,
      amount_minor INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'BDT',
      receiver_number TEXT,
      sender_number TEXT,
      trx_id TEXT,
      idempotency_key TEXT NOT NULL UNIQUE,
      gateway_event_id TEXT UNIQUE,
      status TEXT NOT NULL DEFAULT 'initiated' CHECK (status IN ('initiated', 'succeeded', 'failed', 'reversed')),
      failure_reason TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_payments_booking ON payments (booking_id);

    CREATE TABLE IF NOT EXISTS refund_requests (
      id TEXT PRIMARY KEY,
      booking_id TEXT NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE RESTRICT,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      channel TEXT NOT NULL DEFAULT 'online' CHECK (channel IN ('online', 'counter')),
      hours_before_departure REAL NOT NULL,
      deduction_minor INTEGER NOT NULL,
      refund_minor INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'BDT',
      otp_verified_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'disbursed', 'rejected')),
      processed_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS counter_tickets (
      pnr TEXT PRIMARY KEY,
      train_name TEXT NOT NULL,
      train_number TEXT NOT NULL,
      from_station TEXT NOT NULL,
      to_station TEXT NOT NULL,
      journey_date TEXT NOT NULL,
      seat_class_code TEXT NOT NULL,
      coach_code TEXT NOT NULL,
      seat_labels TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'issued'
    );

    CREATE TABLE IF NOT EXISTS support_disputes (
      id TEXT PRIMARY KEY,
      ticket_ref TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      mobile_number TEXT NOT NULL,
      id_number TEXT,
      email TEXT NOT NULL,
      details TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS revoked_tokens (
      jti TEXT PRIMARY KEY,
      expires_at TEXT NOT NULL
    );
  `);

  // Idempotent column migration for existing local databases
  const cols = db.prepare("PRAGMA table_info(payments)").all() as Array<{ name: string }>;
  const colNames = new Set(cols.map((c) => c.name));
  if (!colNames.has("receiver_number")) {
    db.exec("ALTER TABLE payments ADD COLUMN receiver_number TEXT");
  }
  if (!colNames.has("sender_number")) {
    db.exec("ALTER TABLE payments ADD COLUMN sender_number TEXT");
  }
  if (!colNames.has("trx_id")) {
    db.exec("ALTER TABLE payments ADD COLUMN trx_id TEXT");
  }
}

/**
 * Returns the singleton SQLite database instance, initializing tables and seed data on first access.
 */
export function getDb(customPath?: string): DatabaseSync {
  const targetPath =
    customPath ?? process.env.SQLITE_PATH ?? path.join(process.cwd(), "data", "railline.db");

  if (cachedDb && cachedPath === targetPath) {
    return cachedDb;
  }

  if (targetPath !== ":memory:") {
    const dir = path.dirname(targetPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const db = new DatabaseSync(targetPath);
  createTables(db);

  cachedDb = db;
  cachedPath = targetPath;

  // Lazy seed via dynamic import avoidance: caller invokes ensureSeeded or we do it here
  return db;
}

export function resetDbForTests(): void {
  if (cachedDb) {
    cachedDb.close();
  }
  cachedDb = null;
  cachedPath = null;
}

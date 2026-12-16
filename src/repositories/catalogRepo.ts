import { getAppDb } from "@/db";

export interface StationDto {
  id: string;
  code: string;
  name: string;
  city: string;
}

export interface SeatClassDto {
  code: string;
  displayName: string;
  description: string;
  freeLuggageKg: number;
  extraCoachSurchargePct: number;
}

export interface TrainStopDto {
  stationId: string;
  stationName: string;
  stationCode: string;
  stopOrder: number;
  arrivalTime: string | null;
  haltMins: number;
  departureTime: string | null;
  elapsedLabel: string;
  distanceKm: number;
  isTerminal: boolean;
}

export interface TrainDetailDto {
  id: string;
  trainNumber: string;
  name: string;
  runsOnMask: number;
  offDay: string | null;
  totalDurationLabel: string;
  totalDurationMins: number;
  isInternational: boolean;
  stops: TrainStopDto[];
}

function formatOffsetDuration(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}h`;
}

function addMinutesToClock(baseClock: string, deltaMins: number): string {
  const [hh = 0, mm = 0] = baseClock.split(":").map(Number);
  const total = ((hh * 60 + mm + deltaMins) % 1440 + 1440) % 1440;
  const h24 = Math.floor(total / 60);
  const m = total % 60;
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${period}`;
}

export function listStations(query?: string): StationDto[] {
  const db = getAppDb();
  const q = query?.trim();
  const rows = (q
    ? db
        .prepare(
          "SELECT id, code, name, city FROM stations WHERE name LIKE ? OR code LIKE ? OR city LIKE ? ORDER BY name ASC"
        )
        .all(`%${q}%`, `%${q}%`, `%${q}%`)
    : db.prepare("SELECT id, code, name, city FROM stations ORDER BY name ASC").all()) as Array<{
    id: string;
    code: string;
    name: string;
    city: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    code: r.code,
    name: r.name,
    city: r.city,
  }));
}

export function listSeatClasses(): SeatClassDto[] {
  const db = getAppDb();
  const rows = db
    .prepare(
      "SELECT code, display_name, description, free_luggage_kg, extra_coach_surcharge_pct FROM seat_classes ORDER BY sort_order ASC"
    )
    .all() as Array<{
    code: string;
    display_name: string;
    description: string;
    free_luggage_kg: number;
    extra_coach_surcharge_pct: number;
  }>;

  return rows.map((r) => ({
    code: r.code,
    displayName: r.display_name,
    description: r.description,
    freeLuggageKg: r.free_luggage_kg,
    extraCoachSurchargePct: r.extra_coach_surcharge_pct,
  }));
}

export function listTrainsSummary(query?: string): Array<{
  id: string;
  trainNumber: string;
  name: string;
  runsOnMask: number;
  offDay: string | null;
}> {
  const db = getAppDb();
  const q = query?.trim();
  const sql = q
    ? "SELECT id, train_number, name, runs_on_mask, off_day FROM trains WHERE name LIKE ? OR train_number LIKE ? ORDER BY train_number ASC"
    : "SELECT id, train_number, name, runs_on_mask, off_day FROM trains ORDER BY train_number ASC";

  const rows = (q ? db.prepare(sql).all(`%${q}%`, `%${q}%`) : db.prepare(sql).all()) as Array<{
    id: string;
    train_number: string;
    name: string;
    runs_on_mask: number;
    off_day: string | null;
  }>;

  return rows.map((r) => ({
    id: r.id,
    trainNumber: r.train_number,
    name: r.name,
    runsOnMask: r.runs_on_mask,
    offDay: r.off_day,
  }));
}

export function getTrainDetail(trainNumberOrQuery: string): TrainDetailDto | null {
  const db = getAppDb();
  const q = trainNumberOrQuery.trim();
  if (!q) return null;

  // Match exact number, or "NAME (NUMBER)", or partial name
  const numMatch = q.match(/\((\d+)\)/);
  const extractedNumber = numMatch?.[1] ?? q;

  const trainRow = db
    .prepare(
      `SELECT id, train_number, name, runs_on_mask, off_day, total_duration_mins, is_international
       FROM trains
       WHERE train_number = ? OR UPPER(name) = UPPER(?) OR (name || ' (' || train_number || ')') = ?
       LIMIT 1`
    )
    .get(extractedNumber, q, q) as
    | {
        id: string;
        train_number: string;
        name: string;
        runs_on_mask: number;
        off_day: string | null;
        total_duration_mins: number;
        is_international: number;
      }
    | undefined;

  if (!trainRow) return null;

  const stopRows = db
    .prepare(
      `SELECT ts.station_id, s.name AS station_name, s.code AS station_code,
              ts.stop_order, ts.arrival_offset_mins, ts.halt_mins, ts.departure_offset_mins,
              ts.distance_km, ts.departure_clock
       FROM train_stops ts
       JOIN stations s ON s.id = ts.station_id
       WHERE ts.train_id = ?
       ORDER BY ts.stop_order ASC`
    )
    .all(trainRow.id) as Array<{
    station_id: string;
    station_name: string;
    station_code: string;
    stop_order: number;
    arrival_offset_mins: number | null;
    halt_mins: number;
    departure_offset_mins: number | null;
    distance_km: number;
    departure_clock: string | null;
  }>;

  const originClock = stopRows[0]?.departure_clock ?? "08:00";

  const stops: TrainStopDto[] = stopRows.map((s, idx) => ({
    stationId: s.station_id,
    stationName: s.station_name,
    stationCode: s.station_code,
    stopOrder: s.stop_order,
    arrivalTime: s.arrival_offset_mins !== null ? addMinutesToClock(originClock, s.arrival_offset_mins) : null,
    haltMins: s.halt_mins,
    departureTime:
      s.departure_offset_mins !== null ? addMinutesToClock(originClock, s.departure_offset_mins) : null,
    elapsedLabel: formatOffsetDuration(s.arrival_offset_mins ?? 0),
    distanceKm: s.distance_km,
    isTerminal: idx === stopRows.length - 1,
  }));

  return {
    id: trainRow.id,
    trainNumber: trainRow.train_number,
    name: trainRow.name,
    runsOnMask: trainRow.runs_on_mask,
    offDay: trainRow.off_day,
    totalDurationLabel: formatOffsetDuration(trainRow.total_duration_mins),
    totalDurationMins: trainRow.total_duration_mins,
    isInternational: Boolean(trainRow.is_international),
    stops,
  };
}

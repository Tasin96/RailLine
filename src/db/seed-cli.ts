import { getAppDb } from "./index";

const db = getAppDb();
const counts = {
  stations: (db.prepare("SELECT COUNT(*) AS c FROM stations").get() as { c: number }).c,
  trains: (db.prepare("SELECT COUNT(*) AS c FROM trains").get() as { c: number }).c,
  trips: (db.prepare("SELECT COUNT(*) AS c FROM trip_instances").get() as { c: number }).c,
  users: (db.prepare("SELECT COUNT(*) AS c FROM users").get() as { c: number }).c,
  bookings: (db.prepare("SELECT COUNT(*) AS c FROM bookings").get() as { c: number }).c,
};

console.log("Seeded RailLine database:", JSON.stringify(counts));

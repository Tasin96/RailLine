import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getAppDb, resetAppDbForTests } from "@/db";
import { validateImageMagicBytes } from "@/repositories/authRepo";
import {
  createPendingBookingFromHold,
  createSeatHold,
  DomainConflictError,
  DomainForbiddenError,
  DomainValidationError,
  executeOnlineRefund,
  getBookingDetailsForOwner,
  processPaymentCheckout,
  searchTrips,
} from "@/repositories/bookingRepo";

let tempDbPath = "";

describe("repository integration & security isolation", () => {
  beforeEach(() => {
    tempDbPath = path.join(os.tmpdir(), `railline-test-${Date.now()}-${Math.random()}.db`);
    process.env.SQLITE_PATH = tempDbPath;
    resetAppDbForTests();
    getAppDb(tempDbPath);
  });

  afterEach(() => {
    resetAppDbForTests();
    for (const suffix of ["", "-wal", "-shm"]) {
      const f = `${tempDbPath}${suffix}`;
      if (fs.existsSync(f)) fs.unlinkSync(f);
    }
  });

  it("enforces segment-level seat locking and allows disjoint route segments on same seat", () => {
    const db = getAppDb();
    const tripRow = db
      .prepare(
        "SELECT id FROM trip_instances WHERE train_id = 'tr-702' AND status = 'scheduled' ORDER BY journey_date ASC LIMIT 1"
      )
      .get() as { id: string };

    // User 1 locks KA-5 on Dhaka (0) -> Biman_Bandar (1)
    const hold1 = createSeatHold({
      userId: "user-demo-1",
      tripId: tripRow.id,
      fromStationId: "st-da",
      toStationId: "st-bba",
      seatIds: ["seat-702-KA-5"],
    });
    expect(hold1.seats).toHaveLength(1);

    // User 2 CANNOT lock KA-5 across overlapping Dhaka (0) -> Chattogram (2)
    expect(() =>
      createSeatHold({
        userId: "user-demo-2",
        tripId: tripRow.id,
        fromStationId: "st-da",
        toStationId: "st-ctg",
        seatIds: ["seat-702-KA-5"],
      })
    ).toThrow(DomainConflictError);

    // User 2 CAN lock the exact same seat KA-5 on disjoint leg Biman_Bandar (1) -> Chattogram (2)
    const hold2 = createSeatHold({
      userId: "user-demo-2",
      tripId: tripRow.id,
      fromStationId: "st-bba",
      toStationId: "st-ctg",
      seatIds: ["seat-702-KA-5"],
    });
    expect(hold2.seats).toHaveLength(1);
  });

  it("completes idempotent checkout, blocks cross-user access, and releases seats on refund", () => {
    const db = getAppDb();
    const tripRow = db
      .prepare(
        "SELECT id, journey_date FROM trip_instances WHERE train_id = 'tr-702' AND status = 'scheduled' ORDER BY journey_date DESC LIMIT 1"
      )
      .get() as { id: string; journey_date: string };

    db.prepare("UPDATE trip_instances SET is_peak_window = 0 WHERE id = ?").run(tripRow.id);

    const hold = createSeatHold({
      userId: "user-demo-2",
      tripId: tripRow.id,
      fromStationId: "st-da",
      toStationId: "st-ctg",
      seatIds: ["seat-702-KA-6"],
    });

    const pending = createPendingBookingFromHold({
      holdId: hold.holdId,
      userId: "user-demo-2",
      boardingStationId: "st-da",
      passengers: [{ fullName: "Tariq Hasan", passengerType: "adult" }],
    });

    const pay1 = processPaymentCheckout({
      userId: "user-demo-2",
      pnr: pending.pnr,
      provider: "bkash",
      idempotencyKey: "test-idem-key-123",
      receiverNumber: "01974872050",
      senderNumber: "01700000002",
      trxId: "BKHUNIT99",
    });
    expect(pay1.bookingStatus).toBe("issued");
    expect(pay1.idempotentReplay).toBe(false);
    expect(pay1.receiverNumber).toBe("01974872050");
    expect(pay1.trxId).toBe("BKHUNIT99");

    const pay2 = processPaymentCheckout({
      userId: "user-demo-2",
      pnr: pending.pnr,
      provider: "bkash",
      idempotencyKey: "test-idem-key-123",
    });
    expect(pay2.idempotentReplay).toBe(true);
    expect(pay2.paymentId).toBe(pay1.paymentId);
    expect(pay2.receiverNumber).toBe("01974872050");
    expect(pay2.trxId).toBe("BKHUNIT99");

    // User 1 cannot access User 2's ticket
    expect(() => getBookingDetailsForOwner(pending.pnr, "user-demo-1")).toThrow(
      DomainForbiddenError
    );

    // Refund succeeds and releases seat KA-6 back to inventory
    const refund = executeOnlineRefund(pending.pnr, "user-demo-2");
    expect(refund.refundMinor).toBeGreaterThan(0);

    const reHold = createSeatHold({
      userId: "user-demo-1",
      tripId: tripRow.id,
      fromStationId: "st-da",
      toStationId: "st-ctg",
      seatIds: ["seat-702-KA-6"],
    });
    expect(reHold.seats[0]?.seatId).toBe("seat-702-KA-6");

    // Seeded counter-printed ticket RL900102 cannot be refunded online
    expect(() => executeOnlineRefund("RL900102", "user-demo-1")).toThrow(DomainValidationError);
  });

  it("validates upload image magic bytes strictly", () => {
    expect(validateImageMagicBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(
      "png"
    );
    expect(validateImageMagicBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]))).toBe("jpg");
    expect(validateImageMagicBytes(Buffer.from("not-an-image-script"))).toBeNull();
  });

  it("returns search results matching route and date", () => {
    const db = getAppDb();
    const tripRow = db
      .prepare(
        "SELECT journey_date FROM trip_instances WHERE train_id = 'tr-702' AND status = 'scheduled' ORDER BY journey_date ASC LIMIT 1"
      )
      .get() as { journey_date: string };

    const results = searchTrips({
      fromStationIdOrName: "Dhaka",
      toStationIdOrName: "Chattogram",
      journeyDate: tripRow.journey_date,
      seatClassCode: "SNIGDHA",
    });
    expect(results.length).toBeGreaterThanOrEqual(1);
    expect(results.some((r) => r.trainNumber === "702")).toBe(true);
  });

  it("releases abandoned pending_payment locks older than 15 minutes", () => {
    const db = getAppDb();
    const tripRow = db
      .prepare(
        "SELECT id, journey_date FROM trip_instances WHERE train_id = 'tr-702' AND status = 'scheduled' ORDER BY journey_date DESC LIMIT 1"
      )
      .get() as { id: string; journey_date: string };

    db.prepare("UPDATE trip_instances SET is_peak_window = 0 WHERE id = ?").run(tripRow.id);

    const hold = createSeatHold({
      userId: "user-demo-2",
      tripId: tripRow.id,
      fromStationId: "st-da",
      toStationId: "st-ctg",
      seatIds: ["seat-702-KA-8"],
    });

    const pending = createPendingBookingFromHold({
      holdId: hold.holdId,
      userId: "user-demo-2",
      boardingStationId: "st-da",
      passengers: [{ fullName: "Tariq Hasan", passengerType: "adult" }],
    });

    const expiredCreated = new Date(Date.now() - 20 * 60 * 1000).toISOString();
    db.prepare("UPDATE bookings SET created_at = ? WHERE pnr = ?").run(expiredCreated, pending.pnr);

    const newHold = createSeatHold({
      userId: "user-demo-1",
      tripId: tripRow.id,
      fromStationId: "st-da",
      toStationId: "st-ctg",
      seatIds: ["seat-702-KA-8"],
    });
    expect(newHold.seats[0]?.seatId).toBe("seat-702-KA-8");

    const updatedBooking = getBookingDetailsForOwner(pending.pnr, "user-demo-2");
    expect(updatedBooking?.status).toBe("failed");
  });
});

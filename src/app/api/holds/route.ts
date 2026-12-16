import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/http";
import {
  createSeatHold,
  DomainConflictError,
  DomainValidationError,
} from "@/repositories/bookingRepo";

const CreateHoldSchema = z.object({
  tripId: z.string().min(1),
  fromStationId: z.string().min(1),
  toStationId: z.string().min(1),
  seatIds: z.array(z.string().min(1)).min(1).max(4),
});

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return jsonError(401, "UNAUTHORIZED", "Sign in to lock seats.");
    }

    const body = await req.json();
    const parsed = CreateHoldSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid seat selection.");
    }

    const result = createSeatHold({
      userId: user.id,
      tripId: parsed.data.tripId,
      fromStationId: parsed.data.fromStationId,
      toStationId: parsed.data.toStationId,
      seatIds: parsed.data.seatIds,
    });

    return jsonOk(result, 201);
  } catch (err) {
    if (err instanceof DomainConflictError) {
      return jsonError(409, "SEAT_CONFLICT", err.message);
    }
    if (err instanceof DomainValidationError) {
      return jsonError(400, "VALIDATION_ERROR", err.message);
    }
    console.error("POST /api/holds failed:", err);
    return jsonError(500, "INTERNAL_ERROR", "Unable to reserve selected seats.");
  }
}

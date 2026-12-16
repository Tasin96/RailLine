import { getCurrentUser } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/http";
import { DomainValidationError, getTripSeatMap } from "@/repositories/bookingRepo";
import { SEAT_CLASS_CODES, type SeatClassCode } from "@/domain/types";

export async function GET(
  req: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return jsonError(401, "UNAUTHORIZED", "Sign in to view coach seat layouts.");
    }

    const { tripId } = await context.params;
    const { searchParams } = new URL(req.url);
    const from = searchParams.get("from")?.trim() ?? "";
    const to = searchParams.get("to")?.trim() ?? "";
    const seatClass = (searchParams.get("seatClass")?.trim() ?? "SNIGDHA") as SeatClassCode;

    if (!from || !to) {
      return jsonError(400, "VALIDATION_ERROR", "Origin and destination station IDs are required.");
    }
    if (!SEAT_CLASS_CODES.includes(seatClass)) {
      return jsonError(400, "VALIDATION_ERROR", "Invalid seat class code.");
    }

    const data = getTripSeatMap({
      tripId,
      fromStationId: from,
      toStationId: to,
      seatClassCode: seatClass,
      currentUserId: user.id,
    });

    return jsonOk(data);
  } catch (err) {
    if (err instanceof DomainValidationError) {
      return jsonError(400, "VALIDATION_ERROR", err.message);
    }
    console.error("GET /api/trips/[tripId]/seats failed:", err);
    return jsonError(500, "INTERNAL_ERROR", "Unable to load coach seat map.");
  }
}

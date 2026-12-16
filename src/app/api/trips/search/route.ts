import { getCurrentUser } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/http";
import {
  DomainValidationError,
  searchTrips,
} from "@/repositories/bookingRepo";

export async function GET(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return jsonError(401, "UNAUTHORIZED", "Sign in to view live train availability.");
    }

    const { searchParams } = new URL(req.url);
    const from = searchParams.get("from")?.trim() ?? "";
    const to = searchParams.get("to")?.trim() ?? "";
    const date = searchParams.get("date")?.trim() ?? "";
    const seatClass = searchParams.get("seatClass")?.trim() || undefined;

    if (!from || !to || !date) {
      return jsonError(
        400,
        "VALIDATION_ERROR",
        "Origin, destination, and journey date are required."
      );
    }

    const trips = searchTrips({
      fromStationIdOrName: from,
      toStationIdOrName: to,
      journeyDate: date,
      seatClassCode: seatClass,
    });

    return jsonOk({ trips });
  } catch (err) {
    if (err instanceof DomainValidationError) {
      return jsonError(400, "VALIDATION_ERROR", err.message);
    }
    console.error("GET /api/trips/search failed:", err);
    return jsonError(500, "INTERNAL_ERROR", "Unable to search trips.");
  }
}

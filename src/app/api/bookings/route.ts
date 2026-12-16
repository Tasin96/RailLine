import { getCurrentUser } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/http";
import { listBookingsForOwner } from "@/repositories/bookingRepo";

export async function GET(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return jsonError(401, "UNAUTHORIZED", "Authentication required.");
    }

    const { searchParams } = new URL(req.url);
    const tab = searchParams.get("tab");
    const all = listBookingsForOwner(user.id);
    const nowMs = Date.now();

    if (tab === "upcoming") {
      return jsonOk({
        bookings: all.filter((b) => Date.parse(b.departureAt) >= nowMs && b.status !== "refunded"),
      });
    }
    if (tab === "past") {
      return jsonOk({
        bookings: all.filter((b) => Date.parse(b.departureAt) < nowMs || b.status === "refunded"),
      });
    }
    return jsonOk({ bookings: all });
  } catch (err) {
    console.error("GET /api/bookings failed:", err);
    return jsonError(500, "INTERNAL_ERROR", "Unable to load purchase history.");
  }
}

import { getCurrentUser } from "@/lib/auth";
import { generateTicketPdfBytes } from "@/domain/pdfTicket";
import { jsonError } from "@/lib/http";
import {
  DomainForbiddenError,
  getBookingDetailsForOwner,
} from "@/repositories/bookingRepo";

export async function GET(
  _req: Request,
  context: { params: Promise<{ pnr: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return jsonError(401, "UNAUTHORIZED", "Sign in to download your e-ticket.");
    }

    const { pnr } = await context.params;
    const booking = getBookingDetailsForOwner(pnr, user.id);
    if (!booking) {
      return jsonError(404, "BOOKING_NOT_FOUND", "Ticket PNR not found.");
    }
    if (booking.status !== "issued") {
      return jsonError(
        400,
        "TICKET_NOT_ISSUED",
        `E-ticket PDF is only available for issued tickets (current status: ${booking.status}).`
      );
    }

    const pdfBytes = generateTicketPdfBytes({
      pnr: booking.pnr,
      status: booking.status,
      trainName: booking.trainName,
      trainNumber: booking.trainNumber,
      journeyDate: booking.journeyDate,
      departureTime: booking.departureClock,
      fromStation: booking.fromStationName,
      toStation: booking.toStationName,
      boardingStation: booking.boardingStationName,
      seatClass: booking.seatClassCode,
      baseFareMinor: booking.baseFareMinor,
      vatMinor: booking.vatMinor,
      serviceChargeMinor: booking.serviceChargeMinor,
      totalMinor: booking.totalMinor,
      currency: booking.currency,
      issuedAt: booking.issuedAt,
      passengers: booking.passengers,
    });

    return new Response(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="railline-ticket-${booking.pnr}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    if (err instanceof DomainForbiddenError) {
      return jsonError(403, "FORBIDDEN", err.message);
    }
    console.error("GET /api/bookings/[pnr]/ticket failed:", err);
    return jsonError(500, "INTERNAL_ERROR", "Unable to generate PDF e-ticket.");
  }
}

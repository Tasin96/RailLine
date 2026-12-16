import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getBkashReceiverNumber } from "@/lib/paymentConfig";
import { getTripSeatMap } from "@/repositories/bookingRepo";
import { SEAT_CLASS_CODES, type SeatClassCode } from "@/domain/types";
import { BookingWizardClient } from "@/components/BookingWizardClient";

export const dynamic = "force-dynamic";

export default async function BookTripPage({
  params,
  searchParams,
}: {
  params: Promise<{ tripId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getCurrentUser();
  const { tripId } = await params;
  const sp = await searchParams;
  const from = typeof sp.from === "string" ? sp.from : "st-da";
  const to = typeof sp.to === "string" ? sp.to : "st-ctg";
  const rawClass = typeof sp.seatClass === "string" ? sp.seatClass : "SNIGDHA";
  const seatClass = (
    SEAT_CLASS_CODES.includes(rawClass as SeatClassCode) ? rawClass : "SNIGDHA"
  ) as SeatClassCode;

  if (!user) {
    const nextUrl = `/book/${tripId}?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&seatClass=${encodeURIComponent(seatClass)}`;
    redirect(`/login?reason=login_required&next=${encodeURIComponent(nextUrl)}`);
  }

  let data;
  try {
    data = getTripSeatMap({
      tripId,
      fromStationId: from,
      toStationId: to,
      seatClassCode: seatClass,
      currentUserId: user.id,
    });
  } catch {
    redirect("/search");
  }

  return (
    <BookingWizardClient
      user={user}
      initialTrip={data.trip}
      initialSeatClass={seatClass}
      availableClasses={data.availableClasses}
      boardingStations={data.boardingStations}
      initialCoaches={data.coaches}
      bkashReceiverNumber={getBkashReceiverNumber()}
    />
  );
}

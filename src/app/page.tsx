import { MAX_ADVANCE_DAYS, toOperatorDateString } from "@/domain/bookingRules";
import { getCurrentUser } from "@/lib/auth";
import { listSeatClasses, listStations } from "@/repositories/catalogRepo";
import { HomeClient } from "@/components/HomeClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getCurrentUser();
  const stations = listStations();
  const seatClasses = listSeatClasses();

  const now = new Date();
  const minDate = toOperatorDateString(now);
  const maxDate = new Date(
    Date.parse(`${minDate}T00:00:00Z`) + MAX_ADVANCE_DAYS * 86400 * 1000
  )
    .toISOString()
    .slice(0, 10);

  return (
    <HomeClient
      user={user}
      stations={stations}
      seatClasses={seatClasses}
      minDate={minDate}
      maxDate={maxDate}
    />
  );
}

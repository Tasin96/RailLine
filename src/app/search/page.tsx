import { redirect } from "next/navigation";
import { MAX_ADVANCE_DAYS, toOperatorDateString } from "@/domain/bookingRules";
import { getCurrentUser } from "@/lib/auth";
import { listSeatClasses, listStations } from "@/repositories/catalogRepo";
import { SearchResultsClient } from "@/components/SearchResultsClient";

export const dynamic = "force-dynamic";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getCurrentUser();
  const sp = await searchParams;
  const from = typeof sp.from === "string" ? sp.from : "";
  const to = typeof sp.to === "string" ? sp.to : "";
  const date = typeof sp.date === "string" ? sp.date : "";
  const seatClass = typeof sp.seatClass === "string" ? sp.seatClass : "SNIGDHA";

  if (!user) {
    const target = `/search?${new URLSearchParams({ from, to, date, seatClass }).toString()}`;
    redirect(`/login?reason=login_required&next=${encodeURIComponent(target)}`);
  }

  const stations = listStations();
  const seatClasses = listSeatClasses();
  const minDate = toOperatorDateString(new Date());
  const maxDate = new Date(
    Date.parse(`${minDate}T00:00:00Z`) + MAX_ADVANCE_DAYS * 86400 * 1000
  )
    .toISOString()
    .slice(0, 10);

  return (
    <SearchResultsClient
      user={user}
      stations={stations}
      seatClasses={seatClasses}
      minDate={minDate}
      maxDate={maxDate}
      initialFrom={from}
      initialTo={to}
      initialDate={date || minDate}
      initialClass={seatClass}
    />
  );
}

import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { listBookingsForOwner } from "@/repositories/bookingRepo";
import { PurchaseHistoryClient } from "@/components/PurchaseHistoryClient";

export const dynamic = "force-dynamic";

export default async function PurchaseHistoryPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login?reason=login_required&next=/purchase-history");
  }

  const bookings = listBookingsForOwner(user.id);
  return <PurchaseHistoryClient user={user} initialBookings={bookings} />;
}

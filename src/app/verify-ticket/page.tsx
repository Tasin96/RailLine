import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { VerifyTicketClient } from "@/components/VerifyTicketClient";

export const dynamic = "force-dynamic";

export default async function VerifyTicketPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login?reason=login_required&next=/verify-ticket");
  }
  return <VerifyTicketClient user={user} />;
}

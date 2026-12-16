import { getCurrentUser } from "@/lib/auth";
import { getBkashReceiverNumber } from "@/lib/paymentConfig";
import { ContactClient } from "@/components/ContactClient";

export const dynamic = "force-dynamic";

export default async function ContactUsPage() {
  const user = await getCurrentUser();
  return <ContactClient user={user} bkashReceiverNumber={getBkashReceiverNumber()} />;
}

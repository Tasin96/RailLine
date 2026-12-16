import { getCurrentUser } from "@/lib/auth";
import { TermsClient } from "@/components/TermsClient";

export const dynamic = "force-dynamic";

export default async function TermsAndConditionsPage() {
  const user = await getCurrentUser();
  return <TermsClient user={user} />;
}

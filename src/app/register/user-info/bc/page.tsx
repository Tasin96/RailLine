import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { RegisterDocumentClient } from "@/components/RegisterDocumentClient";

export const dynamic = "force-dynamic";

export default async function RegisterDocumentPage() {
  const user = await getCurrentUser();
  if (user) redirect("/");
  return <RegisterDocumentClient />;
}

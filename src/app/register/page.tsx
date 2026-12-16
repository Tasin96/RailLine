import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { RegisterClient } from "@/components/RegisterClient";

export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  const user = await getCurrentUser();
  if (user) redirect("/");
  return <RegisterClient />;
}

import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { LoginClient } from "@/components/LoginClient";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getCurrentUser();
  const sp = await searchParams;
  const reason = typeof sp.reason === "string" ? sp.reason : undefined;
  const nextPath = typeof sp.next === "string" ? sp.next : "/";
  const forgotOpen = sp.forgot === "1";

  if (user) {
    redirect(nextPath.startsWith("/") ? nextPath : "/");
  }

  return (
    <LoginClient
      reason={reason}
      nextPath={nextPath}
      initialForgotOpen={forgotOpen}
    />
  );
}

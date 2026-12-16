import { getCurrentUser } from "@/lib/auth";
import { PortalShell } from "@/components/PortalShell";

export const dynamic = "force-dynamic";

export default async function PrivacyPolicyPage() {
  const user = await getCurrentUser();

  return (
    <PortalShell user={user}>
      <div className="space-y-6">
        <div className="border-b border-border pb-3">
          <h1 className="text-2xl font-bold text-text">PRIVACY POLICY</h1>
        </div>

        <article className="mx-auto max-w-3xl rounded-lg border border-border bg-bg p-6 sm:p-8 shadow-card space-y-5 text-sm leading-relaxed text-text-muted">
          <p>
            RailLine maintains strict transactional security and data protection standards for
            passenger accounts, bookings, and digital payments.
          </p>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-warning">1. Information We Collect</h2>
            <p>
              We collect identity details (full name, mobile number, email, date of birth, ID
              number/document) during registration, along with session cookies required for
              authentication and booking state.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-warning">2. Payment & Verification Processors</h2>
            <p>
              Card and mobile wallet transactions execute through integrated gateway partners; RailLine
              does not store card PINs or wallet OTP credentials.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-warning">3. Security Safeguards</h2>
            <p>
              Passwords are salted and hashed with cryptographic key derivation (`scrypt`), session
              tokens are signed and stored in HttpOnly cookies, and document uploads are isolated
              and MIME-validated.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-warning">4. Contact</h2>
            <p>
              For privacy inquiries or data access requests, write to{" "}
              <a href="mailto:support@railline.example" className="font-semibold text-accent underline">
                support@railline.example
              </a>
              .
            </p>
          </section>
        </article>
      </div>
    </PortalShell>
  );
}

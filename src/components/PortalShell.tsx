"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Menu, TriangleAlert, User, X } from "lucide-react";
import type { AuthUser } from "@/lib/auth";
import { BrandLogo } from "./ui/BrandLogo";
import { Button } from "./ui/Button";
import { useLocale } from "./LocaleContext";

export interface PortalShellProps {
  user: AuthUser | null;
  showSecurityBanner?: boolean;
  children: React.ReactNode;
}

const BENGALI_ADVISORY = [
  "রেলওয়ে ই-টিকিট শুধুমাত্র অনুমোদিত RailLine পোর্টাল অথবা অনুমোদিত টিকিট কাউন্টার থেকে ক্রয় করুন।",
  "অনুমোদিত মাধ্যমের বাইরে কোনো ওয়েবসাইট, অ্যাপ, ফেসবুক পেজ, ব্যক্তি বা তৃতীয় পক্ষের মাধ্যমে টিকিট ক্রয় বা ক্রয়ের চেষ্টা করে কোনো ধরনের আর্থিক ক্ষতি, প্রতারণা, ব্যক্তিগত তথ্যের অপব্যবহার অথবা অ্যাকাউন্ট ব্লক হলে, এর দায়ভার RailLine বহন করবে না।",
  "আপনার নিরাপত্তা আপনার দায়িত্ব। তাই টিকিট ক্রয়ের ক্ষেত্রে শুধুমাত্র অনুমোদিত মাধ্যম ব্যবহার করুন এবং আপনার পাসওয়ার্ড, OTP, NID ও অন্যান্য গোপনীয় তথ্য কারও সঙ্গে শেয়ার করবেন না।",
  "নিরাপদ থাকুন। সবসময় অনুমোদিত মাধ্যম ব্যবহার করে টিকিট ক্রয় করুন।",
];

const ENGLISH_ADVISORY = [
  "Purchase tickets exclusively through the official RailLine e-Ticketing portal or authorized ticket counters.",
  "RailLine is not responsible for financial loss, fraud, misuse of personal data, or account suspension resulting from purchases attempted through unauthorized websites, apps, or third-party agents.",
  "Your security is your responsibility. Never share your password, one-time verification code (OTP), National ID number, or personal credentials with anyone.",
  "Stay safe and always use verified channels to purchase train tickets.",
];

/**
 * Shared portal layout shell matching the reference header, security notice card, and footer.
 */
export function PortalShell({
  user,
  showSecurityBanner = true,
  children,
}: PortalShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { locale, setLocale, t } = useLocale();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      setMobileOpen(false);
      router.push("/");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  };

  const navLinks = user
    ? [
        { href: "/", label: t.navHome },
        { href: "/train-information", label: t.navTrainInfo },
        { href: "/verify-ticket", label: t.navVerify },
        { href: "/purchase-history", label: t.navHistory },
        { href: "/contact-us", label: t.navContact },
      ]
    : [
        { href: "/", label: t.navHome },
        { href: "/login", label: t.navLogin },
        { href: "/register", label: t.navRegister },
        { href: "/train-information", label: t.navTrainInfo },
        { href: "/contact-us", label: t.navContact },
      ];

  const advisoryParagraphs = locale === "en" ? BENGALI_ADVISORY : ENGLISH_ADVISORY;

  return (
    <div className="flex min-h-screen flex-col bg-bg text-text">
      <header className="sticky top-0 z-30 border-b border-border bg-bg shadow-card">
        <div className="mx-auto flex h-[72px] max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link
            href="/"
            className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <BrandLogo />
          </Link>

          <nav aria-label="Main navigation" className="hidden items-center gap-2 md:flex">
            {navLinks.map((item) => {
              const isActive =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={[
                    "px-3 py-2 text-sm font-medium transition-colors border-b-2",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-t-sm",
                    isActive
                      ? "border-text text-text font-semibold"
                      : "border-transparent text-text hover:text-accent",
                  ].join(" ")}
                >
                  {item.label}
                </Link>
              );
            })}

            {user && (
              <div className="ml-2 flex items-center gap-2 border-l border-border pl-3">
                <span className="inline-flex items-center gap-1.5 rounded-pill bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
                  <User className="h-3.5 w-3.5" aria-hidden="true" />
                  {user.fullName}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  loading={loggingOut}
                  onClick={handleLogout}
                  aria-label="Sign out"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden lg:inline">{t.navLogout}</span>
                </Button>
              </div>
            )}
          </nav>

          <div className="flex items-center gap-2 md:hidden">
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-expanded={mobileOpen}
              aria-label={mobileOpen ? "Close menu" : "Open menu"}
              className="rounded-md p-2 text-accent hover:bg-surface-alt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <nav
            aria-label="Mobile navigation"
            className="border-t border-border bg-bg px-4 py-3 space-y-1 md:hidden"
          >
            {navLinks.map((item) => {
              const isActive =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={[
                    "block rounded-md px-3 py-2 text-sm font-medium",
                    isActive
                      ? "bg-accent-soft text-accent font-semibold"
                      : "text-text hover:bg-surface-alt",
                  ].join(" ")}
                >
                  {item.label}
                </Link>
              );
            })}
            {user && (
              <div className="mt-2 border-t border-border pt-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-accent">{user.fullName}</span>
                <Button variant="ghost" size="sm" loading={loggingOut} onClick={handleLogout}>
                  {t.navLogout}
                </Button>
              </div>
            )}
          </nav>
        )}
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        {showSecurityBanner && (
          <section
            aria-label="Security notice"
            className="mb-8 rounded-lg border border-border bg-surface px-6 py-5 shadow-card space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-accent">
                <TriangleAlert className="h-4 w-4 text-warning shrink-0" aria-hidden="true" />
                <span>{locale === "en" ? "গুরুত্বপূর্ণ সতর্কতা" : "Important Security Notice"}</span>
              </div>
              <button
                type="button"
                onClick={() => setLocale(locale === "en" ? "bn" : "en")}
                className="text-xs font-semibold text-accent underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
              >
                {locale === "en" ? "Read in English" : "বাংলায় পড়ুন"}
              </button>
            </div>
            <div className="space-y-3 text-sm leading-relaxed text-danger">
              {advisoryParagraphs.map((para, i) => (
                <p key={i}>{para}</p>
              ))}
            </div>
          </section>
        )}

        {children}
      </main>

      <footer className="mt-10 border-t-2 border-accent bg-bg">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-6 text-sm sm:flex-row sm:px-6">
          <div className="text-xs text-text-muted">
            Powered by <strong className="text-text">RailLine Transit Platform</strong>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 text-xs font-semibold text-accent">
            <Link href="/terms-and-conditions" className="hover:underline">
              Terms and Conditions
            </Link>
            <span aria-hidden="true" className="text-border-input">
              |
            </span>
            <Link href="/privacy-policy" className="hover:underline">
              Privacy Policy
            </Link>
            <span aria-hidden="true" className="text-border-input">
              |
            </span>
            <Link href="/verify-ticket" className="hover:underline">
              Verify Ticket
            </Link>
          </div>
          <BrandLogo showTagline />
        </div>
      </footer>
    </div>
  );
}

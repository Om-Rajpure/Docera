"use client";

import { ArrowRight, Menu, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { DoceraLogo } from "@/components/primitives/DoceraLogo";

const navLinks = [
  { href: "#features", label: "Features" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#for-clinics", label: "For clinics" },
  { href: "#faq", label: "FAQ" },
];

export function LandingNavbar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setMobileOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  return (
    <header className="sticky top-0 z-40 border-b border-[#E8E3DD] bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link
          href="/"
          className="flex shrink-0 items-center rounded-[8px] py-0.5 focus-visible:outline-offset-4"
          aria-label="Docera home"
        >
          <DoceraLogo variant="emblem" size="md" tone="light" />
        </Link>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Primary navigation">
          {navLinks.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="rounded-[8px] px-3 py-2 text-sm font-semibold text-[#716A63] transition-colors hover:bg-[#FAF8F5] hover:text-[#202020]"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-2.5 md:flex">
          <Link
            href="/login"
            className="inline-flex min-h-[40px] items-center rounded-[10px] px-3.5 text-sm font-semibold text-[#202020] transition-colors hover:bg-[#F1ECE5]"
          >
            Sign in
          </Link>
          <Link
            href="/register"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] bg-[#C65D25] px-4 text-sm font-semibold text-white transition-all hover:bg-[#A94B1C] active:scale-[0.99]"
          >
            Start clinic setup
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="flex items-center gap-2 md:hidden">
          <Link
            href="/register"
            className="inline-flex min-h-[36px] items-center rounded-[9px] bg-[#C65D25] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#A94B1C]"
          >
            Create clinic
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="landing-mobile-nav"
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-[#E8E3DD] bg-white text-[#202020] hover:bg-[#FAF8F5] cursor-pointer"
          >
            {mobileOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div
          id="landing-mobile-nav"
          className="border-t border-[#E8E3DD] bg-white px-4 pb-5 pt-3 md:hidden"
        >
          <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
            {navLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[44px] items-center rounded-[10px] px-3 text-sm font-semibold text-[#202020] hover:bg-[#FAF8F5]"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <div className="mt-3 grid grid-cols-1 gap-2.5 border-t border-[#E8E3DD] pt-3 sm:grid-cols-2">
            <Link
              href="/login"
              onClick={() => setMobileOpen(false)}
              className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] border border-[#E8E3DD] bg-white px-4 text-sm font-semibold text-[#202020] hover:bg-[#F1ECE5]"
            >
              Doctor &amp; staff sign in
            </Link>
            <Link
              href="/register"
              onClick={() => setMobileOpen(false)}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[10px] bg-[#C65D25] px-4 text-sm font-semibold text-white hover:bg-[#A94B1C]"
            >
              Start clinic setup
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}

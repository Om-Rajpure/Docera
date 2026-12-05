import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { SocialLinksRow } from "@/components/landing/SocialLinksRow";
import { DoceraLogo } from "@/components/primitives/DoceraLogo";
import { OS7_BRAND, OS7_SOCIAL_LINKS } from "@/config/brand";

const navigationLinks = [
  { href: "/", label: "Home" },
  { href: "/#features", label: "Features" },
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#for-clinics", label: "For Clinics" },
  { href: "/#faq", label: "FAQ" },
  { href: "/login", label: "Sign in" },
];

const productLinks = [
  { href: "/#overview", label: "Clinic Management" },
  { href: "/#features", label: "Online Appointments" },
  { href: "/#showcase", label: "Patient Queue" },
  { href: "/#features", label: "Walk-in Registration" },
  { href: "/#patient-experience", label: "QR Check-in" },
  { href: "/#for-clinics", label: "Doctor & Staff Management" },
];

export function LandingFooter() {
  return (
    <footer className="w-full border-t border-white/[0.12] bg-[#202020] text-[#F4F2EF]">
      <div className="mx-auto max-w-6xl px-4 pt-14 pb-8 sm:px-6 sm:pt-16 sm:pb-10">
        {/* Main 4-Column Footer */}
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.45fr_0.9fr_1.05fr_1.15fr] lg:gap-10">
          {/* Column 1 — Brand */}
          <div className="space-y-4 sm:col-span-2 lg:col-span-1">
            <Link
              href="/"
              className="inline-flex items-center gap-3 rounded-[10px] focus-visible:outline-offset-4"
              aria-label="Docera home"
            >
              <DoceraLogo variant="emblem" size="md" tone="dark" />
              <div>
                <span className="block text-base font-bold tracking-tight text-[#F4F2EF]">
                  Docera
                </span>
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#E9A66B]">
                  An OS7 Product
                </span>
              </div>
            </Link>

            <p className="max-w-sm text-sm leading-relaxed text-[#B5B1AC]">
              Calm clinic management and unified digital patient queues for solo doctors,
              clinics, and care teams—connecting online bookings, QR check-ins, and walk-ins.
            </p>

            <div className="inline-flex items-center gap-2 rounded-[10px] border border-white/[0.12] bg-white/[0.03] px-3.5 py-2 text-xs text-[#B5B1AC]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#C65D25]" aria-hidden="true" />
              <span>
                Built by{" "}
                <a
                  href={OS7_BRAND.websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#F4F2EF] transition-colors hover:text-[#C65D25]"
                >
                  {OS7_BRAND.name}
                </a>{" "}
                — Practical healthcare workflow software
              </span>
            </div>
          </div>

          {/* Column 2 — Navigation */}
          <div className="space-y-3.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#F4F2EF]">
              Navigation
            </h2>
            <ul className="space-y-2.5 text-sm text-[#B5B1AC]">
              {navigationLinks.map((item) => (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    className="inline-flex min-h-[28px] items-center transition-colors hover:text-[#C65D25]"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3 — Product */}
          <div className="space-y-3.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#F4F2EF]">
              Product
            </h2>
            <ul className="space-y-2.5 text-sm text-[#B5B1AC]">
              {productLinks.map((item) => (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    className="inline-flex min-h-[28px] items-center transition-colors hover:text-[#C65D25]"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 4 — Connect & OS7 Attribution */}
          <div className="space-y-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#F4F2EF]">
              Connect
            </h2>

            <div className="space-y-2 text-sm text-[#B5B1AC]">
              <p className="text-xs leading-relaxed text-[#B5B1AC]">
                {OS7_BRAND.summary}
              </p>
              <div className="flex flex-col gap-2 pt-1">
                <a
                  href={OS7_BRAND.websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-[#F4F2EF] transition-colors hover:text-[#C65D25]"
                >
                  <span>Discover OS7 (os7.in)</span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-[#C65D25]" aria-hidden="true" />
                </a>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#B5B1AC] transition-colors hover:text-[#C65D25]"
                >
                  Create your clinic
                </Link>
                <Link
                  href="/admin/login"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#B5B1AC] transition-colors hover:text-[#C65D25]"
                >
                  OS7 Operations
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* Horizontal Divider */}
        <div className="mt-12 border-t border-white/[0.12] pt-7">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#B5B1AC]">
              <p>© {new Date().getFullYear()} Docera. An OS7 Product.</p>
              <Link href="/privacy" className="transition-colors hover:text-[#F4F2EF]">
                Privacy Policy
              </Link>
              <Link href="/terms" className="transition-colors hover:text-[#F4F2EF]">
                Terms &amp; Conditions
              </Link>
            </div>

            <div className="flex flex-col gap-2 sm:items-end">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#B5B1AC]/80">
                Built by OS7
              </span>
              <SocialLinksRow links={OS7_SOCIAL_LINKS} />
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}

import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { DoceraLogo } from "@/components/primitives/DoceraLogo";

export function LandingFooter() {
  return (
    <>
      {/* Subtle About OS7 Section */}
      <section
        aria-labelledby="about-os7-heading"
        className="border-t border-[#E8E3DD] bg-[#FAF8F5] py-12"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col justify-between gap-6 rounded-[16px] border border-[#E8E3DD] bg-white p-6 sm:p-8 lg:flex-row lg:items-center">
            <div className="max-w-2xl space-y-2">
              <p
                id="about-os7-heading"
                className="text-xs font-bold uppercase tracking-wider text-[#A94B1C]"
              >
                Built by OS7
              </p>
              <p className="text-sm leading-relaxed text-[#202020]">
                OS7 is a software and digital transformation studio focused on building practical
                digital products, intelligent applications, and technology-driven solutions.
              </p>
              <p className="text-sm leading-relaxed text-[#716A63]">
                Docera is part of our mission to simplify everyday workflows through thoughtfully
                designed technology.
              </p>
            </div>
            <div className="shrink-0">
              <a
                href="https://os7.in"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#E8E3DD] bg-[#FAF8F5] px-4 py-2.5 text-sm font-semibold text-[#202020] transition-colors hover:border-[#CFC6BC] hover:bg-[#F1ECE5]"
              >
                Discover OS7
                <ArrowUpRight className="h-4 w-4 text-[#C65D25]" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Main Footer */}
      <footer className="border-t border-[#E8E3DD] bg-white">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-4 sm:col-span-2 lg:col-span-1">
              <Link href="/" className="inline-flex items-center" aria-label="Docera home">
                <DoceraLogo variant="emblem" size="md" tone="light" />
              </Link>
              <p className="max-w-xs text-sm leading-relaxed text-[#716A63]">
                Calm clinic management and unified digital patient queues for solo doctors, clinics,
                and care teams.
              </p>
            </div>

            <div className="space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#202020]">
                Product
              </h2>
              <ul className="space-y-2.5 text-sm text-[#716A63]">
                <li>
                  <a href="#overview" className="transition-colors hover:text-[#202020]">
                    Product overview
                  </a>
                </li>
                <li>
                  <a href="#how-it-works" className="transition-colors hover:text-[#202020]">
                    How it works
                  </a>
                </li>
                <li>
                  <a href="#features" className="transition-colors hover:text-[#202020]">
                    Features
                  </a>
                </li>
                <li>
                  <a href="#for-clinics" className="transition-colors hover:text-[#202020]">
                    For clinics
                  </a>
                </li>
                <li>
                  <a href="#faq" className="transition-colors hover:text-[#202020]">
                    FAQ
                  </a>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#202020]">
                Account &amp; Workspace
              </h2>
              <ul className="space-y-2.5 text-sm text-[#716A63]">
                <li>
                  <Link href="/register" className="transition-colors hover:text-[#202020]">
                    Create your clinic
                  </Link>
                </li>
                <li>
                  <Link href="/login" className="transition-colors hover:text-[#202020]">
                    Doctor &amp; staff sign in
                  </Link>
                </li>
                <li>
                  <Link href="/forgot-password" className="transition-colors hover:text-[#202020]">
                    Reset password
                  </Link>
                </li>
                <li>
                  <Link href="/admin/login" className="transition-colors hover:text-[#202020]">
                    OS7 Operations
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#202020]">
                Parent Studio
              </h2>
              <ul className="space-y-2.5 text-sm text-[#716A63]">
                <li>
                  <a
                    href="https://os7.in"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 transition-colors hover:text-[#202020]"
                  >
                    OS7 Studio
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </li>
                <li>
                  <a href="#trust" className="transition-colors hover:text-[#202020]">
                    Privacy &amp; access model
                  </a>
                </li>
                <li>
                  <a href="#patient-experience" className="transition-colors hover:text-[#202020]">
                    Patient browser experience
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-[#E8E3DD] pt-6 text-xs text-[#716A63] sm:flex-row sm:items-center">
            <p>© {new Date().getFullYear()} Docera. Built and owned by OS7.</p>
            <p>Smarter Clinic Management — Designed for calm waiting rooms.</p>
          </div>
        </div>
      </footer>
    </>
  );
}

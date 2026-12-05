import type { Metadata } from "next";
import Link from "next/link";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { LandingNavbar } from "@/components/landing/LandingNavbar";

export const metadata: Metadata = {
  title: "Terms & Conditions",
  description: "Terms of use for Docera clinic workspace and patient queue services.",
};

export default function TermsPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] text-[#202020]">
      <LandingNavbar />

      <main className="flex-1 mx-auto w-full max-w-3xl px-4 py-12 sm:px-6 sm:py-16 space-y-8">
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[#A94B1C]">
            Platform Usage
          </p>
          <h1 className="text-3xl font-bold text-[#202020]">Terms &amp; Conditions</h1>
          <p className="text-sm text-[#716A63]">
            Applicable to clinic operators, staff members, and public booking visitors using Docera.
          </p>
        </div>

        <div className="space-y-6 rounded-[16px] border border-[#E8E3DD] bg-white p-6 sm:p-8 text-sm leading-relaxed text-[#716A63]">
          <section className="space-y-2">
            <h2 className="text-base font-bold text-[#202020]">1. Scope of service</h2>
            <p>
              Docera provides digital queue management, online booking request intake, QR check-in
              links, and clinic workflow tools. Docera does not provide medical advice, diagnosis,
              or clinical care; participating clinics remain responsible for consultations and patient
              communication.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-[#202020]">2. Clinic accounts &amp; access</h2>
            <p>
              Clinic owners are responsible for accurate clinic profile information, operating hours,
              and managing staff permissions for invited doctors and receptionists within their
              workspace.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-[#202020]">3. Patient booking &amp; tokens</h2>
            <p>
              Submitting an online booking request or receiving a queue token is subject to the
              clinic&apos;s published hours, queue availability, and approval settings. Patients may
              cancel pending requests or waiting tokens via their tracking link before being called.
            </p>
          </section>

          <div className="pt-2 border-t border-[#E8E3DD]">
            <Link href="/" className="text-sm font-semibold text-[#A94B1C] hover:underline">
              ← Back to Docera home
            </Link>
          </div>
        </div>
      </main>

      <LandingFooter />
    </div>
  );
}

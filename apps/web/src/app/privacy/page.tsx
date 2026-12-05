import type { Metadata } from "next";
import Link from "next/link";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { LandingNavbar } from "@/components/landing/LandingNavbar";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How Docera handles clinic workspace data and privacy-safe patient queue links.",
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] text-[#202020]">
      <LandingNavbar />

      <main className="flex-1 mx-auto w-full max-w-3xl px-4 py-12 sm:px-6 sm:py-16 space-y-8">
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[#A94B1C]">
            Privacy &amp; Data Boundaries
          </p>
          <h1 className="text-3xl font-bold text-[#202020]">Privacy Policy</h1>
          <p className="text-sm text-[#716A63]">
            Docera is a clinic queue and appointment workflow platform built by OS7.
          </p>
        </div>

        <div className="space-y-6 rounded-[16px] border border-[#E8E3DD] bg-white p-6 sm:p-8 text-sm leading-relaxed text-[#716A63]">
          <section className="space-y-2">
            <h2 className="text-base font-bold text-[#202020]">1. Patient queue information</h2>
            <p>
              When patients request a queue token online or via a clinic QR code, Docera collects
              only the name and contact number needed for the clinic to manage the visit. Walk-in
              registrations created at the clinic desk do not require a patient phone number.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-[#202020]">2. Privacy-safe tracking links</h2>
            <p>
              Public patient tracking links use opaque, high-entropy tokens stored as cryptographic
              hashes and return only the clinic name, your token number, queue status, people ahead,
              and currently called token. Other patients&apos; names and phone numbers are never
              exposed on public tracking screens.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-[#202020]">3. Notification consent</h2>
            <p>
              Consent for WhatsApp service updates is captured explicitly and separately during
              online booking. Patients can still request a token and track their turn in the browser
              without granting messaging consent.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-[#202020]">4. Clinic workspace isolation</h2>
            <p>
              Doctor and clinic staff accounts are protected with Argon2id password hashing,
              HttpOnly session cookies, and clinic-scoped role permissions with audit logging for
              administrative and queue actions.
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

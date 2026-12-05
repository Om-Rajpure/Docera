import {
  ArrowRight,
  Building2,
  CalendarCheck2,
  CheckCircle2,
  EyeOff,
  FileCheck2,
  KeyRound,
  ListOrdered,
  Lock,
  QrCode,
  ShieldCheck,
  Smartphone,
  Stethoscope,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import Link from "next/link";
import { FeatureCatalog } from "@/components/landing/FeatureCatalog";
import { HeroQueuePreview } from "@/components/landing/HeroQueuePreview";
import { LandingFaq } from "@/components/landing/LandingFaq";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { LandingNavbar } from "@/components/landing/LandingNavbar";
import { ProductShowcase } from "@/components/landing/ProductShowcase";
import { RevealOnScroll } from "@/components/landing/RevealOnScroll";

const overviewPillars = [
  {
    icon: ListOrdered,
    title: "Live patient queues",
    description:
      "Manage waiting, called, skipped, and completed patients in one shared daily queue session.",
  },
  {
    icon: CalendarCheck2,
    title: "Online & QR requests",
    description:
      "Accept remote booking requests from your clinic link or waiting-room QR code with approval control.",
  },
  {
    icon: UserPlus,
    title: "Walk-ins without phones",
    description:
      "Register walk-in patients directly at the desk—even when a patient does not carry a mobile phone.",
  },
  {
    icon: Users,
    title: "Doctor & staff workspace",
    description:
      "Work solo or invite receptionists and doctors with role-scoped clinic permissions.",
  },
];

const howItWorksSteps = [
  {
    step: "01",
    icon: Building2,
    title: "Set up your clinic",
    points: [
      "Register your clinic profile and operating hours.",
      "Configure doctor and optional receptionist access.",
      "Set booking approval, walk-in, and token preferences.",
    ],
  },
  {
    step: "02",
    icon: QrCode,
    title: "Patients join the queue",
    points: [
      "Patients request appointments online via your clinic link.",
      "Arriving visitors scan your waiting-room QR code.",
      "Staff or doctors register walk-in patients at the desk.",
    ],
  },
  {
    step: "03",
    icon: Stethoscope,
    title: "Manage consultations",
    points: [
      "View the live unified queue across every channel.",
      "Call the next patient in one tap and track active visits.",
      "Keep patients informed of their turn in their browser.",
    ],
  },
];

const clinicPersonas = [
  {
    icon: Stethoscope,
    title: "Solo doctors",
    summary: "Run your entire consultation queue yourself without hiring extra desk staff.",
    detail:
      "Open today's session in seconds, add walk-ins, review booking requests, and advance patients with one tap.",
  },
  {
    icon: Building2,
    title: "Small clinics",
    summary: "Replace paper registers and crowded reception counters with one calm source of truth.",
    detail:
      "Everyone at the clinic sees the exact same token order, whether a patient booked online or walked in.",
  },
  {
    icon: Users,
    title: "Multi-doctor clinics",
    summary: "Coordinate care teams across shared clinic operations, bookings, and schedules.",
    detail:
      "Invite multiple doctors and clinic admins into the same clinic workspace with clear operational history.",
  },
  {
    icon: UserCheck,
    title: "Receptionists & clinic staff",
    summary: "Handle intake, booking screening, and queue flow with scoped access.",
    detail:
      "Grant basic desk permissions or full queue operator controls without exposing clinic-wide ownership settings.",
  },
];

const patientBenefits = [
  {
    icon: Smartphone,
    title: "No mandatory app installation",
    description:
      "Patients never have to download an app or remember a password—everything works in their mobile browser.",
  },
  {
    icon: CalendarCheck2,
    title: "Easy online booking",
    description:
      "Patients open your clinic link, submit their name and mobile number, and see confirmation status right away.",
  },
  {
    icon: QrCode,
    title: "QR-based check-in",
    description:
      "Display your printable Docera QR poster at reception so arriving patients can scan and request a token in seconds.",
  },
  {
    icon: ListOrdered,
    title: "Clear token & queue visibility",
    description:
      "Live browser tracking displays the patient's token number, how many people are ahead, and which token is called now.",
  },
];

const trustPillars = [
  {
    icon: EyeOff,
    title: "Privacy-safe public tracking",
    description:
      "Patient tracking links return only the clinic name, that patient's token, queue status, people ahead, and the currently called number—never other patients' names or phone numbers.",
  },
  {
    icon: KeyRound,
    title: "Hashed, unguessable links",
    description:
      "Patient tracking tokens are high-entropy opaque links stored as cryptographic hashes, served with no-referrer and no-store cache headers.",
  },
  {
    icon: FileCheck2,
    title: "Explicit notification consent",
    description:
      "WhatsApp service-update consent is captured separately during online booking and is never forced to submit a visit request.",
  },
  {
    icon: Lock,
    title: "Role-scoped access & audit logs",
    description:
      "Staff accounts use Argon2id password hashing, HttpOnly session cookies, clinic-level tenant isolation, and append-only operational audit logs.",
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] text-[#202020]">
      <LandingNavbar />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-[#E8E3DD] bg-[#FAF8F5]">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-12 lg:gap-12 lg:py-20">
            <div className="space-y-6 lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#E8E3DD] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#716A63]">
                <span className="h-2 w-2 rounded-full bg-[#C65D25]" aria-hidden="true" />
                Digital clinic management &amp; patient queues
              </div>

              <h1 className="font-editorial italic font-bold tracking-[-0.025em] text-[#202020] text-[2.35rem] leading-[1.06] sm:text-[3.3rem] lg:text-[3.85rem] lg:leading-[1.04]">
                Calm, predictable{" "}
                <span className="text-[#C65D25]">clinic queues</span>{" "}
                for doctors &amp;{" "}
                <span className="text-[#C65D25]">patients.</span>
              </h1>

              <p className="text-base leading-relaxed text-[#716A63] sm:text-lg">
                Run daily clinic operations from one calm workspace. Manage online appointment
                requests, waiting-room QR check-ins, phone-optional walk-in registration, real-time
                queue tracking, and doctor &amp; staff access without paper registers or noisy
                crowds.
              </p>

              <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:flex-wrap sm:items-center">
                <Link
                  href="/register"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[10px] bg-[#C65D25] px-6 text-[15px] font-semibold text-white transition-all hover:bg-[#A94B1C] active:scale-[0.99]"
                >
                  Create your clinic
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/login"
                  className="inline-flex min-h-[48px] items-center justify-center rounded-[10px] border border-[#E8E3DD] bg-white px-6 text-[15px] font-semibold text-[#202020] transition-colors hover:bg-[#F1ECE5]"
                >
                  Doctor &amp; staff sign in
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs font-medium text-[#716A63]">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#166534]" aria-hidden="true" />
                  Built for solo doctors &amp; teams
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#166534]" aria-hidden="true" />
                  Walk-ins without phones supported
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#166534]" aria-hidden="true" />
                  No patient app required
                </span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <HeroQueuePreview />
            </div>
          </div>
        </section>

        {/* A. Product Overview */}
        <section id="overview" className="scroll-mt-20 bg-white py-16 sm:py-20 border-b border-[#E8E3DD]">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <RevealOnScroll>
              <div className="max-w-3xl space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-[#A94B1C]">
                  Product Overview
                </p>
                <h2 className="text-2xl font-bold tracking-tight text-[#202020] sm:text-4xl">
                  One clinic platform for queues, bookings, walk-ins, and staff.
                </h2>
                <p className="text-base leading-relaxed text-[#716A63]">
                  Instead of juggling separate appointment notebooks, verbal token numbers, and
                  crowded reception desks, Docera connects every intake path into a single live
                  clinic workflow that doctors and staff can operate from any screen.
                </p>
              </div>
            </RevealOnScroll>

            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {overviewPillars.map((pillar, idx) => {
                const Icon = pillar.icon;
                return (
                  <RevealOnScroll key={pillar.title} delayMs={idx * 60}>
                    <article className="h-full rounded-[14px] border border-[#E8E3DD] bg-[#FAF8F5] p-6 transition-colors hover:border-[#CFC6BC] hover:bg-white">
                      <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-white text-[#C65D25] border border-[#E8E3DD]">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <h3 className="text-base font-bold text-[#202020]">{pillar.title}</h3>
                      <p className="mt-2 text-sm leading-relaxed text-[#716A63]">
                        {pillar.description}
                      </p>
                    </article>
                  </RevealOnScroll>
                );
              })}
            </div>
          </div>
        </section>

        {/* B. How Docera Works */}
        <section id="how-it-works" className="scroll-mt-20 py-16 sm:py-20 border-b border-[#E8E3DD]">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <RevealOnScroll>
              <div className="max-w-2xl space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-[#A94B1C]">
                  How Docera Works
                </p>
                <h2 className="text-2xl font-bold tracking-tight text-[#202020] sm:text-4xl">
                  From clinic setup to calm consultations in three steps.
                </h2>
                <p className="text-base leading-relaxed text-[#716A63]">
                  Start operating in minutes with guided onboarding, a ready-to-share clinic page,
                  and a live queue designed for real-world waiting rooms.
                </p>
              </div>
            </RevealOnScroll>

            <div className="mt-12 grid gap-6 lg:grid-cols-3">
              {howItWorksSteps.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <RevealOnScroll key={item.step} delayMs={idx * 80}>
                    <article className="relative flex h-full flex-col rounded-[16px] border border-[#E8E3DD] bg-white p-6 sm:p-7 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#CFC6BC] motion-reduce:hover:translate-y-0">
                      <div className="flex items-center justify-between">
                        <div className="inline-flex h-11 w-11 items-center justify-center rounded-[12px] bg-[#FDF3EC] text-[#C65D25]">
                          <Icon className="h-5 w-5" aria-hidden="true" />
                        </div>
                        <span className="font-token rounded-full border border-[#E8E3DD] bg-[#FAF8F5] px-3 py-1 text-xs font-bold text-[#716A63]">
                          Step {item.step}
                        </span>
                      </div>

                      <h3 className="mt-5 text-xl font-bold text-[#202020]">{item.title}</h3>

                      <ul className="mt-4 space-y-2.5 text-sm text-[#716A63]">
                        {item.points.map((point) => (
                          <li key={point} className="flex items-start gap-2.5">
                            <CheckCircle2
                              className="mt-0.5 h-4 w-4 shrink-0 text-[#C65D25]"
                              aria-hidden="true"
                            />
                            <span>{point}</span>
                          </li>
                        ))}
                      </ul>
                    </article>
                  </RevealOnScroll>
                );
              })}
            </div>
          </div>
        </section>

        {/* C. Comprehensive Features */}
        <section id="features" className="scroll-mt-20 bg-white py-16 sm:py-20 border-b border-[#E8E3DD]">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-10">
            <RevealOnScroll>
              <div className="max-w-2xl space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-[#A94B1C]">
                  Core Capabilities
                </p>
                <h2 className="text-2xl font-bold tracking-tight text-[#202020] sm:text-4xl">
                  Everything needed to run daily clinic queues smoothly.
                </h2>
                <p className="text-base leading-relaxed text-[#716A63]">
                  Every feature in Docera is built around reliable outpatient flow—without bloated
                  workflows or unnecessary complexity.
                </p>
              </div>
            </RevealOnScroll>

            <RevealOnScroll delayMs={60}>
              <FeatureCatalog />
            </RevealOnScroll>
          </div>
        </section>

        {/* D. Product Interface Showcase */}
        <section id="showcase" className="scroll-mt-20 py-16 sm:py-20 border-b border-[#E8E3DD]">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-10">
            <RevealOnScroll>
              <div className="max-w-2xl space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-[#A94B1C]">
                  Inside Docera
                </p>
                <h2 className="text-2xl font-bold tracking-tight text-[#202020] sm:text-4xl">
                  Explore the workspace for doctors, receptionists, and patients.
                </h2>
                <p className="text-base leading-relaxed text-[#716A63]">
                  Switch between the clinic overview, live queue, booking approval queue, and the
                  patient&apos;s live tracking screen.
                </p>
              </div>
            </RevealOnScroll>

            <RevealOnScroll delayMs={80}>
              <ProductShowcase />
            </RevealOnScroll>
          </div>
        </section>

        {/* E. Designed for Every Clinic */}
        <section id="for-clinics" className="scroll-mt-20 bg-white py-16 sm:py-20 border-b border-[#E8E3DD]">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <RevealOnScroll>
              <div className="max-w-2xl space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-[#A94B1C]">
                  Designed for Every Clinic
                </p>
                <h2 className="text-2xl font-bold tracking-tight text-[#202020] sm:text-4xl">
                  Flexible enough for a solo practice or a busy care team.
                </h2>
                <p className="text-base leading-relaxed text-[#716A63]">
                  Adopt Docera at the pace your clinic works—start solo on day one and invite
                  receptionists or colleagues whenever you need extra hands.
                </p>
              </div>
            </RevealOnScroll>

            <div className="mt-10 grid gap-5 sm:grid-cols-2">
              {clinicPersonas.map((persona, idx) => {
                const Icon = persona.icon;
                return (
                  <RevealOnScroll key={persona.title} delayMs={idx * 60}>
                    <article className="h-full rounded-[16px] border border-[#E8E3DD] bg-[#FAF8F5] p-6 sm:p-7 transition-colors hover:border-[#CFC6BC] hover:bg-white">
                      <div className="flex items-center gap-3">
                        <div className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#FDF3EC] text-[#C65D25]">
                          <Icon className="h-5 w-5" aria-hidden="true" />
                        </div>
                        <h3 className="text-lg font-bold text-[#202020]">{persona.title}</h3>
                      </div>
                      <p className="mt-3 text-sm font-semibold text-[#202020]">{persona.summary}</p>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#716A63]">
                        {persona.detail}
                      </p>
                    </article>
                  </RevealOnScroll>
                );
              })}
            </div>
          </div>
        </section>

        {/* F. Patient Experience (Visually Distinct Contrast Band) */}
        <section id="patient-experience" className="scroll-mt-20 py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <RevealOnScroll>
              <div className="rounded-[22px] bg-[#202020] px-6 py-10 text-white sm:px-10 sm:py-14 lg:grid lg:grid-cols-12 lg:items-center lg:gap-10">
                <div className="space-y-6 lg:col-span-7">
                  <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1 text-xs font-semibold text-[#E9A66B]">
                    Patient Experience
                  </div>
                  <h2 className="text-2xl font-bold tracking-tight text-white sm:text-4xl">
                    Clear turns for patients, right in their mobile browser.
                  </h2>
                  <p className="text-base leading-relaxed text-white/75">
                    Patients shouldn&apos;t have to install an app just to see a doctor. Docera
                    gives every visitor transparent token status so waiting rooms stay calm and
                    predictable.
                  </p>

                  <div className="grid gap-4 sm:grid-cols-2 pt-2">
                    {patientBenefits.map((benefit) => {
                      const Icon = benefit.icon;
                      return (
                        <div
                          key={benefit.title}
                          className="rounded-[14px] border border-white/10 bg-white/5 p-4"
                        >
                          <Icon className="h-5 w-5 text-[#E9A66B]" aria-hidden="true" />
                          <h3 className="mt-3 text-sm font-bold text-white">{benefit.title}</h3>
                          <p className="mt-1 text-xs leading-relaxed text-white/70">
                            {benefit.description}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-8 lg:col-span-5 lg:mt-0">
                  <div className="mx-auto max-w-sm rounded-[18px] bg-white p-6 text-[#202020] shadow-xl space-y-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#202020]">Clinic QR &amp; Token Flow</span>
                      <span className="rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#166534]">
                        Browser only
                      </span>
                    </div>

                    <div className="rounded-[12px] border border-[#E8E3DD] bg-[#FAF8F5] p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#716A63]">
                          1. Scan QR or open link
                        </span>
                        <span className="font-token text-xs font-bold text-[#C65D25]">
                          /c/your-clinic
                        </span>
                      </div>
                      <div className="flex items-center justify-between border-t border-[#E8E3DD] pt-2.5">
                        <span className="text-xs font-semibold text-[#716A63]">
                          2. Receive token
                        </span>
                        <span className="font-token text-sm font-bold text-[#202020]">#24</span>
                      </div>
                      <div className="flex items-center justify-between border-t border-[#E8E3DD] pt-2.5">
                        <span className="text-xs font-semibold text-[#716A63]">
                          3. Track people ahead
                        </span>
                        <span className="rounded-full bg-[#FDF3EC] px-2.5 py-0.5 text-xs font-bold text-[#A94B1C]">
                          3 ahead
                        </span>
                      </div>
                    </div>

                    <p className="text-xs leading-relaxed text-[#716A63]">
                      Patients can also cancel their pending request or waiting token directly from
                      their private link if plans change.
                    </p>
                  </div>
                </div>
              </div>
            </RevealOnScroll>
          </div>
        </section>

        {/* G. Privacy & Trust */}
        <section id="trust" className="scroll-mt-20 bg-white py-16 sm:py-20 border-y border-[#E8E3DD]">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <RevealOnScroll>
              <div className="max-w-2xl space-y-3">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#A94B1C]">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  Privacy &amp; Trust
                </div>
                <h2 className="text-2xl font-bold tracking-tight text-[#202020] sm:text-4xl">
                  Thoughtful data boundaries built into every queue link.
                </h2>
                <p className="text-base leading-relaxed text-[#716A63]">
                  Docera keeps public patient views intentionally minimal and separates clinic
                  operations behind role-scoped access controls.
                </p>
              </div>
            </RevealOnScroll>

            <div className="mt-10 grid gap-5 sm:grid-cols-2">
              {trustPillars.map((pillar, idx) => {
                const Icon = pillar.icon;
                return (
                  <RevealOnScroll key={pillar.title} delayMs={idx * 60}>
                    <article className="h-full rounded-[14px] border border-[#E8E3DD] bg-[#FAF8F5] p-6">
                      <div className="flex items-start gap-4">
                        <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-white text-[#C65D25] border border-[#E8E3DD]">
                          <Icon className="h-5 w-5" aria-hidden="true" />
                        </div>
                        <div>
                          <h3 className="text-base font-bold text-[#202020]">{pillar.title}</h3>
                          <p className="mt-1.5 text-sm leading-relaxed text-[#716A63]">
                            {pillar.description}
                          </p>
                        </div>
                      </div>
                    </article>
                  </RevealOnScroll>
                );
              })}
            </div>
          </div>
        </section>

        {/* H. FAQ Section */}
        <section id="faq" className="scroll-mt-20 py-16 sm:py-20 border-b border-[#E8E3DD]">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 space-y-10">
            <RevealOnScroll>
              <div className="space-y-3 text-center">
                <p className="text-xs font-bold uppercase tracking-wider text-[#A94B1C]">
                  Frequently Asked Questions
                </p>
                <h2 className="text-2xl font-bold tracking-tight text-[#202020] sm:text-4xl">
                  Common questions from clinics and doctors.
                </h2>
                <p className="mx-auto max-w-2xl text-base text-[#716A63]">
                  Clear answers about clinic setup, patient bookings, walk-ins, and team access.
                </p>
              </div>
            </RevealOnScroll>

            <RevealOnScroll delayMs={60}>
              <LandingFaq />
            </RevealOnScroll>
          </div>
        </section>

        {/* I. Final CTA Section */}
        <section className="bg-white py-16 sm:py-20">
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <RevealOnScroll>
              <div className="rounded-[20px] border border-[#E9A66B] bg-[#FDF3EC] px-6 py-12 text-center sm:px-12 sm:py-14">
                <h2 className="text-2xl font-bold tracking-tight text-[#202020] sm:text-4xl">
                  Your clinic deserves a calmer way to work.
                </h2>
                <p className="mx-auto mt-3 max-w-xl text-base text-[#716A63] sm:text-lg">
                  Bring appointments, walk-ins, and patient queues together with Docera.
                </p>
                <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
                  <Link
                    href="/register"
                    className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#C65D25] px-7 text-[15px] font-semibold text-white transition-all hover:bg-[#A94B1C] active:scale-[0.99] sm:w-auto"
                  >
                    Get started with Docera
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  <Link
                    href="/login"
                    className="inline-flex min-h-[48px] w-full items-center justify-center rounded-[10px] border border-[#E8E3DD] bg-white px-6 text-[15px] font-semibold text-[#202020] transition-colors hover:bg-[#F1ECE5] sm:w-auto"
                  >
                    Doctor &amp; staff sign in
                  </Link>
                </div>
              </div>
            </RevealOnScroll>
          </div>
        </section>
      </main>

      <LandingFooter />
    </div>
  );
}

"use client";

import {
  Activity,
  CalendarCheck2,
  Hash,
  LayoutDashboard,
  ListOrdered,
  Play,
  QrCode,
  Settings,
  ShieldCheck,
  Smartphone,
  UserPlus,
  Users,
} from "lucide-react";
import { useState, type ComponentType } from "react";

type FeatureCategory = "all" | "queue" | "patient" | "clinic";

interface FeatureItem {
  title: string;
  description: string;
  category: Exclude<FeatureCategory, "all">;
  icon: ComponentType<{ className?: string }>;
}

const FEATURES: FeatureItem[] = [
  {
    title: "Unified patient queue",
    description:
      "Online bookings, QR check-ins, and walk-ins share a single ordered queue so reception and doctors always see the same list.",
    category: "queue",
    icon: ListOrdered,
  },
  {
    title: "Online appointment booking",
    description:
      "Share your public clinic link (/c/your-clinic) so patients can request a visit before arriving—with manual approval or auto-confirm.",
    category: "patient",
    icon: CalendarCheck2,
  },
  {
    title: "Walk-in registration",
    description:
      "Register walk-in patients at the front desk or doctor screen in seconds—mobile phone numbers are completely optional.",
    category: "queue",
    icon: UserPlus,
  },
  {
    title: "QR-based patient check-in",
    description:
      "Generate, download, and print a waiting-room QR poster so arriving patients can scan and request a token straight from their phone.",
    category: "patient",
    icon: QrCode,
  },
  {
    title: "Sequential token generation",
    description:
      "Collision-free token numbers are assigned atomically per queue session, with optional custom clinic prefixes like A-001.",
    category: "queue",
    icon: Hash,
  },
  {
    title: "Real-time queue status",
    description:
      "Live WebSocket updates keep clinic staff screens and patient tracking pages synchronized as consultations move forward.",
    category: "queue",
    icon: Activity,
  },
  {
    title: "Next-patient calling",
    description:
      "Advance consultations in one tap with Next Patient, or use granular actions to call, start, complete, skip, recall, or mark no-show.",
    category: "queue",
    icon: Play,
  },
  {
    title: "Doctor dashboard & history",
    description:
      "Monitor the current token, waiting count, pending booking requests, and historical session totals from one overview screen.",
    category: "clinic",
    icon: LayoutDashboard,
  },
  {
    title: "Staff & receptionist access",
    description:
      "Invite doctors or receptionists by link with role-based permissions, or run the entire clinic alone with zero extra accounts.",
    category: "clinic",
    icon: Users,
  },
  {
    title: "Clinic configuration",
    description:
      "Set weekly operating hours, public instructions, booking approval mode, walk-in rules, and session pause/resume controls.",
    category: "clinic",
    icon: Settings,
  },
  {
    title: "Patient queue tracking",
    description:
      "Patients receive a private tracking link showing their token, current status, people ahead, and the currently called number.",
    category: "patient",
    icon: ShieldCheck,
  },
  {
    title: "Mobile-friendly patient experience",
    description:
      "Designed for mobile browsers so patients can request tokens, track turns, or cancel without installing an app or creating an account.",
    category: "patient",
    icon: Smartphone,
  },
];

const CATEGORIES: Array<{ id: FeatureCategory; label: string }> = [
  { id: "all", label: "All capabilities" },
  { id: "queue", label: "Queue & desk" },
  { id: "patient", label: "Patient access" },
  { id: "clinic", label: "Clinic & team" },
];

export function FeatureCatalog() {
  const [activeCategory, setActiveCategory] = useState<FeatureCategory>("all");

  const visibleFeatures =
    activeCategory === "all"
      ? FEATURES
      : FEATURES.filter((item) => item.category === activeCategory);

  return (
    <div className="space-y-8">
      <div
        className="flex flex-wrap items-center gap-2"
        role="tablist"
        aria-label="Filter product capabilities"
      >
        {CATEGORIES.map((category) => {
          const selected = activeCategory === category.id;
          return (
            <button
              key={category.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveCategory(category.id)}
              className={`min-h-[38px] rounded-full border px-4 text-xs font-semibold transition-all cursor-pointer ${
                selected
                  ? "border-[#202020] bg-[#202020] text-white"
                  : "border-[#E8E3DD] bg-white text-[#716A63] hover:border-[#CFC6BC] hover:text-[#202020]"
              }`}
            >
              {category.label}
            </button>
          );
        })}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {visibleFeatures.map((feature) => {
          const Icon = feature.icon;
          return (
            <article
              key={feature.title}
              className="group rounded-[14px] border border-[#E8E3DD] bg-white p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#CFC6BC] hover:shadow-[0_12px_30px_-20px_rgba(32,32,32,0.22)] motion-reduce:hover:translate-y-0"
            >
              <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#FDF3EC] text-[#C65D25] transition-colors group-hover:bg-[#C65D25] group-hover:text-white">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="text-base font-bold text-[#202020]">{feature.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#716A63]">{feature.description}</p>
            </article>
          );
        })}
      </div>
    </div>
  );
}

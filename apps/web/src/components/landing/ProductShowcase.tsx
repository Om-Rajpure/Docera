"use client";

import {
  Check,
  ClipboardList,
  LayoutDashboard,
  ListOrdered,
  Play,
  QrCode,
  Smartphone,
  UserPlus,
  Wifi,
  X,
} from "lucide-react";
import { useState } from "react";
import { StatusBadge } from "@/components/data-display/StatusBadge";

type ShowcaseTab = "dashboard" | "queue" | "bookings" | "patient";

const TABS: Array<{
  id: ShowcaseTab;
  label: string;
  caption: string;
  icon: typeof LayoutDashboard;
}> = [
  {
    id: "dashboard",
    label: "Doctor dashboard",
    caption: "Daily clinic overview with current token, queue count, and pending requests.",
    icon: LayoutDashboard,
  },
  {
    id: "queue",
    label: "Patient queue",
    caption: "Live unified queue combining online, QR, and walk-in patients with one-tap controls.",
    icon: ListOrdered,
  },
  {
    id: "bookings",
    label: "Appointment overview",
    caption: "Review remote web and QR booking requests with one-click acceptance into the queue.",
    icon: ClipboardList,
  },
  {
    id: "patient",
    label: "Patient queue status",
    caption: "Privacy-safe mobile browser view showing token number, people ahead, and live turn.",
    icon: Smartphone,
  },
];

export function ProductShowcase() {
  const [activeTab, setActiveTab] = useState<ShowcaseTab>("dashboard");
  const activeMeta = TABS.find((t) => t.id === activeTab) ?? TABS[0]!;

  return (
    <div className="rounded-[18px] border border-[#E8E3DD] bg-white overflow-hidden">
      {/* Selector Tabs */}
      <div className="border-b border-[#E8E3DD] bg-[#FAF8F5] px-4 py-3 sm:px-6">
        <div
          className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center"
          role="tablist"
          aria-label="Docera interface views"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex min-h-[40px] items-center justify-center gap-2 rounded-[10px] border px-3.5 text-xs font-semibold transition-all cursor-pointer sm:justify-start ${
                  selected
                    ? "border-[#C65D25] bg-[#C65D25] text-white"
                    : "border-[#E8E3DD] bg-white text-[#716A63] hover:border-[#CFC6BC] hover:text-[#202020]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
        <p className="mt-2.5 text-xs text-[#716A63]">{activeMeta.caption}</p>
      </div>

      {/* Mockup Viewport */}
      <div className="p-4 sm:p-6 lg:p-8 bg-[#FAF8F5]/60">
        {activeTab === "dashboard" && (
          <div className="animate-docera-fade-up space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[#202020]">Clinic overview</h3>
                <p className="text-xs text-[#716A63]">
                  Shree Sai Clinic • Today&apos;s queue &amp; requests
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] border border-[#E8E3DD] bg-white px-3 text-xs font-semibold text-[#202020]">
                  <UserPlus className="h-3.5 w-3.5 text-[#C65D25]" aria-hidden="true" />
                  Add walk-in
                </span>
                <span className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] bg-[#C65D25] px-3 text-xs font-semibold text-white">
                  Open live queue
                </span>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-[14px] border border-[#E8E3DD] bg-white p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#716A63]">
                  Current token
                </p>
                <p className="font-token mt-1.5 text-2xl font-bold text-[#C65D25]">#18</p>
                <p className="mt-1 text-xs text-[#716A63]">Vikram Desai</p>
              </div>
              <div className="rounded-[14px] border border-[#E8E3DD] bg-white p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#716A63]">
                  Waiting in queue
                </p>
                <p className="font-token mt-1.5 text-2xl font-bold text-[#202020]">6</p>
                <div className="mt-1">
                  <StatusBadge status="open" />
                </div>
              </div>
              <div className="rounded-[14px] border border-[#E8E3DD] bg-white p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#716A63]">
                  Pending requests
                </p>
                <p className="font-token mt-1.5 text-2xl font-bold text-[#202020]">3</p>
                <p className="mt-1 text-xs font-semibold text-[#A94B1C]">Review bookings →</p>
              </div>
              <div className="rounded-[14px] border border-[#E8E3DD] bg-white p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#716A63]">
                  QR &amp; booking link
                </p>
                <p className="mt-1.5 flex items-center gap-1.5 text-sm font-bold text-[#202020]">
                  <QrCode className="h-4 w-4 text-[#C65D25]" aria-hidden="true" />
                  /c/shree-sai
                </p>
                <p className="mt-1 text-xs text-[#716A63]">Printable poster ready</p>
              </div>
            </div>

            <div className="rounded-[14px] border border-[#E8E3DD] bg-white p-4">
              <div className="flex items-center justify-between border-b border-[#E8E3DD] pb-3">
                <p className="text-xs font-bold uppercase tracking-wide text-[#716A63]">
                  Up next in today&apos;s session
                </p>
                <span className="text-xs font-semibold text-[#A94B1C]">One-tap Next Patient</span>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                {[
                  { token: "#19", name: "Pooja Kulkarni", source: "Online", status: "waiting" },
                  { token: "#20", name: "Mahesh Joshi", source: "Walk-in", status: "waiting" },
                  { token: "#21", name: "Fatima Khan", source: "QR", status: "waiting" },
                ].map((row) => (
                  <div
                    key={row.token}
                    className="flex items-center justify-between rounded-[10px] border border-[#E8E3DD] bg-[#FAF8F5] px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="font-token text-xs font-bold text-[#C65D25]">{row.token}</p>
                      <p className="truncate text-sm font-semibold text-[#202020]">{row.name}</p>
                      <p className="text-[11px] text-[#716A63]">{row.source}</p>
                    </div>
                    <StatusBadge status={row.status} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === "queue" && (
          <div className="animate-docera-fade-up space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <h3 className="text-lg font-bold text-[#202020]">Live Queue</h3>
                <StatusBadge status="open" />
                <span className="inline-flex items-center gap-1 rounded-full border border-[#86EFAC] bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#166534]">
                  <Wifi className="h-3 w-3" aria-hidden="true" />
                  Live sync
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-[9px] border border-[#E8E3DD] bg-white px-3 py-1.5 text-xs font-semibold text-[#202020]">
                  Pause session
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-[9px] bg-[#C65D25] px-3 py-1.5 text-xs font-semibold text-white">
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  Next patient
                </span>
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
              <div className="rounded-[14px] border border-[#E9A66B] bg-[#FDF3EC] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-[#A94B1C]">
                    Active patient
                  </span>
                  <StatusBadge status="in_consultation" />
                </div>
                <div>
                  <p className="font-token text-3xl font-bold text-[#C65D25]">#18</p>
                  <p className="mt-1 text-base font-bold text-[#202020]">Vikram Desai</p>
                  <p className="text-xs text-[#716A63]">Source: Online booking</p>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <span className="rounded-[8px] bg-[#202020] px-2.5 py-1 text-xs font-semibold text-white">
                    Complete
                  </span>
                  <span className="rounded-[8px] border border-[#E8E3DD] bg-white px-2.5 py-1 text-xs font-semibold text-[#202020]">
                    Skip
                  </span>
                </div>
              </div>

              <div className="lg:col-span-2 rounded-[14px] border border-[#E8E3DD] bg-white p-4 space-y-2.5">
                <div className="flex items-center justify-between border-b border-[#E8E3DD] pb-2">
                  <div className="flex gap-2 text-xs font-semibold">
                    <span className="rounded-[7px] bg-[#FDF3EC] px-2.5 py-1 text-[#C65D25]">
                      Waiting (4)
                    </span>
                    <span className="px-2.5 py-1 text-[#716A63]">Skipped (1)</span>
                    <span className="px-2.5 py-1 text-[#716A63]">Completed (12)</span>
                  </div>
                </div>
                {[
                  { token: "#19", name: "Pooja Kulkarni", source: "Online", status: "waiting" },
                  { token: "#20", name: "Mahesh Joshi", source: "Walk-in (no phone)", status: "waiting" },
                  { token: "#21", name: "Fatima Khan", source: "QR check-in", status: "waiting" },
                  { token: "#22", name: "Arvind Nair", source: "Walk-in", status: "waiting" },
                ].map((entry) => (
                  <div
                    key={entry.token}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#E8E3DD] px-3 py-2"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-token text-sm font-bold text-[#C65D25]">
                        {entry.token}
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-[#202020]">{entry.name}</p>
                        <p className="text-[11px] text-[#716A63]">{entry.source}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={entry.status} />
                      <span className="rounded-[7px] border border-[#E8E3DD] bg-[#FAF8F5] px-2 py-1 text-[11px] font-semibold text-[#202020]">
                        Call
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === "bookings" && (
          <div className="animate-docera-fade-up space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[#202020]">Booking requests</h3>
                <p className="text-xs text-[#716A63]">
                  Review remote web and QR requests before adding them to the active queue.
                </p>
              </div>
              <div className="inline-flex rounded-[10px] border border-[#E8E3DD] bg-white p-1 text-xs font-semibold">
                <span className="rounded-[7px] bg-[#FDF3EC] px-3 py-1 text-[#C65D25]">
                  Pending (3)
                </span>
                <span className="px-3 py-1 text-[#716A63]">All requests</span>
              </div>
            </div>

            <div className="space-y-2.5">
              {[
                {
                  name: "Sneha Deshpande",
                  phone: "+91 ••••••4210",
                  source: "Web link",
                  consent: "WhatsApp updates granted",
                },
                {
                  name: "Raghavendra Rao",
                  phone: "+91 ••••••8934",
                  source: "Waiting room QR",
                  consent: "Browser tracking only",
                },
                {
                  name: "Nisha Agarwal",
                  phone: "+91 ••••••1057",
                  source: "Web link",
                  consent: "WhatsApp updates granted",
                },
              ].map((req) => (
                <div
                  key={req.name}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[#E8E3DD] bg-white p-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-[#202020]">{req.name}</p>
                      <StatusBadge status="pending" />
                    </div>
                    <p className="text-xs text-[#716A63]">
                      {req.phone} • Source: {req.source} • {req.consent}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-[9px] border border-[#E8E3DD] bg-white px-3 py-1.5 text-xs font-semibold text-[#202020]">
                      <X className="h-3.5 w-3.5 text-[#B91C1C]" aria-hidden="true" />
                      Decline
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-[9px] bg-[#C65D25] px-3 py-1.5 text-xs font-semibold text-white">
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Accept &amp; assign token
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === "patient" && (
          <div className="animate-docera-fade-up flex justify-center">
            <div className="w-full max-w-sm rounded-[18px] border border-[#E8E3DD] bg-white p-6 space-y-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#202020]">Patient Live Tracker</span>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#86EFAC] bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#166534]">
                  <Wifi className="h-3 w-3" aria-hidden="true" />
                  Live updates
                </span>
              </div>

              <div className="rounded-[14px] border border-[#E8E3DD] bg-[#FAF8F5] py-5 text-center space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#716A63]">
                  Shree Sai Clinic
                </p>
                <p className="text-xs font-semibold uppercase tracking-wide text-[#716A63]">
                  Your token
                </p>
                <p className="font-token text-5xl font-bold text-[#C65D25]">#21</p>
                <div className="pt-1 flex justify-center">
                  <StatusBadge status="waiting" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-center">
                <div className="rounded-[12px] bg-[#F1ECE5] p-3.5">
                  <p className="text-xs font-medium text-[#716A63]">People ahead</p>
                  <p className="font-token mt-1 text-2xl font-bold text-[#202020]">2</p>
                </div>
                <div className="rounded-[12px] bg-[#F1ECE5] p-3.5">
                  <p className="text-xs font-medium text-[#716A63]">Currently called</p>
                  <p className="font-token mt-1 text-2xl font-bold text-[#C65D25]">#18</p>
                </div>
              </div>

              <p className="text-center text-xs text-[#716A63]">
                Private browser link • Only your token status and queue position are visible.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

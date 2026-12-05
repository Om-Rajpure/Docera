"use client";

import {
  BellRing,
  CheckCircle2,
  ClipboardList,
  Play,
  QrCode,
  RotateCcw,
  Smartphone,
  UserPlus,
  Wifi,
} from "lucide-react";
import { useState } from "react";
import { StatusBadge } from "@/components/data-display/StatusBadge";

interface SampleEntry {
  token: number;
  name: string;
  source: "Online" | "QR" | "Walk-in";
  note?: string;
}

const INITIAL_QUEUE: SampleEntry[] = [
  { token: 14, name: "Rohan Kulkarni", source: "Online" },
  { token: 15, name: "Meera Nair", source: "QR" },
  { token: 16, name: "Suresh Patil", source: "Walk-in", note: "No phone" },
  { token: 17, name: "Anjali Verma", source: "Online" },
];

const WALKIN_NAMES = [
  "Kavita Joshi",
  "Harish Menon",
  "Farhan Sheikh",
  "Deepa Rao",
];

export function HeroQueuePreview() {
  const [view, setView] = useState<"clinic" | "patient">("clinic");
  const [queue, setQueue] = useState<SampleEntry[]>(INITIAL_QUEUE);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [completedCount, setCompletedCount] = useState(11);
  const [pendingBookings, setPendingBookings] = useState(2);
  const [walkInCursor, setWalkInCursor] = useState(0);

  const currentPatient = queue[currentIndex] ?? INITIAL_QUEUE[0]!;
  const waitingPatients = queue.slice(currentIndex + 1);
  const nextPatient = waitingPatients[0] ?? null;

  function handleCallNext() {
    if (currentIndex + 1 < queue.length) {
      setCurrentIndex((i) => i + 1);
      setCompletedCount((c) => c + 1);
    } else {
      handleReset();
    }
  }

  function handleAddWalkIn() {
    const lastToken = queue[queue.length - 1]?.token ?? 17;
    const name = WALKIN_NAMES[walkInCursor % WALKIN_NAMES.length] ?? "Walk-in Patient";
    setQueue((prev) => [
      ...prev,
      { token: lastToken + 1, name, source: "Walk-in", note: "Desk intake" },
    ]);
    setWalkInCursor((c) => c + 1);
  }

  function handleApproveBooking() {
    if (pendingBookings <= 0) return;
    const lastToken = queue[queue.length - 1]?.token ?? 17;
    setQueue((prev) => [
      ...prev,
      {
        token: lastToken + 1,
        name: pendingBookings === 2 ? "Neha Deshmukh" : "Prakash Iyer",
        source: "Online",
      },
    ]);
    setPendingBookings((p) => p - 1);
  }

  function handleReset() {
    setQueue(INITIAL_QUEUE);
    setCurrentIndex(0);
    setCompletedCount(11);
    setPendingBookings(2);
  }

  const secondWaiting = waitingPatients[1] ?? null;
  const patientCardEntry = secondWaiting ?? nextPatient ?? currentPatient;
  const patientAheadCount = secondWaiting ? 1 : 0;

  return (
    <div className="rounded-[18px] border border-[#E8E3DD] bg-white shadow-[0_18px_45px_-24px_rgba(32,32,32,0.18)] overflow-hidden">
      {/* Preview Chrome Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8E3DD] bg-[#FAF8F5] px-4 py-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#E8E3DD]" aria-hidden="true" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#E8E3DD]" aria-hidden="true" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#E8E3DD]" aria-hidden="true" />
          </div>
          <span className="truncate text-xs font-semibold text-[#202020]">
            Arogya General Clinic
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#86EFAC] bg-[#DCFCE7] px-2 py-0.5 text-[11px] font-semibold text-[#166534]">
            <Wifi className="h-3 w-3" aria-hidden="true" />
            Live sync
          </span>
        </div>

        <div
          className="inline-flex rounded-[9px] border border-[#E8E3DD] bg-white p-0.5"
          role="tablist"
          aria-label="Preview perspective"
        >
          <button
            type="button"
            role="tab"
            aria-selected={view === "clinic"}
            onClick={() => setView("clinic")}
            className={`rounded-[7px] px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
              view === "clinic"
                ? "bg-[#202020] text-white"
                : "text-[#716A63] hover:text-[#202020]"
            }`}
          >
            Clinic workspace
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "patient"}
            onClick={() => setView("patient")}
            className={`rounded-[7px] px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
              view === "patient"
                ? "bg-[#202020] text-white"
                : "text-[#716A63] hover:text-[#202020]"
            }`}
          >
            Patient link
          </button>
        </div>
      </div>

      {view === "clinic" ? (
        <div className="p-4 sm:p-5 space-y-4">
          {/* Quick stats row */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-[12px] border border-[#E8E3DD] bg-[#FAF8F5] px-3 py-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#716A63]">
                Serving
              </p>
              <p className="font-token mt-0.5 text-xl font-bold text-[#C65D25]">
                #{currentPatient.token}
              </p>
            </div>
            <div className="rounded-[12px] border border-[#E8E3DD] bg-[#FAF8F5] px-3 py-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#716A63]">
                Waiting
              </p>
              <p className="font-token mt-0.5 text-xl font-bold text-[#202020]">
                {waitingPatients.length}
              </p>
            </div>
            <div className="rounded-[12px] border border-[#E8E3DD] bg-[#FAF8F5] px-3 py-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#716A63]">
                Completed
              </p>
              <p className="font-token mt-0.5 text-xl font-bold text-[#166534]">
                {completedCount}
              </p>
            </div>
          </div>

          {/* Current Patient Card */}
          <div className="rounded-[14px] border border-[#E9A66B] bg-[#FDF3EC] p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#A94B1C]">
                    Current consultation
                  </span>
                  <StatusBadge status="in_consultation" />
                </div>
                <div className="mt-2 flex items-baseline gap-2.5">
                  <span className="font-token text-2xl font-bold text-[#C65D25]">
                    #{currentPatient.token}
                  </span>
                  <span className="text-base font-bold text-[#202020]">
                    {currentPatient.name}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[#716A63]">
                  Source: {currentPatient.source}
                  {nextPatient
                    ? ` • Next up: #${nextPatient.token} ${nextPatient.name}`
                    : " • End of sample queue"}
                </p>
              </div>

              <button
                type="button"
                onClick={handleCallNext}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] bg-[#C65D25] px-3.5 text-xs font-semibold text-white transition-all hover:bg-[#A94B1C] active:scale-[0.98] cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                {nextPatient ? `Call next (#${nextPatient.token})` : "Reset demo queue"}
              </button>
            </div>
          </div>

          {/* Waiting Queue List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#716A63]">
                Unified waiting queue
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleAddWalkIn}
                  className="inline-flex items-center gap-1 rounded-[8px] border border-[#E8E3DD] bg-white px-2.5 py-1 text-xs font-semibold text-[#202020] transition-colors hover:bg-[#F1ECE5] cursor-pointer"
                >
                  <UserPlus className="h-3.5 w-3.5 text-[#C65D25]" aria-hidden="true" />
                  Add walk-in
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  aria-label="Reset sample queue"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] border border-[#E8E3DD] bg-white text-[#716A63] hover:bg-[#FAF8F5] hover:text-[#202020] cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {waitingPatients.length === 0 ? (
              <div className="rounded-[12px] border border-dashed border-[#CFC6BC] bg-[#FAF8F5] px-4 py-5 text-center text-xs text-[#716A63]">
                All waiting patients seen. Click &ldquo;Add walk-in&rdquo; or reset the sample queue.
              </div>
            ) : (
              <ul className="space-y-1.5">
                {waitingPatients.slice(0, 4).map((entry, idx) => (
                  <li
                    key={entry.token}
                    className="flex items-center justify-between gap-2 rounded-[10px] border border-[#E8E3DD] bg-white px-3 py-2 text-sm transition-colors hover:bg-[#FAF8F5]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-token inline-flex min-w-[44px] justify-center rounded-[7px] bg-[#F1ECE5] px-2 py-0.5 text-xs font-bold text-[#202020]">
                        #{entry.token}
                      </span>
                      <span className="truncate font-semibold text-[#202020]">{entry.name}</span>
                      {entry.note && (
                        <span className="hidden sm:inline rounded-full bg-[#FAF8F5] px-2 py-0.5 text-[11px] font-medium text-[#716A63] border border-[#E8E3DD]">
                          {entry.note}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#716A63]">
                        {entry.source === "QR" && (
                          <QrCode className="h-3 w-3 text-[#C65D25]" aria-hidden="true" />
                        )}
                        {entry.source}
                      </span>
                      {idx === 0 ? (
                        <StatusBadge status="called" label="Next" />
                      ) : (
                        <StatusBadge status="waiting" />
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Appointment requests footer bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[#E8E3DD] bg-[#FAF8F5] px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-xs">
              <ClipboardList className="h-4 w-4 text-[#C65D25]" aria-hidden="true" />
              <span className="font-semibold text-[#202020]">
                {pendingBookings > 0
                  ? `${pendingBookings} online booking request${pendingBookings > 1 ? "s" : ""} pending`
                  : "All online booking requests reviewed"}
              </span>
            </div>
            {pendingBookings > 0 && (
              <button
                type="button"
                onClick={handleApproveBooking}
                className="inline-flex items-center gap-1 rounded-[8px] bg-[#202020] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#383838] cursor-pointer"
              >
                <CheckCircle2 className="h-3 w-3 text-[#E9A66B]" aria-hidden="true" />
                Accept next request
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="p-4 sm:p-5 space-y-4 bg-[#FAF8F5]">
          <div className="mx-auto max-w-sm rounded-[16px] border border-[#E8E3DD] bg-white p-5 space-y-4">
            <div className="flex items-center justify-between text-xs text-[#716A63]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#202020]">
                <Smartphone className="h-3.5 w-3.5 text-[#C65D25]" aria-hidden="true" />
                Browser token view
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#86EFAC] bg-[#DCFCE7] px-2 py-0.5 text-[11px] font-semibold text-[#166534]">
                <Wifi className="h-3 w-3" aria-hidden="true" />
                Live updates
              </span>
            </div>

            <div className="rounded-[12px] border border-[#E8E3DD] bg-[#FAF8F5] py-4 text-center">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#716A63]">
                Arogya General Clinic
              </p>
              <p className="font-token mt-1 text-4xl font-bold text-[#C65D25]">
                #{patientCardEntry.token}
              </p>
              <div className="mt-2 flex justify-center">
                {patientCardEntry.token === currentPatient.token ? (
                  <StatusBadge status="called" label="It is your turn" />
                ) : (
                  <StatusBadge status="waiting" />
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-center">
              <div className="rounded-[10px] bg-[#F1ECE5] p-3">
                <p className="text-[11px] font-semibold text-[#716A63]">People ahead</p>
                <p className="font-token mt-0.5 text-xl font-bold text-[#202020]">
                  {patientAheadCount}
                </p>
              </div>
              <div className="rounded-[10px] bg-[#F1ECE5] p-3">
                <p className="text-[11px] font-semibold text-[#716A63]">Currently called</p>
                <p className="font-token mt-0.5 text-xl font-bold text-[#C65D25]">
                  #{currentPatient.token}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-[10px] border border-[#E8E3DD] px-3 py-2 text-xs text-[#716A63]">
              <span className="inline-flex items-center gap-1.5">
                <BellRing className="h-3.5 w-3.5 text-[#C65D25]" aria-hidden="true" />
                No other patient names shown
              </span>
              <span className="font-semibold text-[#202020]">/t/••••</span>
            </div>
          </div>

          <p className="text-center text-xs text-[#716A63]">
            Patients open this link in any mobile browser—no app download or login needed.
          </p>
        </div>
      )}
    </div>
  );
}

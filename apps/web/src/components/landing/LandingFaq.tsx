"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";

interface FaqItem {
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    question: "What is Docera?",
    answer:
      "Docera is a clinic management and digital patient queue platform built by OS7. It brings together online appointment requests, waiting-room QR check-ins, desk walk-in registration, and live browser-based patient queue tracking in one workspace.",
  },
  {
    question: "Is Docera suitable for solo doctors?",
    answer:
      "Yes. Solo doctors can create an account, set up their clinic profile, open today's queue, add walk-ins, review booking requests, and call the next patient in one tap without inviting any receptionists or staff.",
  },
  {
    question: "Can patients book appointments online?",
    answer:
      "Yes. Every published clinic receives a shareable public booking link (/c/your-clinic). Patients submit their name and mobile number to request a visit, and clinics can either review and accept each request or enable automatic confirmation in clinic settings.",
  },
  {
    question: "Can walk-in patients be registered?",
    answer:
      "Yes. Doctors or receptionists can add walk-in patients directly into the same unified queue from the clinic dashboard or live queue screen. Entering a phone number for walk-ins is optional, so patients without smartphones are never left out.",
  },
  {
    question: "Do patients need to install an app?",
    answer:
      "No. Patients book appointments, scan the clinic QR code, check request status, and track their live token and people ahead directly in their mobile web browser.",
  },
  {
    question: "Can receptionists manage the queue?",
    answer:
      "Yes. Clinic owners can invite receptionists or additional doctors via single-use invitation links and assign scoped permission bundles (such as basic desk support or full queue operator access).",
  },
  {
    question: "How do I create my clinic?",
    answer:
      "Click 'Create your clinic' or 'Start clinic setup' to create your account, then follow the guided clinic onboarding step to enter your clinic name, address, specialty, and operating hours.",
  },
  {
    question: "How can doctors and staff sign in?",
    answer:
      "Existing doctors and invited clinic team members can sign in anytime using the 'Sign in' button in the navigation bar or the 'Doctor & staff sign in' link to access their clinic workspace.",
  },
];

export function LandingFaq() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className="divide-y divide-[#E8E3DD] rounded-[16px] border border-[#E8E3DD] bg-white">
      {FAQ_ITEMS.map((item, idx) => {
        const isOpen = openIndex === idx;
        const panelId = `faq-panel-${idx}`;
        const buttonId = `faq-button-${idx}`;
        return (
          <div key={item.question} className="px-5 sm:px-6">
            <h3>
              <button
                id={buttonId}
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpenIndex(isOpen ? null : idx)}
                className="flex w-full items-center justify-between gap-4 py-5 text-left cursor-pointer"
              >
                <span className="text-base font-bold text-[#202020]">{item.question}</span>
                <ChevronDown
                  className={`h-5 w-5 shrink-0 text-[#716A63] transition-transform duration-200 motion-reduce:transition-none ${
                    isOpen ? "rotate-180 text-[#C65D25]" : ""
                  }`}
                  aria-hidden="true"
                />
              </button>
            </h3>
            <div
              id={panelId}
              role="region"
              aria-labelledby={buttonId}
              hidden={!isOpen}
              className="pb-5 pr-8 text-sm leading-relaxed text-[#716A63]"
            >
              {item.answer}
            </div>
          </div>
        );
      })}
    </div>
  );
}

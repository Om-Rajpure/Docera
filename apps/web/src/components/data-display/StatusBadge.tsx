import {
  AlertCircle,
  BellRing,
  CheckCircle2,
  Clock,
  PauseCircle,
  SkipForward,
  Stethoscope,
  XCircle,
} from "lucide-react";
import type { ReactNode } from "react";

export type BadgeTone = "neutral" | "brand" | "info" | "success" | "warning" | "danger";

interface StatusBadgeProps {
  status: string;
  label?: string;
  className?: string;
}

const statusMap: Record<
  string,
  { label: string; tone: BadgeTone; icon: ReactNode }
> = {
  waiting: { label: "Waiting", tone: "neutral", icon: <Clock className="h-3.5 w-3.5" aria-hidden="true" /> },
  pending: { label: "Pending approval", tone: "warning", icon: <Clock className="h-3.5 w-3.5" aria-hidden="true" /> },
  called: { label: "Called", tone: "brand", icon: <BellRing className="h-3.5 w-3.5" aria-hidden="true" /> },
  in_consultation: { label: "In consultation", tone: "info", icon: <Stethoscope className="h-3.5 w-3.5" aria-hidden="true" /> },
  completed: { label: "Completed", tone: "success", icon: <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> },
  accepted: { label: "Accepted", tone: "success", icon: <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> },
  published: { label: "Published", tone: "success", icon: <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> },
  open: { label: "Open", tone: "success", icon: <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> },
  skipped: { label: "Skipped", tone: "warning", icon: <SkipForward className="h-3.5 w-3.5" aria-hidden="true" /> },
  no_show: { label: "No-show", tone: "warning", icon: <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" /> },
  paused: { label: "Paused", tone: "warning", icon: <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" /> },
  cancelled: { label: "Cancelled", tone: "danger", icon: <XCircle className="h-3.5 w-3.5" aria-hidden="true" /> },
  rejected: { label: "Rejected", tone: "danger", icon: <XCircle className="h-3.5 w-3.5" aria-hidden="true" /> },
  closed: { label: "Closed", tone: "neutral", icon: <XCircle className="h-3.5 w-3.5" aria-hidden="true" /> },
  draft: { label: "Draft", tone: "neutral", icon: <Clock className="h-3.5 w-3.5" aria-hidden="true" /> },
  suspended: { label: "Suspended", tone: "danger", icon: <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" /> },
};

const toneClasses: Record<BadgeTone, string> = {
  neutral: "bg-[#F1ECE5] text-[#44403C] border-[#E8E3DD]",
  brand: "bg-[#FDF3EC] text-[#A94B1C] border-[#E9A66B]",
  info: "bg-[#DBEAFE] text-[#1D4ED8] border-[#93C5FD]",
  success: "bg-[#DCFCE7] text-[#166534] border-[#86EFAC]",
  warning: "bg-[#FEF3C7] text-[#9A5B13] border-[#FCD34D]",
  danger: "bg-[#FEE2E2] text-[#B91C1C] border-[#FCA5A5]",
};

export function StatusBadge({ status, label, className = "" }: StatusBadgeProps) {
  const entry = statusMap[status] ?? {
    label: status.replace(/_/g, " "),
    tone: "neutral" as BadgeTone,
    icon: null,
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${toneClasses[entry.tone]} ${className}`}
    >
      {entry.icon}
      <span>{label ?? entry.label}</span>
    </span>
  );
}

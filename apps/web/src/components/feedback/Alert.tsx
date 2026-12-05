import { AlertCircle, CheckCircle2, Info, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

type AlertVariant = "info" | "success" | "warning" | "error";

interface AlertProps {
  variant?: AlertVariant;
  title?: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}

const styles: Record<AlertVariant, { wrap: string; icon: ReactNode }> = {
  info: {
    wrap: "bg-[#DBEAFE] border-[#93C5FD] text-[#1D4ED8]",
    icon: <Info className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />,
  },
  success: {
    wrap: "bg-[#DCFCE7] border-[#86EFAC] text-[#166534]",
    icon: <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />,
  },
  warning: {
    wrap: "bg-[#FEF3C7] border-[#FCD34D] text-[#9A5B13]",
    icon: <TriangleAlert className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />,
  },
  error: {
    wrap: "bg-[#FEE2E2] border-[#FCA5A5] text-[#B91C1C]",
    icon: <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />,
  },
};

export function Alert({ variant = "info", title, children, action, className = "" }: AlertProps) {
  const s = styles[variant];
  return (
    <div
      role={variant === "error" || variant === "warning" ? "alert" : "status"}
      className={`flex items-start justify-between gap-3 rounded-[10px] border p-3.5 text-sm ${s.wrap} ${className}`}
    >
      <div className="flex items-start gap-2.5">
        {s.icon}
        <div className="space-y-0.5">
          {title && <p className="font-semibold">{title}</p>}
          <div className="text-[13px] leading-relaxed">{children}</div>
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

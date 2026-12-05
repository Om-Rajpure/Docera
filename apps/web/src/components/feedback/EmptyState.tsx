import type { ReactNode } from "react";

interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ icon, title, description, action, className = "" }: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-[14px] border border-dashed border-[#E8E3DD] bg-white px-6 py-10 text-center ${className}`}
    >
      {icon && (
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#F1ECE5] text-[#716A63]">
          {icon}
        </div>
      )}
      <h3 className="text-base font-semibold text-[#202020]">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-[#716A63]">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Skeleton({ className = "h-5 w-full" }: { className?: string }) {
  return <div className={`animate-pulse rounded-[8px] bg-[#E8E3DD]/80 ${className}`} aria-hidden="true" />;
}

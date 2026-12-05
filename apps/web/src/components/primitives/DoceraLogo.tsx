import Image from "next/image";

interface DoceraLogoProps {
  variant?: "full" | "emblem";
  size?: "sm" | "md" | "lg";
  tone?: "light" | "dark";
  className?: string;
}

const lightFullSizes = {
  sm: { width: 137, height: 32, className: "h-8 w-auto" },
  md: { width: 171, height: 40, className: "h-10 w-auto" },
  lg: { width: 206, height: 48, className: "h-11 sm:h-12 w-auto" },
} as const;

const darkFullSizes = {
  sm: { width: 120, height: 42 },
  md: { width: 152, height: 52 },
  lg: { width: 184, height: 64 },
} as const;

const emblemSizes = {
  sm: { width: 32, height: 32 },
  md: { width: 40, height: 40 },
  lg: { width: 52, height: 52 },
} as const;

export function DoceraLogo({
  variant = "full",
  size = "md",
  tone = "light",
  className = "",
}: DoceraLogoProps) {
  if (variant === "emblem") {
    const dim = emblemSizes[size];
    if (tone === "dark") {
      return (
        <span
          className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-[#202020] p-1 border border-white/15 ${className}`}
        >
          <Image
            src="/brand/docera-emblem.png"
            alt="Docera emblem"
            width={dim.width}
            height={dim.height}
            className="object-contain"
            priority
          />
        </span>
      );
    }

    return (
      <span className={`inline-flex shrink-0 items-center justify-center ${className}`}>
        <Image
          src="/brand/docera-emblem-light.png"
          alt="Docera emblem"
          width={dim.width}
          height={dim.height}
          className="object-contain"
          priority
        />
      </span>
    );
  }

  if (tone === "dark") {
    const dim = darkFullSizes[size];
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-[#1D1D1D] px-2.5 py-1 border border-[#E8E3DD] ${className}`}
      >
        <Image
          src="/brand/docera-logo.png"
          alt="Docera — Smarter Clinic Management"
          width={dim.width}
          height={dim.height}
          className="h-auto w-auto max-h-10 object-contain"
          priority
        />
      </span>
    );
  }

  const dim = lightFullSizes[size];
  return (
    <span className={`inline-flex shrink-0 items-center ${className}`}>
      <Image
        src="/brand/docera-logo-light.png"
        alt="Docera — Smarter Clinic Management"
        width={dim.width}
        height={dim.height}
        className={`${dim.className} object-contain`}
        priority
      />
    </span>
  );
}

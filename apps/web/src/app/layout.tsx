import type { Metadata } from "next";
import { JetBrains_Mono, Manrope, Playfair_Display } from "next/font/google";
import type { ReactNode } from "react";
import { QueryProvider } from "@/components/providers/QueryProvider";
import "./globals.css";

const manrope = Manrope({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-manrope",
  display: "swap",
});

const playfairDisplay = Playfair_Display({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  style: ["italic"],
  variable: "--font-playfair",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Docera — Smarter Clinic Management",
    template: "%s | Docera",
  },
  description:
    "Clinic management and shared digital patient queues for doctors and clinics. Manage online bookings, QR check-ins, phone-optional walk-ins, and live browser queue tracking. Built by OS7.",
  icons: {
    icon: "/brand/docera-emblem-light.png",
    apple: "/brand/docera-emblem-light.png",
  },
  openGraph: {
    title: "Docera — Smarter Clinic Management",
    description:
      "Calm, predictable clinic queues for doctors and patients. Online bookings, QR check-ins, walk-ins, and live browser token tracking.",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${manrope.variable} ${playfairDisplay.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-[#FAF8F5] text-[#202020] antialiased">
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}

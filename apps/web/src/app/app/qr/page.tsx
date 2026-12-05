"use client";

import { useQuery } from "@tanstack/react-query";
import { Check, Copy, Download, ExternalLink, Printer } from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import { useRef, useState } from "react";
import { StatusBadge } from "@/components/data-display/StatusBadge";
import { Alert } from "@/components/feedback/Alert";
import { Skeleton } from "@/components/feedback/Skeleton";
import { ClinicShell } from "@/components/layout/ClinicShell";
import { Button } from "@/components/primitives/Button";
import { DoceraLogo } from "@/components/primitives/DoceraLogo";
import { useActiveClinic } from "@/hooks/useClinicContext";
import { apiRequest } from "@/lib/api-client";

interface QrPayload {
  clinic_id: string;
  clinic_name: string;
  slug: string;
  public_url: string;
  qr_svg: string;
}

export default function QrManagementPage() {
  const { clinicId, activeMembership } = useActiveClinic();
  const [copied, setCopied] = useState(false);
  const canvasWrapRef = useRef<HTMLDivElement>(null);

  const qrQuery = useQuery({
    queryKey: ["clinic-qr", clinicId],
    enabled: Boolean(clinicId),
    queryFn: () => apiRequest<QrPayload>(`/clinics/${clinicId}/qr`),
  });

  function handleCopy(url: string) {
    navigator.clipboard?.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleDownloadPng(slug: string) {
    const canvas = canvasWrapRef.current?.querySelector("canvas");
    if (!canvas) return;
    const pngUrl = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = pngUrl;
    a.download = `docera-${slug}-qr.png`;
    a.click();
  }

  return (
    <ClinicShell>
      <div className="space-y-5">
        {qrQuery.isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-80 w-full" />
          </div>
        ) : qrQuery.error || !qrQuery.data ? (
          <Alert variant="error">Could not load clinic QR configuration.</Alert>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start lg:gap-7">
            {/* Title, Description & Status (1st on Mobile, Top-Left on Desktop) */}
            <div className="no-print order-1 lg:col-span-6 lg:col-start-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl font-bold text-[#202020] sm:text-2xl">
                  Clinic QR &amp; public link
                </h1>
                {activeMembership && <StatusBadge status={activeMembership.clinic_status} />}
              </div>
              <p className="text-sm text-[#716A63]">
                Display this QR code in your waiting room or share the booking link digitally.
              </p>
            </div>

            {/* Public Booking URL & Copy Action (2nd on Mobile, 3rd on Desktop Left) */}
            <div className="no-print order-2 lg:order-3 lg:col-span-6 lg:col-start-1 rounded-[14px] border border-[#E8E3DD] bg-white p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#202020]">Public booking URL</h2>
                <a
                  href={`/c/${qrQuery.data.slug}?source=qr`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#A94B1C] hover:underline"
                >
                  Open page
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1 rounded-[10px] border border-[#E8E3DD] bg-[#FAF8F5] px-3 py-2.5">
                  <p className="font-token truncate text-xs sm:text-sm text-[#202020]">
                    {qrQuery.data.public_url}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="md"
                  className="w-full sm:w-auto shrink-0"
                  onClick={() => handleCopy(qrQuery.data.public_url)}
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-[#166534]" aria-hidden="true" />
                  ) : (
                    <Copy className="h-4 w-4" aria-hidden="true" />
                  )}
                  {copied ? "Copied link" : "Copy link"}
                </Button>
              </div>
            </div>

            {/* Download & Print Actions (3rd on Mobile, 2nd on Desktop Left) */}
            <div className="no-print order-3 lg:order-2 lg:col-span-6 lg:col-start-1 grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap sm:items-center">
              <Button
                variant="secondary"
                className="w-full sm:w-auto"
                onClick={() => handleDownloadPng(qrQuery.data.slug)}
              >
                <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Download PNG</span>
              </Button>
              <Button className="w-full sm:w-auto" onClick={() => window.print()}>
                <Printer className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Print poster</span>
              </Button>
            </div>

            {/* Privacy Notice (5th on Mobile, 4th on Desktop Left) */}
            <div className="no-print order-5 lg:order-4 lg:col-span-6 lg:col-start-1">
              <Alert variant="info" title="Privacy & security notice">
                This QR code encodes only your clinic&apos;s public URL. It never contains patient
                names, phone numbers, or personal tracking tokens.
              </Alert>
            </div>

            {/* Printable Waiting Room Poster Preview (4th on Mobile, Right Column on Desktop) */}
            <div className="order-4 lg:col-span-6 lg:col-start-7 lg:row-start-1 lg:row-span-4 flex justify-center">
              <div className="w-full max-w-[340px] sm:max-w-[380px] lg:max-w-[420px] rounded-[16px] border border-[#E8E3DD] bg-white p-5 sm:p-7 flex flex-col items-center text-center space-y-4">
                <DoceraLogo variant="full" size="sm" tone="light" />

                <div className="space-y-1 max-w-full">
                  <h2 className="text-lg sm:text-xl font-bold text-[#202020] break-words">
                    {qrQuery.data.clinic_name}
                  </h2>
                  <p className="text-xs sm:text-sm font-semibold text-[#C65D25]">
                    Scan to request your queue token
                  </p>
                </div>

                <div
                  ref={canvasWrapRef}
                  className="w-full max-w-[210px] sm:max-w-[232px] rounded-[14px] border-2 border-[#202020] bg-white p-3 sm:p-3.5 flex items-center justify-center"
                >
                  <QRCodeCanvas
                    value={qrQuery.data.public_url}
                    size={260}
                    level="M"
                    includeMargin={true}
                    className="!h-auto !w-full max-w-[196px]"
                  />
                </div>

                <div className="space-y-1 max-w-full">
                  <p className="text-xs sm:text-sm font-medium text-[#202020]">
                    No app installation needed — opens right in your phone browser.
                  </p>
                  <p className="font-token text-[11px] sm:text-xs text-[#716A63] break-all">
                    {qrQuery.data.public_url}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </ClinicShell>
  );
}

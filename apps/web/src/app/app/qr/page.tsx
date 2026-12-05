"use client";

import { useQuery } from "@tanstack/react-query";
import { Check, Copy, Download, ExternalLink, Printer } from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import { useRef, useState } from "react";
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
  const { clinicId } = useActiveClinic();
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
      <div className="space-y-6">
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#202020]">Clinic QR & public link</h1>
            <p className="mt-0.5 text-sm text-[#716A63]">
              Display this QR code in your waiting room or share the booking link digitally.
            </p>
          </div>
          {qrQuery.data && (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" onClick={() => handleDownloadPng(qrQuery.data.slug)}>
                <Download className="h-4 w-4" aria-hidden="true" />
                Download PNG
              </Button>
              <Button onClick={() => window.print()}>
                <Printer className="h-4 w-4" aria-hidden="true" />
                Print poster
              </Button>
            </div>
          )}
        </div>

        {qrQuery.isLoading ? (
          <Skeleton className="h-80 w-full" />
        ) : qrQuery.error || !qrQuery.data ? (
          <Alert variant="error">Could not load clinic QR configuration.</Alert>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Printable Waiting Room Poster */}
            <div className="rounded-[16px] border border-[#E8E3DD] bg-white p-8 flex flex-col items-center text-center space-y-5">
              <DoceraLogo variant="full" size="sm" />
              <div>
                <h2 className="text-2xl font-bold text-[#202020]">{qrQuery.data.clinic_name}</h2>
                <p className="mt-1 text-sm font-semibold text-[#C65D25]">
                  Scan to request your queue token
                </p>
              </div>

              <div
                ref={canvasWrapRef}
                className="rounded-[14px] border-2 border-[#202020] bg-white p-4"
              >
                <QRCodeCanvas
                  value={qrQuery.data.public_url}
                  size={220}
                  level="M"
                  includeMargin={true}
                />
              </div>

              <div className="space-y-1.5">
                <p className="text-sm font-medium text-[#202020]">
                  No app installation needed — opens right in your phone browser.
                </p>
                <p className="font-token text-xs text-[#716A63] break-all">
                  {qrQuery.data.public_url}
                </p>
              </div>
            </div>

            {/* Sharing & Privacy Info */}
            <div className="no-print space-y-4">
              <div className="rounded-[14px] border border-[#E8E3DD] bg-white p-6 space-y-4">
                <h2 className="text-base font-bold text-[#202020]">Public booking URL</h2>
                <div className="flex items-center gap-2 rounded-[10px] border border-[#E8E3DD] bg-[#FAF8F5] px-3 py-2.5">
                  <span className="font-token flex-1 truncate text-sm text-[#202020]">
                    {qrQuery.data.public_url}
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleCopy(qrQuery.data.public_url)}
                  >
                    {copied ? (
                      <Check className="h-4 w-4 text-[#166534]" aria-hidden="true" />
                    ) : (
                      <Copy className="h-4 w-4" aria-hidden="true" />
                    )}
                    {copied ? "Copied" : "Copy"}
                  </Button>
                </div>
                <a
                  href={`/c/${qrQuery.data.slug}?source=qr`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#A94B1C] hover:underline"
                >
                  Open patient booking page
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
              </div>

              <Alert variant="info" title="Privacy & security notice">
                This QR code encodes only your clinic&apos;s public URL. It never contains patient
                names, phone numbers, or personal tracking tokens.
              </Alert>
            </div>
          </div>
        )}
      </div>
    </ClinicShell>
  );
}

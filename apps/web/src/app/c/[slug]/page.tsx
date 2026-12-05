"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { Clock, MapPin, Phone, ShieldCheck } from "lucide-react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { StatusBadge } from "@/components/data-display/StatusBadge";
import { Alert } from "@/components/feedback/Alert";
import { Skeleton } from "@/components/feedback/Skeleton";
import { Button } from "@/components/primitives/Button";
import { DoceraLogo } from "@/components/primitives/DoceraLogo";
import { Input } from "@/components/primitives/Input";
import { ApiClientError, apiRequest, createIdempotencyKey } from "@/lib/api-client";

interface PublicClinicInfo {
  clinic_id: string;
  name: string;
  slug: string;
  specialty: string | null;
  address: string | null;
  public_phone: string | null;
  public_instructions: string | null;
  timezone: string;
  clinic_status: string;
  queue_status: string;
  accepting_bookings: boolean;
  require_booking_approval: boolean;
  currently_called_token: string | null;
  waiting_count: number;
  operating_hours: Array<{
    weekday: number;
    opens_at: string | null;
    closes_at: string | null;
    is_closed: boolean;
  }>;
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function PublicClinicContent() {
  const params = useParams<{ slug: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const source = searchParams.get("source") === "qr" ? "qr" : "web";

  const [displayName, setDisplayName] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsappConsent, setWhatsappConsent] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const clinicQuery = useQuery({
    queryKey: ["public-clinic", params.slug],
    queryFn: () => apiRequest<PublicClinicInfo>(`/public/clinics/${params.slug}`),
    refetchInterval: 20_000,
  });

  const submitMutation = useMutation({
    mutationFn: () =>
      apiRequest<{
        booking_request_id: string;
        status: string;
        request_status_token: string;
        tracking_token: string | null;
      }>(`/public/clinics/${params.slug}/booking-requests`, {
        method: "POST",
        idempotencyKey: createIdempotencyKey(),
        body: {
          patient: {
            display_name: displayName.trim(),
            phone_e164: phone.trim(),
          },
          source,
          contact_consent: {
            channel: "whatsapp",
            purpose: "service_update",
            status: whatsappConsent ? "granted" : "denied",
            notice_version: "v1",
          },
        },
      }),
    onSuccess: (res) => {
      if (res.tracking_token) {
        router.push(`/t/${res.tracking_token}`);
      } else {
        router.push(`/c/${params.slug}/status/${res.request_status_token}`);
      }
    },
    onError: (err) => {
      setFormError(
        err instanceof ApiClientError ? err.message : "Could not submit your request. Please check your connection.",
      );
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    submitMutation.mutate();
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#202020] px-4 py-6 sm:py-10">
      <div className="mx-auto max-w-lg space-y-5">
        <div className="flex items-center justify-between">
          <DoceraLogo variant="full" size="sm" />
          <span className="text-xs font-medium text-[#716A63]">No app required</span>
        </div>

        {clinicQuery.isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-36 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
        ) : clinicQuery.error || !clinicQuery.data ? (
          <Alert variant="error" title="Clinic page unavailable">
            This clinic booking link may be incorrect or temporarily unpublished.
          </Alert>
        ) : (
          <>
            {/* Clinic Identity Card */}
            <section className="rounded-[16px] border border-[#E8E3DD] bg-white p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h1 className="text-2xl font-bold text-[#202020]">{clinicQuery.data.name}</h1>
                  {clinicQuery.data.specialty && (
                    <p className="text-sm font-medium text-[#716A63]">
                      {clinicQuery.data.specialty}
                    </p>
                  )}
                </div>
                <StatusBadge
                  status={clinicQuery.data.accepting_bookings ? "open" : clinicQuery.data.queue_status}
                  label={
                    clinicQuery.data.accepting_bookings
                      ? "Accepting requests"
                      : clinicQuery.data.clinic_status === "paused" || clinicQuery.data.queue_status === "paused"
                        ? "Temporarily paused"
                        : "Queue closed"
                  }
                />
              </div>

              <div className="space-y-1.5 text-xs text-[#716A63]">
                {clinicQuery.data.address && (
                  <p className="flex items-start gap-2">
                    <MapPin className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{clinicQuery.data.address}</span>
                  </p>
                )}
                {clinicQuery.data.public_phone && (
                  <p className="flex items-center gap-2">
                    <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{clinicQuery.data.public_phone}</span>
                  </p>
                )}
              </div>

              {/* Privacy-Safe Queue Summary */}
              <div className="grid grid-cols-2 gap-3 rounded-[12px] bg-[#F1ECE5] p-3.5">
                <div>
                  <p className="text-[11px] font-semibold uppercase text-[#716A63]">
                    Now serving
                  </p>
                  <p className="font-token mt-0.5 text-xl font-bold text-[#C65D25]">
                    {clinicQuery.data.currently_called_token
                      ? `#${clinicQuery.data.currently_called_token}`
                      : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase text-[#716A63]">
                    People waiting
                  </p>
                  <p className="font-token mt-0.5 text-xl font-bold text-[#202020]">
                    {clinicQuery.data.waiting_count}
                  </p>
                </div>
              </div>

              {clinicQuery.data.public_instructions && (
                <p className="rounded-[10px] border border-[#E8E3DD] bg-[#FAF8F5] p-3 text-xs leading-relaxed text-[#202020]">
                  {clinicQuery.data.public_instructions}
                </p>
              )}
            </section>

            {/* Booking Form */}
            <section className="rounded-[16px] border border-[#E8E3DD] bg-white p-6 space-y-4">
              <h2 className="text-lg font-bold text-[#202020]">Request a queue token</h2>

              {!clinicQuery.data.accepting_bookings ? (
                <Alert variant="warning" title="Requests unavailable right now">
                  {clinicQuery.data.clinic_status === "paused" || clinicQuery.data.queue_status === "paused"
                    ? "The doctor has temporarily paused new queue requests. Please check back shortly."
                    : "Today's queue is not open yet. Please check clinic hours below or contact the clinic."}
                </Alert>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  {formError && <Alert variant="error">{formError}</Alert>}
                  <Input
                    label="Patient full name"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Aarav Patil"
                  />
                  <Input
                    label="Mobile / WhatsApp number"
                    required
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+919876543210"
                    helperText="Used by the clinic to confirm your visit and send queue updates if you consent below."
                  />

                  <label className="flex items-start gap-2.5 rounded-[10px] border border-[#E8E3DD] bg-[#FAF8F5] p-3.5 text-xs text-[#202020]">
                    <input
                      type="checkbox"
                      checked={whatsappConsent}
                      onChange={(e) => setWhatsappConsent(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-[#C65D25]"
                    />
                    <span>
                      I agree to receive WhatsApp queue confirmation and turn-approaching alerts for
                      this visit. (Optional — you can still track your token in this browser.)
                    </span>
                  </label>

                  <Button
                    type="submit"
                    size="lg"
                    loading={submitMutation.isPending}
                    className="w-full"
                    disabled={!displayName.trim() || !phone.trim()}
                  >
                    Submit token request
                  </Button>

                  <p className="flex items-center justify-center gap-1.5 text-[11px] text-[#716A63]">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Other patients cannot see your name or phone number.
                  </p>
                </form>
              )}
            </section>

            {/* Operating Hours */}
            {clinicQuery.data.operating_hours.length > 0 && (
              <section className="rounded-[16px] border border-[#E8E3DD] bg-white p-5 space-y-3">
                <h2 className="flex items-center gap-2 text-sm font-bold text-[#202020]">
                  <Clock className="h-4 w-4 text-[#716A63]" aria-hidden="true" />
                  Clinic hours ({clinicQuery.data.timezone})
                </h2>
                <ul className="grid grid-cols-1 gap-1.5 text-xs">
                  {clinicQuery.data.operating_hours.map((h) => (
                    <li key={h.weekday} className="flex justify-between text-[#716A63]">
                      <span className="font-semibold text-[#202020]">{WEEKDAYS[h.weekday]}</span>
                      <span>
                        {h.is_closed ? "Closed" : `${h.opens_at ?? ""} – ${h.closes_at ?? ""}`}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function PublicClinicPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FAF8F5] p-6" />}>
      <PublicClinicContent />
    </Suspense>
  );
}

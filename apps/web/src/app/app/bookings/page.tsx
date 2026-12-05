"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ClipboardList, X } from "lucide-react";
import { useState } from "react";
import { StatusBadge } from "@/components/data-display/StatusBadge";
import { Alert } from "@/components/feedback/Alert";
import { EmptyState } from "@/components/feedback/EmptyState";
import { Skeleton } from "@/components/feedback/Skeleton";
import { ClinicShell } from "@/components/layout/ClinicShell";
import { Button } from "@/components/primitives/Button";
import { useActiveClinic } from "@/hooks/useClinicContext";
import { ApiClientError, apiRequest, createIdempotencyKey } from "@/lib/api-client";

interface BookingItem {
  id: string;
  patient_display_name: string;
  patient_phone_masked: string | null;
  requested_for_date: string;
  source: string;
  status: string;
  whatsapp_consent_status: string | null;
  requested_at: string;
}

export default function BookingRequestsPage() {
  const queryClient = useQueryClient();
  const { clinicId, hasPermission } = useActiveClinic();
  const [filter, setFilter] = useState<"pending" | "all">("pending");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const bookingsQuery = useQuery({
    queryKey: ["booking-requests", clinicId, filter],
    enabled: Boolean(clinicId),
    queryFn: () =>
      apiRequest<BookingItem[]>(
        `/clinics/${clinicId}/booking-requests${filter === "pending" ? "?status=pending" : ""}`,
      ),
  });

  const acceptMutation = useMutation({
    mutationFn: (requestId: string) =>
      apiRequest<{ queue_entry: { token_label: string } }>(
        `/clinics/${clinicId}/booking-requests/${requestId}/accept`,
        { method: "POST", idempotencyKey: createIdempotencyKey(), body: {} },
      ),
    onSuccess: (res) => {
      setFeedback({
        type: "success",
        text: `Request accepted and assigned token #${res.queue_entry.token_label}.`,
      });
      queryClient.invalidateQueries({ queryKey: ["booking-requests", clinicId] });
      queryClient.invalidateQueries({ queryKey: ["queue-session", clinicId] });
      queryClient.invalidateQueries({ queryKey: ["queue-snapshot", clinicId] });
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text: err instanceof ApiClientError ? err.message : "Could not accept booking request.",
      });
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (requestId: string) =>
      apiRequest(`/clinics/${clinicId}/booking-requests/${requestId}/reject`, {
        method: "POST",
        body: {},
      }),
    onSuccess: () => {
      setFeedback({ type: "success", text: "Booking request declined." });
      queryClient.invalidateQueries({ queryKey: ["booking-requests", clinicId] });
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text: err instanceof ApiClientError ? err.message : "Could not decline booking request.",
      });
    },
  });

  const items = bookingsQuery.data ?? [];

  return (
    <ClinicShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#202020]">Booking requests</h1>
            <p className="mt-0.5 text-sm text-[#716A63]">
              Review remote online and QR requests before adding them to the active queue.
            </p>
          </div>
          <div className="flex items-center gap-1.5 rounded-[10px] border border-[#E8E3DD] bg-white p-1">
            <button
              type="button"
              onClick={() => setFilter("pending")}
              className={`min-h-[34px] rounded-[8px] px-3 text-xs font-semibold cursor-pointer ${
                filter === "pending" ? "bg-[#FDF3EC] text-[#C65D25]" : "text-[#716A63]"
              }`}
            >
              Pending
            </button>
            <button
              type="button"
              onClick={() => setFilter("all")}
              className={`min-h-[34px] rounded-[8px] px-3 text-xs font-semibold cursor-pointer ${
                filter === "all" ? "bg-[#FDF3EC] text-[#C65D25]" : "text-[#716A63]"
              }`}
            >
              All history
            </button>
          </div>
        </div>

        {feedback && (
          <Alert variant={feedback.type === "success" ? "success" : "error"}>
            {feedback.text}
          </Alert>
        )}

        {bookingsQuery.isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
        ) : bookingsQuery.error ? (
          <Alert variant="error">Could not load booking requests.</Alert>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="h-5 w-5" aria-hidden="true" />}
            title={filter === "pending" ? "No pending requests" : "No booking requests yet"}
            description="Share your public booking link or QR code so patients can request tokens remotely."
          />
        ) : (
          <div className="space-y-3">
            {items.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-[14px] border border-[#E8E3DD] bg-white p-5"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-base font-bold text-[#202020]">
                      {item.patient_display_name}
                    </h2>
                    <StatusBadge status={item.status} />
                  </div>
                  <p className="text-xs text-[#716A63]">
                    Source: <span className="uppercase font-semibold">{item.source}</span> • Phone:{" "}
                    {item.patient_phone_masked || "—"} • WhatsApp consent:{" "}
                    {item.whatsapp_consent_status || "none"} • Requested{" "}
                    {new Date(item.requested_at).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                </div>

                {item.status === "pending" && hasPermission("booking.review") && (
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={rejectMutation.isPending}
                      onClick={() => rejectMutation.mutate(item.id)}
                    >
                      <X className="h-4 w-4 text-[#B91C1C]" aria-hidden="true" />
                      Reject
                    </Button>
                    <Button
                      size="sm"
                      loading={acceptMutation.isPending}
                      onClick={() => acceptMutation.mutate(item.id)}
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                      Accept & assign token
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </ClinicShell>
  );
}

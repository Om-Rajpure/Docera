"use client";

import type { QueueEntryDTO, QueueSessionDTO, QueueSnapshotDTO } from "@docera/shared-types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  ListOrdered,
  Play,
  QrCode,
  RefreshCw,
  SkipForward,
  UserPlus,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useState } from "react";
import { StatusBadge } from "@/components/data-display/StatusBadge";
import { Alert } from "@/components/feedback/Alert";
import { EmptyState } from "@/components/feedback/EmptyState";
import { Skeleton } from "@/components/feedback/Skeleton";
import { ClinicShell } from "@/components/layout/ClinicShell";
import { Button } from "@/components/primitives/Button";
import { AddWalkInModal } from "@/components/queue/AddWalkInModal";
import { useActiveClinic } from "@/hooks/useClinicContext";
import { useQueueRealtime } from "@/hooks/useQueueRealtime";
import { ApiClientError, apiRequest, createIdempotencyKey } from "@/lib/api-client";

interface BookingItem {
  id: string;
  patient_display_name: string;
  patient_phone_masked: string | null;
  source: string;
  status: string;
  requested_at: string;
}

interface QrPayload {
  public_url: string;
  slug: string;
}

export default function ReceptionistDashboardPage() {
  const queryClient = useQueryClient();
  const { clinicId, activeMembership, hasPermission } = useActiveClinic();
  const [walkInOpen, setWalkInOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );

  const sessionQuery = useQuery({
    queryKey: ["queue-session", clinicId],
    enabled: Boolean(clinicId && hasPermission("queue.read")),
    queryFn: () => apiRequest<QueueSessionDTO | null>(`/clinics/${clinicId}/queue-sessions`),
  });

  const sessionId = sessionQuery.data?.id ?? null;

  const snapshotQuery = useQuery({
    queryKey: ["queue-snapshot", clinicId, sessionId],
    enabled: Boolean(clinicId && sessionId && hasPermission("queue.read")),
    queryFn: () =>
      apiRequest<QueueSnapshotDTO>(`/clinics/${clinicId}/queue-sessions/${sessionId}/entries`),
  });

  const bookingsQuery = useQuery({
    queryKey: ["booking-requests", clinicId, "pending"],
    enabled: Boolean(clinicId && hasPermission("booking.read")),
    queryFn: () => apiRequest<BookingItem[]>(`/clinics/${clinicId}/booking-requests?status=pending`),
  });

  const qrQuery = useQuery({
    queryKey: ["clinic-qr", clinicId],
    enabled: Boolean(clinicId && hasPermission("clinic.profile.read")),
    queryFn: () => apiRequest<QrPayload>(`/clinics/${clinicId}/qr`),
  });

  const refreshAll = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["queue-session", clinicId] });
    if (sessionId) {
      queryClient.invalidateQueries({ queryKey: ["queue-snapshot", clinicId, sessionId] });
    }
    queryClient.invalidateQueries({ queryKey: ["booking-requests", clinicId] });
  }, [clinicId, queryClient, sessionId]);

  const wsState = useQueueRealtime({
    wsPath: sessionId ? `/ws/queue-sessions/${sessionId}` : null,
    currentVersion: snapshotQuery.data?.session.queue_version,
    onSyncRequired: refreshAll,
  });

  const nextMutation = useMutation({
    mutationFn: () =>
      apiRequest<QueueSnapshotDTO>(
        `/clinics/${clinicId}/queue-sessions/${sessionId}/next-patient`,
        { method: "POST", idempotencyKey: createIdempotencyKey() },
      ),
    onSuccess: () => {
      setFeedback(null);
      refreshAll();
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text: err instanceof ApiClientError ? err.message : "Could not advance queue.",
      });
    },
  });

  const entryActionMutation = useMutation({
    mutationFn: ({ entryId, action }: { entryId: string; action: string }) =>
      apiRequest<QueueEntryDTO>(`/clinics/${clinicId}/queue-entries/${entryId}/${action}`, {
        method: "POST",
        idempotencyKey: createIdempotencyKey(),
      }),
    onSuccess: () => {
      setFeedback(null);
      refreshAll();
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text: err instanceof ApiClientError ? err.message : "Queue action failed.",
      });
    },
  });

  const reviewBookingMutation = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: "accept" | "reject" }) =>
      apiRequest<{ queue_entry?: { token_label: string } }>(
        `/clinics/${clinicId}/booking-requests/${id}/${decision}`,
        {
          method: "POST",
          idempotencyKey: decision === "accept" ? createIdempotencyKey() : undefined,
          body: {},
        },
      ),
    onSuccess: (res, vars) => {
      setFeedback({
        type: "success",
        text:
          vars.decision === "accept" && res.queue_entry
            ? `Request accepted — assigned token #${res.queue_entry.token_label}.`
            : "Booking request declined.",
      });
      refreshAll();
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text: err instanceof ApiClientError ? err.message : "Could not process request.",
      });
    },
  });

  const session = snapshotQuery.data?.session ?? sessionQuery.data;
  const entries = snapshotQuery.data?.entries ?? [];
  const waitingEntries = entries.filter((e) => e.status === "waiting");
  const current = session?.current_entry ?? null;
  const pendingBookings = bookingsQuery.data ?? [];

  const canWalkIn = Boolean(
    session && session.status === "open" && hasPermission("queue.walkin.create"),
  );
  const canCallNext = hasPermission("queue.entry.call");
  const canUpdateEntry = hasPermission("queue.entry.update");
  const canCompleteEntry = hasPermission("queue.entry.complete");
  const canReviewBookings = hasPermission("booking.review");

  return (
    <ClinicShell>
      <div className="space-y-4">
        {/* Front-Desk Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-[#202020] sm:text-2xl">Front desk</h1>
              {activeMembership && <StatusBadge status={activeMembership.clinic_status} />}
              {session && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                    wsState === "connected"
                      ? "border-[#86EFAC] bg-[#DCFCE7] text-[#166534]"
                      : "border-[#FCD34D] bg-[#FEF3C7] text-[#9A5B13]"
                  }`}
                >
                  {wsState === "connected" ? (
                    <Wifi className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <WifiOff className="h-3 w-3" aria-hidden="true" />
                  )}
                  {wsState === "connected" ? "Live" : "Syncing"}
                </span>
              )}
            </div>
            <p className="mt-0.5 truncate text-xs sm:text-sm text-[#716A63]">
              {activeMembership?.clinic_name} • Receptionist desk
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={refreshAll}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh
            </Button>
            {canWalkIn && (
              <Button size="md" onClick={() => setWalkInOpen(true)}>
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                Register walk-in
              </Button>
            )}
          </div>
        </div>

        {feedback && (
          <Alert variant={feedback.type === "success" ? "success" : "error"}>{feedback.text}</Alert>
        )}

        {sessionQuery.isLoading ? (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
        ) : !session ? (
          <EmptyState
            icon={<ListOrdered className="h-5 w-5" aria-hidden="true" />}
            title="Today's queue is not open yet"
            description="The doctor or clinic administrator has not opened today's queue session yet. Check back shortly or refresh."
            action={
              <Button variant="secondary" onClick={refreshAll}>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Check again
              </Button>
            }
          />
        ) : (
          <>
            {/* Compact 2x2 / 4-col Overview Strip */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-[12px] border border-[#E8E3DD] bg-white p-3.5 sm:p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#716A63]">
                  Current token
                </p>
                <p className="font-token mt-1 text-2xl font-bold text-[#C65D25]">
                  {current ? `#${current.token_label}` : "—"}
                </p>
                <p className="mt-1 truncate text-xs text-[#716A63]">
                  {current ? current.patient_display_name : "No patient called"}
                </p>
              </div>

              <div className="rounded-[12px] border border-[#E8E3DD] bg-white p-3.5 sm:p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#716A63]">
                  Waiting patients
                </p>
                <p className="font-token mt-1 text-2xl font-bold text-[#202020]">
                  {String(session.waiting_count).padStart(2, "0")}
                </p>
                <p className="mt-1 text-xs text-[#716A63]">{session.completed_count} seen today</p>
              </div>

              <div className="rounded-[12px] border border-[#E8E3DD] bg-white p-3.5 sm:p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#716A63]">
                  Booking requests
                </p>
                <p className="font-token mt-1 text-2xl font-bold text-[#202020]">
                  {String(pendingBookings.length).padStart(2, "0")}
                </p>
                <p className="mt-1 text-xs text-[#716A63]">
                  {canReviewBookings ? "Ready to review" : "Doctor approval"}
                </p>
              </div>

              <div className="rounded-[12px] border border-[#E8E3DD] bg-white p-3.5 sm:p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#716A63]">
                  Queue status
                </p>
                <div className="mt-1.5">
                  <StatusBadge status={session.status} />
                </div>
                <p className="font-token mt-1.5 text-xs text-[#716A63]">{session.service_date}</p>
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-12">
              {/* Live Queue Panel */}
              <div className="min-w-0 lg:col-span-7 rounded-[14px] border border-[#E8E3DD] bg-white p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-[#202020]">Patient queue</h2>
                    <p className="text-xs text-[#716A63]">
                      Online, QR, and walk-in patients in arrival order
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {canCallNext && (
                      <Button
                        size="sm"
                        loading={nextMutation.isPending}
                        disabled={
                          session.status !== "open" || (waitingEntries.length === 0 && !current)
                        }
                        onClick={() => nextMutation.mutate()}
                      >
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        Next patient
                      </Button>
                    )}
                    <Link
                      href="/app/queue"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#A94B1C] hover:underline"
                    >
                      Full board
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>

                {current && (
                  <div className="rounded-[12px] border border-[#E9A66B] bg-[#FDF3EC] p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-token text-lg font-bold text-[#C65D25]">
                          #{current.token_label}
                        </span>
                        <StatusBadge status={current.status} />
                      </div>
                      <p className="truncate text-sm font-bold text-[#202020]">
                        {current.patient_display_name}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {canCompleteEntry && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            entryActionMutation.mutate({ entryId: current.id, action: "complete" })
                          }
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#166534]" aria-hidden="true" />
                          Complete
                        </Button>
                      )}
                      {canUpdateEntry && (
                        <Button
                          size="sm"
                          variant="tertiary"
                          onClick={() =>
                            entryActionMutation.mutate({ entryId: current.id, action: "skip" })
                          }
                        >
                          <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                          Skip
                        </Button>
                      )}
                    </div>
                  </div>
                )}

                {waitingEntries.length === 0 ? (
                  <p className="py-6 text-center text-sm text-[#716A63]">
                    No patients waiting right now. Use &ldquo;Register walk-in&rdquo; to add an
                    arriving patient.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#E8E3DD]">
                    {waitingEntries.map((entry) => (
                      <li
                        key={entry.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-token inline-flex h-8 min-w-[40px] items-center justify-center rounded-[8px] bg-[#F1ECE5] px-2 text-xs font-bold text-[#202020]">
                            #{entry.token_label}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-[#202020]">
                              {entry.patient_display_name}
                            </p>
                            <p className="text-xs text-[#716A63] capitalize">
                              {entry.source.replace("_", " ")} •{" "}
                              {entry.has_phone ? "Phone on file" : "No phone"}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <StatusBadge status={entry.status} />
                          {canCallNext && (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() =>
                                entryActionMutation.mutate({ entryId: entry.id, action: "call" })
                              }
                            >
                              Call
                            </Button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Right Column: Booking Requests + Public QR Link */}
              <div className="min-w-0 lg:col-span-5 space-y-4">
                <div className="rounded-[14px] border border-[#E8E3DD] bg-white p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ClipboardList className="h-4 w-4 text-[#C65D25]" aria-hidden="true" />
                      <h2 className="text-base font-bold text-[#202020]">Booking requests</h2>
                    </div>
                    <Link
                      href="/app/bookings"
                      className="text-xs font-semibold text-[#A94B1C] hover:underline"
                    >
                      View all
                    </Link>
                  </div>

                  {!canReviewBookings && pendingBookings.length > 0 && (
                    <p className="rounded-[10px] bg-[#FAF8F5] border border-[#E8E3DD] px-3 py-2 text-xs text-[#716A63]">
                      View-only access: request approval is restricted to doctors or queue
                      operators.
                    </p>
                  )}

                  {bookingsQuery.isLoading ? (
                    <Skeleton className="h-24 w-full" />
                  ) : pendingBookings.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[#716A63]">
                      No pending online or QR booking requests.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#E8E3DD]">
                      {pendingBookings.slice(0, 5).map((item) => (
                        <li key={item.id} className="py-2.5 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-[#202020]">
                                {item.patient_display_name}
                              </p>
                              <p className="text-xs text-[#716A63]">
                                {item.patient_phone_masked || "No phone"} • {item.source.toUpperCase()}
                              </p>
                            </div>
                            <StatusBadge status={item.status} />
                          </div>
                          {canReviewBookings && (
                            <div className="flex items-center gap-2">
                              <Button
                                size="sm"
                                className="flex-1"
                                loading={reviewBookingMutation.isPending}
                                onClick={() =>
                                  reviewBookingMutation.mutate({ id: item.id, decision: "accept" })
                                }
                              >
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                Accept
                              </Button>
                              <Button
                                size="sm"
                                variant="secondary"
                                className="flex-1"
                                loading={reviewBookingMutation.isPending}
                                onClick={() =>
                                  reviewBookingMutation.mutate({ id: item.id, decision: "reject" })
                                }
                              >
                                <X className="h-3.5 w-3.5 text-[#B91C1C]" aria-hidden="true" />
                                Decline
                              </Button>
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* QR & Public Booking Card */}
                {qrQuery.data && (
                  <div className="rounded-[14px] border border-[#E8E3DD] bg-white p-4 sm:p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <QrCode className="h-4 w-4 text-[#C65D25]" aria-hidden="true" />
                        <h2 className="text-base font-bold text-[#202020]">
                          Public booking &amp; QR
                        </h2>
                      </div>
                      <Link
                        href="/app/qr"
                        className="text-xs font-semibold text-[#A94B1C] hover:underline"
                      >
                        Open QR poster
                      </Link>
                    </div>
                    <div className="flex min-w-0 items-center gap-2 rounded-[10px] border border-[#E8E3DD] bg-[#FAF8F5] px-3 py-2">
                      <span className="font-token min-w-0 flex-1 truncate text-xs text-[#202020]">
                        {qrQuery.data.public_url}
                      </span>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="shrink-0"
                        onClick={() => {
                          navigator.clipboard?.writeText(qrQuery.data!.public_url);
                          setCopied(true);
                          setTimeout(() => setCopied(false), 2000);
                        }}
                      >
                        {copied ? <Check className="h-3.5 w-3.5 text-[#166534]" /> : <Copy className="h-3.5 w-3.5" />}
                        {copied ? "Copied" : "Copy"}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {clinicId && session && (
        <AddWalkInModal
          clinicId={clinicId}
          sessionId={session.id}
          open={walkInOpen}
          onClose={() => setWalkInOpen(false)}
          onSuccess={refreshAll}
        />
      )}
    </ClinicShell>
  );
}

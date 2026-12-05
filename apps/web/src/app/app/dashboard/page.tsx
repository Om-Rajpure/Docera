"use client";

import type { QueueSessionDTO, QueueSnapshotDTO } from "@docera/shared-types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  ClipboardList,
  ListOrdered,
  Play,
  QrCode,
  UserPlus,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { StatusBadge } from "@/components/data-display/StatusBadge";
import { Alert } from "@/components/feedback/Alert";
import { EmptyState } from "@/components/feedback/EmptyState";
import { Skeleton } from "@/components/feedback/Skeleton";
import { ClinicShell } from "@/components/layout/ClinicShell";
import { Button } from "@/components/primitives/Button";
import { AddWalkInModal } from "@/components/queue/AddWalkInModal";
import { useActiveClinic } from "@/hooks/useClinicContext";
import { apiRequest, createIdempotencyKey } from "@/lib/api-client";

function formatMetricCount(value: number): string {
  return String(value).padStart(2, "0");
}

export default function DashboardPage() {
  const queryClient = useQueryClient();
  const { clinicId, activeMembership, hasPermission } = useActiveClinic();
  const [walkInOpen, setWalkInOpen] = useState(false);

  const sessionQuery = useQuery({
    queryKey: ["queue-session", clinicId],
    enabled: Boolean(clinicId),
    queryFn: () => apiRequest<QueueSessionDTO | null>(`/clinics/${clinicId}/queue-sessions`),
  });

  const snapshotQuery = useQuery({
    queryKey: ["queue-snapshot", clinicId, sessionQuery.data?.id],
    enabled: Boolean(clinicId && sessionQuery.data?.id),
    queryFn: () =>
      apiRequest<QueueSnapshotDTO>(
        `/clinics/${clinicId}/queue-sessions/${sessionQuery.data!.id}/entries`,
      ),
  });

  const openSessionMutation = useMutation({
    mutationFn: () =>
      apiRequest<QueueSessionDTO>(`/clinics/${clinicId}/queue-sessions`, { method: "POST" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["queue-session", clinicId] });
    },
  });

  const nextMutation = useMutation({
    mutationFn: () =>
      apiRequest<QueueSnapshotDTO>(
        `/clinics/${clinicId}/queue-sessions/${sessionQuery.data!.id}/next-patient`,
        { method: "POST", idempotencyKey: createIdempotencyKey() },
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["queue-session", clinicId] });
      queryClient.invalidateQueries({ queryKey: ["queue-snapshot", clinicId] });
    },
  });

  const session = snapshotQuery.data?.session ?? sessionQuery.data;
  const waitingEntries = (snapshotQuery.data?.entries ?? []).filter((e) => e.status === "waiting");
  const canAddWalkIn = Boolean(
    session && session.status === "open" && hasPermission("queue.walkin.create"),
  );

  return (
    <ClinicShell>
      <div className="space-y-4">
        {/* Compact Header & Primary Actions */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-[#202020] sm:text-2xl">Clinic overview</h1>
            <p className="mt-0.5 truncate text-xs sm:text-sm text-[#716A63]">
              {activeMembership?.clinic_name} • Today&apos;s queue &amp; requests
            </p>
          </div>

          <div
            className={`grid gap-2 sm:flex sm:items-center sm:shrink-0 ${
              canAddWalkIn ? "grid-cols-2" : "grid-cols-1"
            }`}
          >
            {canAddWalkIn && (
              <Button
                variant="secondary"
                size="md"
                className="w-full sm:w-auto"
                onClick={() => setWalkInOpen(true)}
              >
                <UserPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Add walk-in</span>
              </Button>
            )}
            <Link
              href="/app/queue"
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-[10px] bg-[#C65D25] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#A94B1C] sm:w-auto"
            >
              <span>Open live queue</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {sessionQuery.isLoading ? (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
        ) : sessionQuery.error ? (
          <Alert variant="error" title="Could not load today's queue">
            Please refresh or check your connection.
          </Alert>
        ) : !session ? (
          <EmptyState
            icon={<ListOrdered className="h-5 w-5" aria-hidden="true" />}
            title="Today's queue is not open yet"
            description="Start a queue session so you can add walk-in patients and accept remote booking requests."
            action={
              hasPermission("queue.session.manage") ? (
                <Button
                  size="lg"
                  loading={openSessionMutation.isPending}
                  onClick={() => openSessionMutation.mutate()}
                >
                  <Play className="h-4 w-4" aria-hidden="true" />
                  Open today&apos;s queue
                </Button>
              ) : null
            }
          />
        ) : (
          <>
            {/* Compact 2x2 Mobile / 4-col Desktop KPI Grid */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
              <div className="flex flex-col justify-between rounded-[12px] border border-[#E8E3DD] bg-white p-3.5 sm:p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#716A63]">
                  Current token
                </p>
                <p className="font-token mt-1 text-2xl font-bold leading-tight text-[#C65D25] sm:text-[28px]">
                  {session.current_entry ? `#${session.current_entry.token_label}` : "—"}
                </p>
                <p className="mt-1 truncate text-xs text-[#716A63]">
                  {session.current_entry
                    ? session.current_entry.patient_display_name
                    : "No patient called"}
                </p>
              </div>

              <div className="flex flex-col justify-between rounded-[12px] border border-[#E8E3DD] bg-white p-3.5 sm:p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#716A63]">
                  Waiting in queue
                </p>
                <p className="font-token mt-1 text-2xl font-bold leading-tight text-[#202020] sm:text-[28px]">
                  {formatMetricCount(session.waiting_count)}
                </p>
                <p className="mt-1 text-xs font-medium text-[#166534]">
                  {session.completed_count} completed today
                </p>
              </div>

              <div className="flex flex-col justify-between rounded-[12px] border border-[#E8E3DD] bg-white p-3.5 sm:p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#716A63]">
                  Pending requests
                </p>
                <p className="font-token mt-1 text-2xl font-bold leading-tight text-[#202020] sm:text-[28px]">
                  {formatMetricCount(session.pending_requests_count)}
                </p>
                <Link
                  href="/app/bookings"
                  className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#A94B1C] hover:underline"
                >
                  Review requests
                </Link>
              </div>

              <div className="flex flex-col justify-between rounded-[12px] border border-[#E8E3DD] bg-white p-3.5 sm:p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#716A63]">
                  Clinic status
                </p>
                <div className="mt-1.5">
                  <StatusBadge status={session.status} />
                </div>
                <p className="font-token mt-1.5 text-xs text-[#716A63]">{session.service_date}</p>
              </div>
            </div>

            {/* Compact Queue Controls + Up Next */}
            <div className="grid gap-4 lg:grid-cols-3">
              <div className="rounded-[12px] border border-[#E8E3DD] bg-white p-4 sm:p-5 space-y-3">
                <h2 className="text-sm font-bold text-[#202020] sm:text-base">
                  Quick queue controls
                </h2>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
                  {hasPermission("queue.entry.call") && (
                    <Button
                      size="md"
                      className="w-full"
                      loading={nextMutation.isPending}
                      disabled={
                        session.status !== "open" ||
                        (session.waiting_count === 0 && !session.current_entry)
                      }
                      onClick={() => nextMutation.mutate()}
                    >
                      Next patient
                    </Button>
                  )}
                  {hasPermission("queue.walkin.create") && (
                    <Button
                      variant="secondary"
                      size="md"
                      className="w-full"
                      disabled={session.status !== "open"}
                      onClick={() => setWalkInOpen(true)}
                    >
                      <UserPlus className="h-4 w-4" aria-hidden="true" />
                      Add walk-in patient
                    </Button>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E8E3DD] pt-2.5 text-xs sm:flex-col sm:items-start sm:text-sm">
                  <Link
                    href="/app/bookings"
                    className="inline-flex items-center gap-1.5 font-semibold text-[#A94B1C] hover:underline"
                  >
                    <ClipboardList className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Booking requests ({session.pending_requests_count})</span>
                  </Link>
                  <Link
                    href="/app/qr"
                    className="inline-flex items-center gap-1.5 font-semibold text-[#202020] hover:underline"
                  >
                    <QrCode className="h-4 w-4 shrink-0 text-[#716A63]" aria-hidden="true" />
                    <span>Share clinic QR &amp; link</span>
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-2 rounded-[12px] border border-[#E8E3DD] bg-white p-4 sm:p-5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[#202020] sm:text-base">
                    Up next in queue
                  </h2>
                  <Link
                    href="/app/queue"
                    className="text-xs font-semibold text-[#A94B1C] hover:underline"
                  >
                    View full board
                  </Link>
                </div>
                {waitingEntries.length === 0 ? (
                  <p className="py-4 text-center text-xs sm:text-sm text-[#716A63]">
                    No patients currently waiting. Add a walk-in or approve an incoming booking
                    request.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#E8E3DD]">
                    {waitingEntries.slice(0, 6).map((entry) => (
                      <li key={entry.id} className="flex items-center justify-between gap-2.5 py-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-token inline-flex h-8 min-w-[40px] items-center justify-center rounded-[8px] bg-[#F1ECE5] px-2 text-xs font-bold text-[#202020]">
                            #{entry.token_label}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-[#202020]">
                              {entry.patient_display_name}
                            </p>
                            <p className="truncate text-xs text-[#716A63] capitalize">
                              {entry.source.replace("_", " ")} •{" "}
                              {entry.has_phone ? "Phone on file" : "No phone"}
                            </p>
                          </div>
                        </div>
                        <StatusBadge status={entry.status} />
                      </li>
                    ))}
                  </ul>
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
          onSuccess={() => {
            queryClient.invalidateQueries({ queryKey: ["queue-session", clinicId] });
            queryClient.invalidateQueries({ queryKey: ["queue-snapshot", clinicId] });
          }}
        />
      )}
    </ClinicShell>
  );
}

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

  return (
    <ClinicShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#202020]">Clinic overview</h1>
            <p className="mt-0.5 text-sm text-[#716A63]">
              {activeMembership?.clinic_name} • Today&apos;s queue & requests
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {session && session.status === "open" && hasPermission("queue.walkin.create") && (
              <Button variant="secondary" onClick={() => setWalkInOpen(true)}>
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                Add walk-in
              </Button>
            )}
            <Link
              href="/app/queue"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[10px] bg-[#C65D25] px-4 text-sm font-semibold text-white hover:bg-[#A94B1C]"
            >
              Open live queue
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {sessionQuery.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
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
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-[14px] border border-[#E8E3DD] bg-white p-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#716A63]">
                  Current token
                </p>
                <p className="font-token mt-2 text-3xl font-bold text-[#C65D25]">
                  {session.current_entry ? `#${session.current_entry.token_label}` : "—"}
                </p>
                <p className="mt-1 text-xs text-[#716A63]">
                  {session.current_entry
                    ? session.current_entry.patient_display_name
                    : "No patient called yet"}
                </p>
              </div>
              <div className="rounded-[14px] border border-[#E8E3DD] bg-white p-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#716A63]">
                  Waiting in queue
                </p>
                <p className="font-token mt-2 text-3xl font-bold text-[#202020]">
                  {session.waiting_count}
                </p>
                <div className="mt-1">
                  <StatusBadge status={session.status} />
                </div>
              </div>
              <div className="rounded-[14px] border border-[#E8E3DD] bg-white p-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#716A63]">
                  Pending requests
                </p>
                <p className="font-token mt-2 text-3xl font-bold text-[#202020]">
                  {session.pending_requests_count}
                </p>
                <Link
                  href="/app/bookings"
                  className="mt-1 inline-block text-xs font-semibold text-[#A94B1C] hover:underline"
                >
                  Review requests
                </Link>
              </div>
              <div className="rounded-[14px] border border-[#E8E3DD] bg-white p-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#716A63]">
                  Completed today
                </p>
                <p className="font-token mt-2 text-3xl font-bold text-[#166534]">
                  {session.completed_count}
                </p>
                <p className="mt-1 text-xs text-[#716A63]">{session.service_date}</p>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              <div className="rounded-[14px] border border-[#E8E3DD] bg-white p-6 space-y-4">
                <h2 className="text-base font-bold text-[#202020]">Quick queue controls</h2>
                <div className="space-y-2.5">
                  {hasPermission("queue.entry.call") && (
                    <Button
                      size="lg"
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
                      size="lg"
                      className="w-full"
                      disabled={session.status !== "open"}
                      onClick={() => setWalkInOpen(true)}
                    >
                      <UserPlus className="h-4 w-4" aria-hidden="true" />
                      Add walk-in patient
                    </Button>
                  )}
                </div>
                <div className="pt-2 border-t border-[#E8E3DD] flex flex-col gap-2 text-sm">
                  <Link
                    href="/app/bookings"
                    className="inline-flex items-center gap-2 font-semibold text-[#A94B1C] hover:underline"
                  >
                    <ClipboardList className="h-4 w-4" aria-hidden="true" />
                    Pending booking requests ({session.pending_requests_count})
                  </Link>
                  <Link
                    href="/app/qr"
                    className="inline-flex items-center gap-2 font-semibold text-[#202020] hover:underline"
                  >
                    <QrCode className="h-4 w-4 text-[#716A63]" aria-hidden="true" />
                    Share clinic QR & booking link
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-2 rounded-[14px] border border-[#E8E3DD] bg-white p-6">
                <div className="flex items-center justify-between gap-2 mb-4">
                  <h2 className="text-base font-bold text-[#202020]">Up next in queue</h2>
                  <Link href="/app/queue" className="text-xs font-semibold text-[#A94B1C] hover:underline">
                    View full board
                  </Link>
                </div>
                {waitingEntries.length === 0 ? (
                  <p className="text-sm text-[#716A63] py-6 text-center">
                    No patients currently waiting. Add a walk-in or approve an incoming booking request.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#E8E3DD]">
                    {waitingEntries.slice(0, 6).map((entry) => (
                      <li key={entry.id} className="flex items-center justify-between py-3 gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="font-token inline-flex h-9 min-w-[44px] items-center justify-center rounded-[8px] bg-[#F1ECE5] px-2 text-sm font-bold text-[#202020]">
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

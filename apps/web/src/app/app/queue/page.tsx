"use client";

import type { QueueEntryDTO, QueueSessionDTO, QueueSnapshotDTO } from "@docera/shared-types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  ListOrdered,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  SkipForward,
  Stethoscope,
  UserPlus,
  Wifi,
  WifiOff,
  XCircle,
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

export default function LiveQueuePage() {
  const queryClient = useQueryClient();
  const { clinicId, hasPermission } = useActiveClinic();
  const [walkInOpen, setWalkInOpen] = useState(false);
  const [tab, setTab] = useState<"active" | "skipped" | "completed">("active");
  const [actionError, setActionError] = useState<string | null>(null);

  const sessionQuery = useQuery({
    queryKey: ["queue-session", clinicId],
    enabled: Boolean(clinicId),
    queryFn: () => apiRequest<QueueSessionDTO | null>(`/clinics/${clinicId}/queue-sessions`),
  });

  const sessionId = sessionQuery.data?.id ?? null;

  const snapshotQuery = useQuery({
    queryKey: ["queue-snapshot", clinicId, sessionId],
    enabled: Boolean(clinicId && sessionId),
    queryFn: () =>
      apiRequest<QueueSnapshotDTO>(`/clinics/${clinicId}/queue-sessions/${sessionId}/entries`),
  });

  const refreshQueue = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["queue-session", clinicId] });
    if (sessionId) {
      queryClient.invalidateQueries({ queryKey: ["queue-snapshot", clinicId, sessionId] });
    }
  }, [clinicId, queryClient, sessionId]);

  const wsState = useQueueRealtime({
    wsPath: sessionId ? `/ws/queue-sessions/${sessionId}` : null,
    currentVersion: snapshotQuery.data?.session.queue_version,
    onSyncRequired: refreshQueue,
  });

  const openSession = useMutation({
    mutationFn: () =>
      apiRequest<QueueSessionDTO>(`/clinics/${clinicId}/queue-sessions`, { method: "POST" }),
    onSuccess: () => {
      setActionError(null);
      refreshQueue();
    },
    onError: (err) => setActionError(err instanceof ApiClientError ? err.message : "Could not open queue."),
  });

  const sessionControl = useMutation({
    mutationFn: (action: "pause" | "resume" | "close") =>
      apiRequest<QueueSessionDTO>(`/clinics/${clinicId}/queue-sessions/${sessionId}/${action}`, {
        method: "POST",
        body: action === "close" ? { force_close_unresolved: true } : undefined,
      }),
    onSuccess: () => {
      setActionError(null);
      refreshQueue();
    },
    onError: (err) => setActionError(err instanceof ApiClientError ? err.message : "Session action failed."),
  });

  const nextPatient = useMutation({
    mutationFn: () =>
      apiRequest<QueueSnapshotDTO>(
        `/clinics/${clinicId}/queue-sessions/${sessionId}/next-patient`,
        { method: "POST", idempotencyKey: createIdempotencyKey() },
      ),
    onSuccess: () => {
      setActionError(null);
      refreshQueue();
    },
    onError: (err) => setActionError(err instanceof ApiClientError ? err.message : "Could not advance queue."),
  });

  const entryAction = useMutation({
    mutationFn: ({ entryId, action, body }: { entryId: string; action: string; body?: unknown }) =>
      apiRequest<QueueEntryDTO>(`/clinics/${clinicId}/queue-entries/${entryId}/${action}`, {
        method: "POST",
        idempotencyKey: createIdempotencyKey(),
        body,
      }),
    onSuccess: () => {
      setActionError(null);
      refreshQueue();
    },
    onError: (err) => setActionError(err instanceof ApiClientError ? err.message : "Queue action failed."),
  });

  const session = snapshotQuery.data?.session ?? sessionQuery.data;
  const entries = snapshotQuery.data?.entries ?? [];
  const waitingEntries = entries.filter((e) => e.status === "waiting");
  const skippedEntries = entries.filter((e) => e.status === "skipped" || e.status === "no_show");
  const completedEntries = entries.filter((e) => e.status === "completed" || e.status === "cancelled");
  const current = session?.current_entry ?? null;

  const listToRender =
    tab === "active" ? waitingEntries : tab === "skipped" ? skippedEntries : completedEntries;

  return (
    <ClinicShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-bold text-[#202020]">Live Queue</h1>
              {session && <StatusBadge status={session.status} />}
            </div>
            <p className="mt-0.5 text-xs text-[#716A63]">
              Online, QR, and walk-in patients in one authoritative queue
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {session && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                  wsState === "connected"
                    ? "border-[#86EFAC] bg-[#DCFCE7] text-[#166534]"
                    : "border-[#FCD34D] bg-[#FEF3C7] text-[#9A5B13]"
                }`}
              >
                {wsState === "connected" ? (
                  <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {wsState === "connected" ? "Live sync" : "Reconnecting"}
              </span>
            )}
            <Button variant="secondary" size="sm" onClick={refreshQueue} aria-label="Refresh queue">
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh
            </Button>
            {session && session.status === "open" && hasPermission("queue.walkin.create") && (
              <Button variant="secondary" onClick={() => setWalkInOpen(true)}>
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                Add walk-in
              </Button>
            )}
          </div>
        </div>

        {wsState !== "connected" && session && (
          <Alert
            variant="warning"
            action={
              <Button variant="secondary" size="sm" onClick={refreshQueue}>
                Sync now
              </Button>
            }
          >
            Live connection is reconnecting. Use Sync now to pull the latest server snapshot.
          </Alert>
        )}

        {actionError && <Alert variant="error">{actionError}</Alert>}

        {sessionQuery.isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-36 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
        ) : !session ? (
          <EmptyState
            icon={<ListOrdered className="h-5 w-5" aria-hidden="true" />}
            title="No active queue session"
            description="Open a queue session for today to start registering walk-ins and reviewing online requests."
            action={
              hasPermission("queue.session.manage") ? (
                <Button
                  size="lg"
                  loading={openSession.isPending}
                  onClick={() => openSession.mutate()}
                >
                  <Play className="h-4 w-4" aria-hidden="true" />
                  Open today&apos;s queue
                </Button>
              ) : null
            }
          />
        ) : (
          <>
            {session.status === "paused" && (
              <Alert
                variant="warning"
                title="Queue is paused"
                action={
                  hasPermission("queue.session.manage") ? (
                    <Button
                      size="sm"
                      loading={sessionControl.isPending}
                      onClick={() => sessionControl.mutate("resume")}
                    >
                      Resume queue
                    </Button>
                  ) : null
                }
              >
                New booking requests and walk-in additions are temporarily paused.
              </Alert>
            )}

            <div className="grid gap-5 lg:grid-cols-3">
              {/* Current Patient & Primary Control */}
              <section className="rounded-[14px] border border-[#E8E3DD] bg-white p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold uppercase tracking-wide text-[#716A63]">
                    Now serving
                  </h2>
                  {current && <StatusBadge status={current.status} />}
                </div>

                {current ? (
                  <div className="rounded-[12px] border border-[#E8E3DD] bg-[#FAF8F5] p-4 space-y-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-token text-4xl font-bold text-[#C65D25]">
                        #{current.token_label}
                      </span>
                      <span className="text-xs font-semibold capitalize text-[#716A63]">
                        {current.source.replace("_", " ")}
                      </span>
                    </div>
                    <p className="text-lg font-bold text-[#202020]">
                      {current.patient_display_name}
                    </p>
                    <p className="text-xs text-[#716A63]">
                      {current.patient_phone_masked
                        ? `Phone: ${current.patient_phone_masked}`
                        : "Walk-in without phone"}
                    </p>

                    <div className="pt-3 flex flex-wrap gap-2">
                      {current.status === "called" && hasPermission("queue.entry.call") && (
                        <Button
                          variant="secondary"
                          size="sm"
                          loading={entryAction.isPending}
                          onClick={() =>
                            entryAction.mutate({ entryId: current.id, action: "start-consultation" })
                          }
                        >
                          <Stethoscope className="h-3.5 w-3.5" aria-hidden="true" />
                          Start consultation
                        </Button>
                      )}
                      {hasPermission("queue.entry.complete") && (
                        <Button
                          variant="secondary"
                          size="sm"
                          loading={entryAction.isPending}
                          onClick={() =>
                            entryAction.mutate({ entryId: current.id, action: "complete" })
                          }
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#166534]" aria-hidden="true" />
                          Complete
                        </Button>
                      )}
                      {current.status === "called" && hasPermission("queue.entry.update") && (
                        <Button
                          variant="tertiary"
                          size="sm"
                          loading={entryAction.isPending}
                          onClick={() => entryAction.mutate({ entryId: current.id, action: "skip" })}
                        >
                          <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                          Skip
                        </Button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-[12px] border border-dashed border-[#E8E3DD] bg-[#FAF8F5] p-6 text-center">
                    <p className="text-sm font-semibold text-[#202020]">No patient currently called</p>
                    <p className="mt-1 text-xs text-[#716A63]">
                      Tap Next patient when you are ready to call from the waiting list.
                    </p>
                  </div>
                )}

                {hasPermission("queue.entry.call") && (
                  <Button
                    size="lg"
                    className="w-full"
                    loading={nextPatient.isPending}
                    disabled={
                      session.status !== "open" || (waitingEntries.length === 0 && !current)
                    }
                    onClick={() => nextPatient.mutate()}
                  >
                    {current ? "Complete & call next patient" : "Call next patient"}
                  </Button>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-[#E8E3DD] text-xs">
                  <Link
                    href="/app/bookings"
                    className="font-semibold text-[#A94B1C] hover:underline"
                  >
                    Pending requests: {session.pending_requests_count}
                  </Link>
                  {hasPermission("queue.session.manage") && session.status !== "closed" && (
                    <div className="flex items-center gap-2">
                      {session.status === "open" ? (
                        <Button
                          variant="tertiary"
                          size="sm"
                          onClick={() => sessionControl.mutate("pause")}
                        >
                          <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                          Pause
                        </Button>
                      ) : (
                        <Button
                          variant="tertiary"
                          size="sm"
                          onClick={() => sessionControl.mutate("resume")}
                        >
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          Resume
                        </Button>
                      )}
                      <Button
                        variant="tertiary"
                        size="sm"
                        className="text-[#B91C1C]"
                        onClick={() => {
                          if (window.confirm("Close this queue session?")) {
                            sessionControl.mutate("close");
                          }
                        }}
                      >
                        Close
                      </Button>
                    </div>
                  )}
                </div>
              </section>

              {/* Queue List */}
              <section className="lg:col-span-2 rounded-[14px] border border-[#E8E3DD] bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8E3DD] pb-3">
                  <div className="flex items-center gap-1.5" role="tablist">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={tab === "active"}
                      onClick={() => setTab("active")}
                      className={`min-h-[36px] rounded-[8px] px-3 text-xs font-semibold cursor-pointer ${
                        tab === "active"
                          ? "bg-[#FDF3EC] text-[#C65D25]"
                          : "text-[#716A63] hover:bg-[#F1ECE5]"
                      }`}
                    >
                      Waiting ({waitingEntries.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={tab === "skipped"}
                      onClick={() => setTab("skipped")}
                      className={`min-h-[36px] rounded-[8px] px-3 text-xs font-semibold cursor-pointer ${
                        tab === "skipped"
                          ? "bg-[#FDF3EC] text-[#C65D25]"
                          : "text-[#716A63] hover:bg-[#F1ECE5]"
                      }`}
                    >
                      Skipped ({skippedEntries.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={tab === "completed"}
                      onClick={() => setTab("completed")}
                      className={`min-h-[36px] rounded-[8px] px-3 text-xs font-semibold cursor-pointer ${
                        tab === "completed"
                          ? "bg-[#FDF3EC] text-[#C65D25]"
                          : "text-[#716A63] hover:bg-[#F1ECE5]"
                      }`}
                    >
                      Completed ({completedEntries.length})
                    </button>
                  </div>
                </div>

                {listToRender.length === 0 ? (
                  <p className="py-10 text-center text-sm text-[#716A63]">
                    {tab === "active"
                      ? "No patients waiting right now. Add a walk-in or review booking requests."
                      : `No ${tab} entries in this session.`}
                  </p>
                ) : (
                  <ul className="divide-y divide-[#E8E3DD]">
                    {listToRender.map((entry) => (
                      <li
                        key={entry.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="font-token inline-flex h-10 min-w-[50px] items-center justify-center rounded-[10px] bg-[#F1ECE5] px-2.5 text-base font-bold text-[#202020]">
                            #{entry.token_label}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="truncate text-sm font-bold text-[#202020]">
                                {entry.patient_display_name}
                              </p>
                              <StatusBadge status={entry.status} />
                            </div>
                            <p className="text-xs text-[#716A63]">
                              <span className="capitalize">{entry.source.replace("_", " ")}</span> •{" "}
                              {entry.has_phone
                                ? entry.patient_phone_masked
                                : "No phone"}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {entry.status === "waiting" && hasPermission("queue.entry.call") && (
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={Boolean(current)}
                              onClick={() =>
                                entryAction.mutate({ entryId: entry.id, action: "call" })
                              }
                            >
                              Call
                            </Button>
                          )}
                          {entry.status === "waiting" && hasPermission("queue.entry.update") && (
                            <>
                              <Button
                                variant="tertiary"
                                size="sm"
                                onClick={() =>
                                  entryAction.mutate({ entryId: entry.id, action: "skip" })
                                }
                              >
                                Skip
                              </Button>
                              <Button
                                variant="tertiary"
                                size="sm"
                                className="text-[#B91C1C]"
                                aria-label={`Cancel token ${entry.token_label}`}
                                onClick={() =>
                                  entryAction.mutate({ entryId: entry.id, action: "cancel" })
                                }
                              >
                                <XCircle className="h-4 w-4" aria-hidden="true" />
                              </Button>
                            </>
                          )}
                          {(entry.status === "skipped" || entry.status === "no_show") &&
                            hasPermission("queue.entry.call") && (
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() =>
                                  entryAction.mutate({
                                    entryId: entry.id,
                                    action: "recall",
                                    body: { target_status: "waiting" },
                                  })
                                }
                              >
                                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                Recall to queue
                              </Button>
                            )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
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
          onSuccess={refreshQueue}
        />
      )}
    </ClinicShell>
  );
}

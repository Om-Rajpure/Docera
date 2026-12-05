"use client";

import type { PublicPatientTrackingDTO } from "@docera/shared-types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MapPin, RefreshCw, Wifi, WifiOff } from "lucide-react";
import { useParams } from "next/navigation";
import { useCallback } from "react";
import { StatusBadge } from "@/components/data-display/StatusBadge";
import { Alert } from "@/components/feedback/Alert";
import { Skeleton } from "@/components/feedback/Skeleton";
import { Button } from "@/components/primitives/Button";
import { DoceraLogo } from "@/components/primitives/DoceraLogo";
import { useQueueRealtime } from "@/hooks/useQueueRealtime";
import { apiRequest } from "@/lib/api-client";

interface TrackingResponse extends PublicPatientTrackingDTO {
  queue_version?: number;
}

export default function PatientTrackingPage() {
  const params = useParams<{ token: string }>();
  const queryClient = useQueryClient();

  const trackQuery = useQuery({
    queryKey: ["public-track", params.token],
    queryFn: () => apiRequest<TrackingResponse>(`/public/track/${params.token}`),
    refetchInterval: 30_000,
  });

  const refresh = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["public-track", params.token] });
  }, [params.token, queryClient]);

  const wsState = useQueueRealtime({
    wsPath: trackQuery.data ? `/ws/track/${params.token}` : null,
    currentVersion: trackQuery.data?.queue_version,
    onSyncRequired: refresh,
  });

  const cancelMutation = useMutation({
    mutationFn: () => apiRequest(`/public/track/${params.token}/cancel`, { method: "POST" }),
    onSuccess: refresh,
  });

  const data = trackQuery.data;

  return (
    <div className="min-h-screen bg-[#FAF8F5] px-4 py-8 text-[#202020]">
      <div className="mx-auto max-w-md space-y-5">
        <div className="flex items-center justify-between">
          <DoceraLogo variant="full" size="sm" />
          {data && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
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
              {wsState === "connected" ? "Live updates" : "Reconnecting"}
            </span>
          )}
        </div>

        {trackQuery.isLoading ? (
          <Skeleton className="h-72 w-full" />
        ) : trackQuery.error || !data ? (
          <Alert variant="error" title="Tracking link unavailable">
            This tracking link is invalid, revoked, or has expired.
          </Alert>
        ) : (
          <div className="rounded-[16px] border border-[#E8E3DD] bg-white p-6 space-y-6">
            <div className="text-center space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#716A63]">
                {data.clinic_name}
              </p>
              <div className="rounded-[14px] bg-[#FAF8F5] border border-[#E8E3DD] py-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#716A63]">
                  Your token
                </p>
                <p className="font-token mt-1 text-5xl font-bold text-[#C65D25]">
                  #{data.token_label}
                </p>
              </div>
              <div className="flex justify-center pt-1">
                <StatusBadge status={data.status} />
              </div>
            </div>

            {data.status === "called" && (
              <Alert variant="success" title="It is your turn!">
                Please proceed to the doctor&apos;s consultation area now.
              </Alert>
            )}

            {data.queue_status === "paused" && (
              <Alert variant="warning" title="Queue temporarily paused">
                The doctor has paused the queue briefly. Updates will resume automatically.
              </Alert>
            )}

            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="rounded-[12px] border border-[#E8E3DD] bg-[#F1ECE5]/60 p-4">
                <p className="text-xs font-semibold text-[#716A63]">People ahead</p>
                <p className="font-token mt-1 text-3xl font-bold text-[#202020]">
                  {data.people_ahead}
                </p>
              </div>
              <div className="rounded-[12px] border border-[#E8E3DD] bg-[#F1ECE5]/60 p-4">
                <p className="text-xs font-semibold text-[#716A63]">Now serving</p>
                <p className="font-token mt-1 text-3xl font-bold text-[#202020]">
                  {data.currently_called_token ? `#${data.currently_called_token}` : "—"}
                </p>
              </div>
            </div>

            {(data.clinic_address || data.public_instructions) && (
              <div className="rounded-[12px] border border-[#E8E3DD] bg-[#FAF8F5] p-4 space-y-2 text-xs text-[#202020]">
                {data.clinic_address && (
                  <p className="flex items-start gap-2 text-[#716A63]">
                    <MapPin className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{data.clinic_address}</span>
                  </p>
                )}
                {data.public_instructions && <p>{data.public_instructions}</p>}
              </div>
            )}

            <div className="flex flex-col gap-2">
              <Button variant="secondary" onClick={refresh}>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Refresh status
              </Button>
              {data.can_cancel && (
                <Button
                  variant="tertiary"
                  className="text-[#B91C1C]"
                  loading={cancelMutation.isPending}
                  onClick={() => {
                    if (window.confirm("Cancel your queue token?")) {
                      cancelMutation.mutate();
                    }
                  }}
                >
                  Cancel my token
                </Button>
              )}
              <p className="text-center text-[11px] text-[#716A63] pt-1">
                Last updated{" "}
                {new Date(data.last_updated_at).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

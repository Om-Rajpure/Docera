"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { StatusBadge } from "@/components/data-display/StatusBadge";
import { Alert } from "@/components/feedback/Alert";
import { Skeleton } from "@/components/feedback/Skeleton";
import { Button } from "@/components/primitives/Button";
import { DoceraLogo } from "@/components/primitives/DoceraLogo";
import { apiRequest } from "@/lib/api-client";

interface BookingStatusResp {
  clinic_name: string;
  clinic_slug: string;
  status: string;
  requested_for_date: string;
  queue_info: { token_label: string; entry_status: string } | null;
  can_cancel: boolean;
}

export default function BookingStatusPage() {
  const params = useParams<{ slug: string; token: string }>();
  const queryClient = useQueryClient();

  const statusQuery = useQuery({
    queryKey: ["public-booking-status", params.token],
    queryFn: () => apiRequest<BookingStatusResp>(`/public/booking-status/${params.token}`),
    refetchInterval: 8_000,
  });

  const cancelMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/public/booking-status/${params.token}/cancel`, { method: "POST" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["public-booking-status", params.token] });
    },
  });

  return (
    <div className="min-h-screen bg-[#FAF8F5] px-4 py-10 text-[#202020]">
      <div className="mx-auto max-w-md space-y-5">
        <div className="flex justify-center">
          <DoceraLogo variant="full" size="sm" />
        </div>

        {statusQuery.isLoading ? (
          <Skeleton className="h-56 w-full" />
        ) : statusQuery.error || !statusQuery.data ? (
          <Alert variant="error">This booking request link is invalid or has expired.</Alert>
        ) : (
          <div className="rounded-[16px] border border-[#E8E3DD] bg-white p-6 space-y-5 text-center">
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#716A63]">
                {statusQuery.data.clinic_name}
              </p>
              <div className="flex justify-center">
                <StatusBadge status={statusQuery.data.status} />
              </div>
            </div>

            {statusQuery.data.status === "pending" && (
              <div className="space-y-2">
                <h1 className="text-xl font-bold text-[#202020]">
                  Request sent — waiting for confirmation
                </h1>
                <p className="text-sm text-[#716A63]">
                  The clinic will review your request shortly. Keep this page open or return to it
                  to see your assigned token.
                </p>
              </div>
            )}

            {statusQuery.data.status === "accepted" && statusQuery.data.queue_info && (
              <div className="space-y-3">
                <h1 className="text-xl font-bold text-[#166534]">Your token is confirmed!</h1>
                <div className="rounded-[12px] bg-[#F1ECE5] py-4">
                  <p className="text-xs font-semibold uppercase text-[#716A63]">Token number</p>
                  <p className="font-token text-4xl font-bold text-[#C65D25]">
                    #{statusQuery.data.queue_info.token_label}
                  </p>
                </div>
                <p className="text-xs text-[#716A63]">
                  Current queue status: <strong className="capitalize">{statusQuery.data.queue_info.entry_status.replace("_", " ")}</strong>
                </p>
              </div>
            )}

            {statusQuery.data.status === "rejected" && (
              <Alert variant="error" title="Request declined">
                The clinic could not confirm this request. Please contact the clinic directly or try
                another session.
              </Alert>
            )}

            {statusQuery.data.status === "cancelled" && (
              <Alert variant="warning" title="Request cancelled">
                This booking request has been cancelled.
              </Alert>
            )}

            <div className="flex flex-col gap-2 pt-2">
              <Button variant="secondary" onClick={() => statusQuery.refetch()}>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Refresh status
              </Button>
              {statusQuery.data.can_cancel && (
                <Button
                  variant="tertiary"
                  className="text-[#B91C1C]"
                  loading={cancelMutation.isPending}
                  onClick={() => cancelMutation.mutate()}
                >
                  Cancel my request
                </Button>
              )}
              <Link
                href={`/c/${params.slug}`}
                className="text-xs font-semibold text-[#A94B1C] hover:underline pt-1"
              >
                Back to clinic page
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

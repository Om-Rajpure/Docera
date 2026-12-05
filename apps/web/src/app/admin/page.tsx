"use client";

import { useQuery } from "@tanstack/react-query";
import { StatusBadge } from "@/components/data-display/StatusBadge";
import { Skeleton } from "@/components/feedback/Skeleton";
import { AdminShell } from "@/components/layout/AdminShell";
import { apiRequest } from "@/lib/api-client";

interface PlatformOverview {
  clinics: { total: number; published: number };
  users: { total: number };
  queue: {
    total_sessions: number;
    active_sessions: number;
    total_entries: number;
    completed_entries: number;
  };
  bookings: { total: number; accepted: number };
  notifications: { queued: number; failed: number };
  outbox_pending: number;
  support: { open_tickets: number; open_incidents: number };
  health: { postgres: string; redis: string };
}

export default function AdminOverviewPage() {
  const overviewQuery = useQuery({
    queryKey: ["admin-overview"],
    queryFn: () => apiRequest<PlatformOverview>("/admin/overview"),
    refetchInterval: 15_000,
  });

  const d = overviewQuery.data;

  return (
    <AdminShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#202020]">Platform overview & service health</h1>
          <p className="text-sm text-[#716A63]">
            PostgreSQL-backed operational summaries. Patient PII is excluded by default.
          </p>
        </div>

        {overviewQuery.isLoading || !d ? (
          <Skeleton className="h-44 w-full" />
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-[14px] border border-[#E8E3DD] bg-white p-5">
                <p className="text-xs font-semibold uppercase text-[#716A63]">Clinics</p>
                <p className="font-token mt-2 text-3xl font-bold">{d.clinics.total}</p>
                <p className="mt-1 text-xs text-[#716A63]">{d.clinics.published} published</p>
              </div>
              <div className="rounded-[14px] border border-[#E8E3DD] bg-white p-5">
                <p className="text-xs font-semibold uppercase text-[#716A63]">Active queues</p>
                <p className="font-token mt-2 text-3xl font-bold text-[#C65D25]">
                  {d.queue.active_sessions}
                </p>
                <p className="mt-1 text-xs text-[#716A63]">{d.queue.total_entries} total entries</p>
              </div>
              <div className="rounded-[14px] border border-[#E8E3DD] bg-white p-5">
                <p className="text-xs font-semibold uppercase text-[#716A63]">Notifications</p>
                <p className="font-token mt-2 text-3xl font-bold">{d.notifications.queued} queued</p>
                <p className="mt-1 text-xs text-[#B91C1C]">{d.notifications.failed} failed</p>
              </div>
              <div className="rounded-[14px] border border-[#E8E3DD] bg-white p-5">
                <p className="text-xs font-semibold uppercase text-[#716A63]">Open support</p>
                <p className="font-token mt-2 text-3xl font-bold">{d.support.open_tickets}</p>
                <p className="mt-1 text-xs text-[#716A63]">
                  Outbox backlog: {d.outbox_pending}
                </p>
              </div>
            </div>

            <div className="rounded-[14px] border border-[#E8E3DD] bg-white p-6 space-y-3">
              <h2 className="text-base font-bold text-[#202020]">Infrastructure health</h2>
              <div className="flex flex-wrap gap-4">
                <div className="flex items-center gap-2 text-sm">
                  <span className="font-semibold">PostgreSQL:</span>
                  <StatusBadge
                    status={d.health.postgres === "up" ? "published" : "suspended"}
                    label={d.health.postgres.toUpperCase()}
                  />
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <span className="font-semibold">Redis:</span>
                  <StatusBadge
                    status={d.health.redis === "up" ? "published" : "suspended"}
                    label={d.health.redis.toUpperCase()}
                  />
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </AdminShell>
  );
}

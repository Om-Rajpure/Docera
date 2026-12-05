"use client";

import { useQuery } from "@tanstack/react-query";
import { StatusBadge } from "@/components/data-display/StatusBadge";
import { Skeleton } from "@/components/feedback/Skeleton";
import { ClinicShell } from "@/components/layout/ClinicShell";
import { useActiveClinic } from "@/hooks/useClinicContext";
import { apiRequest } from "@/lib/api-client";

interface ClinicAnalytics {
  total_sessions: number;
  entries_by_source: Record<string, number>;
  entries_by_status: Record<string, number>;
  bookings_by_status: Record<string, number>;
}

interface HistoryRow {
  entry_id: string;
  service_date: string;
  token_label: string;
  patient_display_name: string;
  source: string;
  status: string;
  joined_at: string;
  completed_at: string | null;
}

export default function ClinicAnalyticsPage() {
  const { clinicId, hasPermission } = useActiveClinic();

  const statsQuery = useQuery({
    queryKey: ["clinic-analytics", clinicId],
    enabled: Boolean(clinicId && hasPermission("analytics.read")),
    queryFn: () => apiRequest<ClinicAnalytics>(`/clinics/${clinicId}/analytics`),
  });

  const historyQuery = useQuery({
    queryKey: ["clinic-history", clinicId],
    enabled: Boolean(clinicId && hasPermission("queue.read")),
    queryFn: () => apiRequest<HistoryRow[]>(`/clinics/${clinicId}/history?limit=50`),
  });

  const totalEntries = Object.values(statsQuery.data?.entries_by_status ?? {}).reduce(
    (a, b) => a + b,
    0,
  );

  return (
    <ClinicShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#202020]">Operational history & statistics</h1>
          <p className="mt-0.5 text-sm text-[#716A63]">
            Live PostgreSQL-backed counts across sessions, walk-ins, QR, and online bookings.
          </p>
        </div>

        {statsQuery.isLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-[14px] border border-[#E8E3DD] bg-white p-5">
              <p className="text-xs font-semibold uppercase text-[#716A63]">Queue sessions</p>
              <p className="font-token mt-2 text-3xl font-bold">{statsQuery.data?.total_sessions ?? 0}</p>
            </div>
            <div className="rounded-[14px] border border-[#E8E3DD] bg-white p-5">
              <p className="text-xs font-semibold uppercase text-[#716A63]">Total tokens issued</p>
              <p className="font-token mt-2 text-3xl font-bold">{totalEntries}</p>
            </div>
            <div className="rounded-[14px] border border-[#E8E3DD] bg-white p-5">
              <p className="text-xs font-semibold uppercase text-[#716A63]">Walk-in entries</p>
              <p className="font-token mt-2 text-3xl font-bold">
                {statsQuery.data?.entries_by_source?.walk_in ?? 0}
              </p>
            </div>
            <div className="rounded-[14px] border border-[#E8E3DD] bg-white p-5">
              <p className="text-xs font-semibold uppercase text-[#716A63]">Completed visits</p>
              <p className="font-token mt-2 text-3xl font-bold text-[#166534]">
                {statsQuery.data?.entries_by_status?.completed ?? 0}
              </p>
            </div>
          </div>
        )}

        <div className="rounded-[14px] border border-[#E8E3DD] bg-white p-6">
          <h2 className="text-base font-bold text-[#202020] mb-4">Recent queue history</h2>
          {historyQuery.isLoading ? (
            <Skeleton className="h-44" />
          ) : (historyQuery.data?.length ?? 0) === 0 ? (
            <p className="py-8 text-center text-sm text-[#716A63]">No queue history recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E8E3DD] text-xs uppercase text-[#716A63]">
                  <tr>
                    <th className="py-2.5 pr-4">Date</th>
                    <th className="py-2.5 pr-4">Token</th>
                    <th className="py-2.5 pr-4">Patient</th>
                    <th className="py-2.5 pr-4">Source</th>
                    <th className="py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E3DD]">
                  {historyQuery.data!.map((row) => (
                    <tr key={row.entry_id}>
                      <td className="py-3 pr-4 text-xs text-[#716A63]">{row.service_date}</td>
                      <td className="py-3 pr-4 font-token font-bold">#{row.token_label}</td>
                      <td className="py-3 pr-4 font-semibold text-[#202020]">{row.patient_display_name}</td>
                      <td className="py-3 pr-4 capitalize text-xs text-[#716A63]">{row.source.replace("_", " ")}</td>
                      <td className="py-3">
                        <StatusBadge status={row.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </ClinicShell>
  );
}

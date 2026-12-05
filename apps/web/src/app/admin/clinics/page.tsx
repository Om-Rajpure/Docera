"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { StatusBadge } from "@/components/data-display/StatusBadge";
import { Alert } from "@/components/feedback/Alert";
import { Skeleton } from "@/components/feedback/Skeleton";
import { AdminShell } from "@/components/layout/AdminShell";
import { Button } from "@/components/primitives/Button";
import { Input } from "@/components/primitives/Input";
import { ApiClientError, apiRequest } from "@/lib/api-client";

interface AdminClinic {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  timezone: string;
  status: string;
  created_at: string;
}

export default function AdminClinicsPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const clinicsQuery = useQuery({
    queryKey: ["admin-clinics", search],
    queryFn: () =>
      apiRequest<AdminClinic[]>(`/admin/clinics${search ? `?query=${encodeURIComponent(search)}` : ""}`),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiRequest(`/admin/clinics/${id}/status`, {
        method: "POST",
        body: { status, reason: reason.trim() || "Administrative review" },
      }),
    onSuccess: () => {
      setError(null);
      setReason("");
      queryClient.invalidateQueries({ queryKey: ["admin-clinics"] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.message : "Action failed."),
  });

  return (
    <AdminShell>
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-bold text-[#202020]">Clinic directory</h1>
          <p className="text-sm text-[#716A63]">Search clinics and perform audited lifecycle controls.</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="Search clinics"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Name or slug..."
          />
          <Input
            label="Audit reason (for status changes)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Support request #104"
          />
        </div>

        {error && <Alert variant="error">{error}</Alert>}

        {clinicsQuery.isLoading ? (
          <Skeleton className="h-56 w-full" />
        ) : (
          <div className="rounded-[14px] border border-[#E8E3DD] bg-white overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E8E3DD] text-xs uppercase text-[#716A63]">
                <tr>
                  <th className="p-4">Clinic</th>
                  <th className="p-4">Slug</th>
                  <th className="p-4">Timezone</th>
                  <th className="p-4">Status</th>
                  <th className="p-4">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E3DD]">
                {(clinicsQuery.data ?? []).map((c) => (
                  <tr key={c.id}>
                    <td className="p-4 font-semibold">{c.name}</td>
                    <td className="p-4 font-token text-xs text-[#716A63]">{c.slug}</td>
                    <td className="p-4 text-xs text-[#716A63]">{c.timezone}</td>
                    <td className="p-4"><StatusBadge status={c.status} /></td>
                    <td className="p-4 flex flex-wrap gap-2">
                      {c.status !== "suspended" ? (
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => statusMutation.mutate({ id: c.id, status: "suspended" })}
                        >
                          Suspend
                        </Button>
                      ) : (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => statusMutation.mutate({ id: c.id, status: "published" })}
                        >
                          Restore
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AdminShell>
  );
}

"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Skeleton } from "@/components/feedback/Skeleton";
import { AdminShell } from "@/components/layout/AdminShell";
import { Button } from "@/components/primitives/Button";
import { Input } from "@/components/primitives/Input";
import { apiRequest } from "@/lib/api-client";

interface AuditRow {
  id: string;
  action: string;
  actor_type: string;
  resource_type: string;
  resource_id: string;
  created_at: string;
}

interface FlagRow {
  id: string;
  key: string;
  enabled: boolean;
  owner_label: string;
}

export default function AdminAuditPage() {
  const queryClient = useQueryClient();
  const [flagKey, setFlagKey] = useState("");

  const auditQuery = useQuery({
    queryKey: ["admin-audit"],
    queryFn: () => apiRequest<AuditRow[]>("/admin/audit-logs?limit=50"),
  });

  const flagsQuery = useQuery({
    queryKey: ["admin-flags"],
    queryFn: () => apiRequest<FlagRow[]>("/admin/feature-flags"),
  });

  const toggleFlag = useMutation({
    mutationFn: ({ key, enabled }: { key: string; enabled: boolean }) =>
      apiRequest("/admin/feature-flags", { method: "PUT", body: { key, enabled } }),
    onSuccess: () => {
      setFlagKey("");
      queryClient.invalidateQueries({ queryKey: ["admin-flags"] });
    },
  });

  return (
    <AdminShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#202020]">Audit history & feature flags</h1>
          <p className="text-sm text-[#716A63]">Append-only audit trail across platform and clinic events.</p>
        </div>

        <div className="rounded-[14px] border border-[#E8E3DD] bg-white p-6 space-y-4">
          <h2 className="text-base font-bold">Feature flags</h2>
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              if (flagKey.trim()) toggleFlag.mutate({ key: flagKey.trim(), enabled: true });
            }}
            className="flex flex-wrap gap-3 items-end"
          >
            <Input
              label="Flag key"
              value={flagKey}
              onChange={(e) => setFlagKey(e.target.value)}
              placeholder="e.g. whatsapp_auto_reminder"
            />
            <Button type="submit" loading={toggleFlag.isPending}>Add / Enable</Button>
          </form>
          <div className="flex flex-wrap gap-2">
            {(flagsQuery.data ?? []).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => toggleFlag.mutate({ key: f.key, enabled: !f.enabled })}
                className={`rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer ${
                  f.enabled ? "bg-[#DCFCE7] border-[#86EFAC] text-[#166534]" : "bg-[#F1ECE5] border-[#E8E3DD] text-[#716A63]"
                }`}
              >
                {f.key}: {f.enabled ? "ON" : "OFF"}
              </button>
            ))}
          </div>
        </div>

        {auditQuery.isLoading ? (
          <Skeleton className="h-56" />
        ) : (
          <div className="rounded-[14px] border border-[#E8E3DD] bg-white overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E8E3DD] uppercase text-[#716A63]">
                <tr>
                  <th className="p-3.5">Timestamp</th>
                  <th className="p-3.5">Action</th>
                  <th className="p-3.5">Actor</th>
                  <th className="p-3.5">Resource</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E3DD]">
                {(auditQuery.data ?? []).map((row) => (
                  <tr key={row.id}>
                    <td className="p-3.5 text-[#716A63]">{new Date(row.created_at).toLocaleString()}</td>
                    <td className="p-3.5 font-token font-semibold">{row.action}</td>
                    <td className="p-3.5 capitalize">{row.actor_type}</td>
                    <td className="p-3.5 text-[#716A63]">{row.resource_type}</td>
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

"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { StatusBadge } from "@/components/data-display/StatusBadge";
import { Skeleton } from "@/components/feedback/Skeleton";
import { AdminShell } from "@/components/layout/AdminShell";
import { Button } from "@/components/primitives/Button";
import { Input } from "@/components/primitives/Input";
import { apiRequest } from "@/lib/api-client";

interface AdminUser {
  id: string;
  full_name: string;
  email_masked: string | null;
  status: string;
  platform_role: string | null;
}

export default function AdminUsersPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const usersQuery = useQuery({
    queryKey: ["admin-users", search],
    queryFn: () =>
      apiRequest<AdminUser[]>(`/admin/users${search ? `?query=${encodeURIComponent(search)}` : ""}`),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiRequest(`/admin/users/${id}/status`, {
        method: "POST",
        body: { status, reason: "Operator account review" },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-users"] }),
  });

  return (
    <AdminShell>
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-bold text-[#202020]">User directory</h1>
          <p className="text-sm text-[#716A63]">Emails are masked by default in list views.</p>
        </div>

        <Input
          label="Search users"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Name or email..."
        />

        {usersQuery.isLoading ? (
          <Skeleton className="h-56 w-full" />
        ) : (
          <div className="rounded-[14px] border border-[#E8E3DD] bg-white overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E8E3DD] text-xs uppercase text-[#716A63]">
                <tr>
                  <th className="p-4">Name</th>
                  <th className="p-4">Email</th>
                  <th className="p-4">Platform role</th>
                  <th className="p-4">Status</th>
                  <th className="p-4">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E3DD]">
                {(usersQuery.data ?? []).map((u) => (
                  <tr key={u.id}>
                    <td className="p-4 font-semibold">{u.full_name}</td>
                    <td className="p-4 text-xs text-[#716A63]">{u.email_masked || "—"}</td>
                    <td className="p-4 text-xs">{u.platform_role || "clinic user"}</td>
                    <td className="p-4">
                      <StatusBadge status={u.status === "active" ? "published" : "suspended"} label={u.status} />
                    </td>
                    <td className="p-4">
                      {u.status === "active" ? (
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => statusMutation.mutate({ id: u.id, status: "suspended" })}
                        >
                          Suspend
                        </Button>
                      ) : (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => statusMutation.mutate({ id: u.id, status: "active" })}
                        >
                          Reactivate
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

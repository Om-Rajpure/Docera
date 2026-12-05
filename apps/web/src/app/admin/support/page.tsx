"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { StatusBadge } from "@/components/data-display/StatusBadge";
import { Skeleton } from "@/components/feedback/Skeleton";
import { AdminShell } from "@/components/layout/AdminShell";
import { Button } from "@/components/primitives/Button";
import { Input } from "@/components/primitives/Input";
import { apiRequest } from "@/lib/api-client";

interface Ticket {
  id: string;
  ticket_code: string;
  requester_ref: string;
  category: string;
  severity: string;
  summary: string;
  status: string;
  created_at: string;
}

export default function AdminSupportPage() {
  const queryClient = useQueryClient();
  const [requester, setRequester] = useState("");
  const [category, setCategory] = useState("queue");
  const [summary, setSummary] = useState("");

  const ticketsQuery = useQuery({
    queryKey: ["admin-tickets"],
    queryFn: () => apiRequest<Ticket[]>("/admin/tickets"),
  });

  const createTicket = useMutation({
    mutationFn: () =>
      apiRequest("/admin/tickets", {
        method: "POST",
        body: { requester_ref: requester, category, severity: "medium", summary },
      }),
    onSuccess: () => {
      setRequester("");
      setSummary("");
      queryClient.invalidateQueries({ queryKey: ["admin-tickets"] });
    },
  });

  return (
    <AdminShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#202020]">Support tickets</h1>
          <p className="text-sm text-[#716A63]">
            Metadata-first support triage without exposing patient records.
          </p>
        </div>

        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            createTicket.mutate();
          }}
          className="rounded-[14px] border border-[#E8E3DD] bg-white p-6 grid gap-4 sm:grid-cols-4 items-end"
        >
          <Input
            label="Requester"
            required
            value={requester}
            onChange={(e) => setRequester(e.target.value)}
            placeholder="Clinic owner ref"
          />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="tkt-cat" className="text-sm font-medium">Category</label>
            <select
              id="tkt-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="min-h-[44px] rounded-[10px] border border-[#E8E3DD] bg-white px-3 text-sm"
            >
              <option value="queue">Queue</option>
              <option value="booking">Booking</option>
              <option value="notification">Notification</option>
              <option value="account">Account</option>
            </select>
          </div>
          <Input
            label="Summary"
            required
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Short non-PII summary"
          />
          <Button type="submit" loading={createTicket.isPending}>
            Log ticket
          </Button>
        </form>

        {ticketsQuery.isLoading ? (
          <Skeleton className="h-48" />
        ) : (
          <div className="rounded-[14px] border border-[#E8E3DD] bg-white overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E8E3DD] text-xs uppercase text-[#716A63]">
                <tr>
                  <th className="p-4">Code</th>
                  <th className="p-4">Category</th>
                  <th className="p-4">Summary</th>
                  <th className="p-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E3DD]">
                {(ticketsQuery.data ?? []).map((t) => (
                  <tr key={t.id}>
                    <td className="p-4 font-token font-bold">{t.ticket_code}</td>
                    <td className="p-4 capitalize text-xs">{t.category}</td>
                    <td className="p-4">{t.summary}</td>
                    <td className="p-4"><StatusBadge status="pending" label={t.status} /></td>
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

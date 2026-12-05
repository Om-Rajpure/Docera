"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Trash2, UserPlus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { StatusBadge } from "@/components/data-display/StatusBadge";
import { Alert } from "@/components/feedback/Alert";
import { Skeleton } from "@/components/feedback/Skeleton";
import { ClinicShell } from "@/components/layout/ClinicShell";
import { Button } from "@/components/primitives/Button";
import { Input } from "@/components/primitives/Input";
import { useActiveClinic } from "@/hooks/useClinicContext";
import { ApiClientError, apiRequest } from "@/lib/api-client";

interface MemberRow {
  membership_id: string;
  user_id: string;
  full_name: string;
  email: string | null;
  role: string;
  status: string;
  permissions: string[];
}

export default function TeamManagementPage() {
  const queryClient = useQueryClient();
  const { clinicId, hasPermission } = useActiveClinic();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"receptionist" | "doctor">("receptionist");
  const [bundle, setBundle] = useState<"basic" | "queue_operator">("basic");
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const membersQuery = useQuery({
    queryKey: ["clinic-members", clinicId],
    enabled: Boolean(clinicId && hasPermission("clinic.members.read")),
    queryFn: () => apiRequest<MemberRow[]>(`/clinics/${clinicId}/members`),
  });

  const inviteMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ invite_url: string }>(`/clinics/${clinicId}/invitations`, {
        method: "POST",
        body: { email, role, permission_bundle: role === "receptionist" ? bundle : undefined },
      }),
    onSuccess: (res) => {
      setError(null);
      setInviteUrl(res.invite_url);
      setEmail("");
      queryClient.invalidateQueries({ queryKey: ["clinic-members", clinicId] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.message : "Could not send invitation."),
  });

  const revokeMutation = useMutation({
    mutationFn: (membershipId: string) =>
      apiRequest(`/clinics/${clinicId}/members/${membershipId}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["clinic-members", clinicId] });
    },
  });

  return (
    <ClinicShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#202020]">Team & receptionist access</h1>
          <p className="mt-0.5 text-sm text-[#716A63]">
            Staff access is optional. Solo doctors can run everything alone or grant scoped receptionist permissions.
          </p>
        </div>

        {error && <Alert variant="error">{error}</Alert>}

        {inviteUrl && (
          <Alert
            variant="success"
            title="Invitation created"
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  navigator.clipboard?.writeText(inviteUrl);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied ? "Copied" : "Copy link"}
              </Button>
            }
          >
            Share this single-use invitation link with your staff member:{" "}
            <span className="font-token break-all">{inviteUrl}</span>
          </Alert>
        )}

        <div className="grid gap-6 lg:grid-cols-3">
          {hasPermission("clinic.members.invite") && (
            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                inviteMutation.mutate();
              }}
              className="rounded-[14px] border border-[#E8E3DD] bg-white p-6 space-y-4 h-fit"
            >
              <div className="flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-[#C65D25]" aria-hidden="true" />
                <h2 className="text-base font-bold text-[#202020]">Invite staff member</h2>
              </div>
              <Input
                label="Staff email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="reception@clinic.in"
              />
              <div className="flex flex-col gap-1.5">
                <label htmlFor="staff-role" className="text-sm font-medium text-[#202020]">
                  Role
                </label>
                <select
                  id="staff-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as "receptionist" | "doctor")}
                  className="min-h-[44px] rounded-[10px] border border-[#E8E3DD] bg-white px-3 text-sm"
                >
                  <option value="receptionist">Receptionist</option>
                  <option value="doctor">Doctor</option>
                </select>
              </div>
              {role === "receptionist" && (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="staff-bundle" className="text-sm font-medium text-[#202020]">
                    Permission scope
                  </label>
                  <select
                    id="staff-bundle"
                    value={bundle}
                    onChange={(e) => setBundle(e.target.value as "basic" | "queue_operator")}
                    className="min-h-[44px] rounded-[10px] border border-[#E8E3DD] bg-white px-3 text-sm"
                  >
                    <option value="basic">Basic intake (view queue + add walk-ins)</option>
                    <option value="queue_operator">
                      Queue operator (accept requests + call patients)
                    </option>
                  </select>
                </div>
              )}
              <Button type="submit" loading={inviteMutation.isPending} className="w-full">
                Create invitation
              </Button>
            </form>
          )}

          <div className="lg:col-span-2 rounded-[14px] border border-[#E8E3DD] bg-white p-6 space-y-4">
            <h2 className="text-base font-bold text-[#202020]">Clinic members</h2>
            {membersQuery.isLoading ? (
              <Skeleton className="h-36" />
            ) : (
              <ul className="divide-y divide-[#E8E3DD]">
                {(membersQuery.data ?? []).map((m) => (
                  <li key={m.membership_id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-bold text-[#202020]">{m.full_name}</p>
                        <StatusBadge status={m.status === "active" ? "published" : "rejected"} label={m.status} />
                      </div>
                      <p className="text-xs text-[#716A63]">
                        {m.email} • Role: <span className="capitalize font-semibold">{m.role}</span> •{" "}
                        {m.permissions.length} permissions
                      </p>
                    </div>
                    {m.role !== "owner" && m.status === "active" && hasPermission("clinic.members.revoke") && (
                      <Button
                        variant="tertiary"
                        size="sm"
                        className="text-[#B91C1C]"
                        onClick={() => revokeMutation.mutate(m.membership_id)}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        Revoke
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </ClinicShell>
  );
}

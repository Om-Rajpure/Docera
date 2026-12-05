"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { OperatingHoursCard } from "@/components/clinic/OperatingHoursCard";
import { StaffManagementCard } from "@/components/clinic/StaffManagementCard";
import { StatusBadge } from "@/components/data-display/StatusBadge";
import { Alert } from "@/components/feedback/Alert";
import { Skeleton } from "@/components/feedback/Skeleton";
import { ClinicShell } from "@/components/layout/ClinicShell";
import { Button } from "@/components/primitives/Button";
import { Input } from "@/components/primitives/Input";
import { useActiveClinic } from "@/hooks/useClinicContext";
import { ApiClientError, apiRequest } from "@/lib/api-client";
import type { OperatingHourItem } from "@/lib/operating-hours";

interface ClinicSettings {
  require_booking_approval: boolean;
  allow_walk_ins: boolean;
  token_prefix: string;
  public_tracking_enabled: boolean;
  auto_start_on_call: boolean;
}

interface ClinicProfileSummary {
  id: string;
  operating_hours: OperatingHourItem[];
}

interface NotificationLog {
  id: string;
  channel: string;
  template_key: string;
  recipient_reference: string | null;
  status: string;
  last_error_code: string | null;
  created_at: string;
}

export default function ClinicSettingsPage() {
  const queryClient = useQueryClient();
  const { clinicId, hasPermission } = useActiveClinic();
  const canManageSettings = hasPermission("clinic.settings.manage");
  const canManageStaff = hasPermission("clinic.members.read");

  const [requireApproval, setRequireApproval] = useState(true);
  const [allowWalkIns, setAllowWalkIns] = useState(true);
  const [tokenPrefix, setTokenPrefix] = useState("");
  const [autoStart, setAutoStart] = useState(false);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const settingsQuery = useQuery({
    queryKey: ["clinic-settings", clinicId],
    enabled: Boolean(clinicId && canManageSettings),
    queryFn: () => apiRequest<ClinicSettings>(`/clinics/${clinicId}/settings`),
  });

  const clinicQuery = useQuery({
    queryKey: ["clinic-profile", clinicId],
    enabled: Boolean(clinicId && canManageSettings),
    queryFn: () => apiRequest<ClinicProfileSummary>(`/clinics/${clinicId}`),
  });

  const notificationsQuery = useQuery({
    queryKey: ["clinic-notifications", clinicId],
    enabled: Boolean(clinicId && canManageSettings),
    queryFn: () => apiRequest<NotificationLog[]>(`/clinics/${clinicId}/notifications`),
  });

  useEffect(() => {
    if (!settingsQuery.data) return;
    setRequireApproval(settingsQuery.data.require_booking_approval);
    setAllowWalkIns(settingsQuery.data.allow_walk_ins);
    setTokenPrefix(settingsQuery.data.token_prefix || "");
    setAutoStart(settingsQuery.data.auto_start_on_call);
  }, [settingsQuery.data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/clinics/${clinicId}/settings`, {
        method: "PATCH",
        body: {
          require_booking_approval: requireApproval,
          allow_walk_ins: allowWalkIns,
          token_prefix: tokenPrefix,
          auto_start_on_call: autoStart,
        },
      }),
    onSuccess: () => {
      setNotice({ type: "success", text: "Queue & booking settings updated." });
      queryClient.invalidateQueries({ queryKey: ["clinic-settings", clinicId] });
    },
    onError: (err) =>
      setNotice({
        type: "error",
        text: err instanceof ApiClientError ? err.message : "Failed to save.",
      }),
  });

  if (!canManageSettings) {
    return (
      <ClinicShell>
        <div className="mx-auto max-w-xl py-6">
          <Alert variant="error" title="Restricted clinic settings">
            Only clinic owners or administrators can modify operating hours, queue settings, and
            staff access.
          </Alert>
        </div>
      </ClinicShell>
    );
  }

  return (
    <ClinicShell>
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-bold text-[#202020] sm:text-2xl">Clinic settings</h1>
          <p className="mt-0.5 text-sm text-[#716A63]">
            Manage operating hours, staff access, queue behavior, and notification logs.
          </p>
        </div>

        {notice && (
          <Alert variant={notice.type === "success" ? "success" : "error"}>{notice.text}</Alert>
        )}

        {/* Operating Hours Compact Summary & Editor */}
        {clinicId &&
          (clinicQuery.isLoading ? (
            <Skeleton className="h-36 w-full" />
          ) : clinicQuery.data ? (
            <OperatingHoursCard
              clinicId={clinicId}
              hours={clinicQuery.data.operating_hours}
              canEdit={canManageSettings}
            />
          ) : null)}

        {/* Staff Management */}
        {clinicId && canManageStaff && (
          <StaffManagementCard
            clinicId={clinicId}
            canInvite={hasPermission("clinic.members.invite")}
            canUpdateRole={hasPermission("clinic.members.role_update")}
            canRevoke={hasPermission("clinic.members.revoke")}
          />
        )}

        {/* Queue Preferences & Notification Log */}
        {settingsQuery.isLoading ? (
          <Skeleton className="h-56 w-full" />
        ) : (
          <div className="grid gap-5 lg:grid-cols-2">
            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                saveMutation.mutate();
              }}
              className="rounded-[14px] border border-[#E8E3DD] bg-white p-5 sm:p-6 space-y-4"
            >
              <h2 className="text-base font-bold text-[#202020]">Queue preferences</h2>

              <label className="flex items-start gap-2.5 text-sm">
                <input
                  type="checkbox"
                  checked={requireApproval}
                  onChange={(e) => setRequireApproval(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[#C65D25]"
                />
                <span>
                  <strong>Require manual approval for online/QR requests</strong>
                  <span className="block text-xs text-[#716A63]">
                    Recommended default: requests wait in Booking Requests until accepted.
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 text-sm">
                <input
                  type="checkbox"
                  checked={allowWalkIns}
                  onChange={(e) => setAllowWalkIns(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[#C65D25]"
                />
                <span>
                  <strong>Allow manual walk-in registration</strong>
                  <span className="block text-xs text-[#716A63]">
                    Doctors and authorized staff can add walk-ins with or without a phone number.
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 text-sm">
                <input
                  type="checkbox"
                  checked={autoStart}
                  onChange={(e) => setAutoStart(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[#C65D25]"
                />
                <span>
                  <strong>Move Next Patient straight to In Consultation</strong>
                  <span className="block text-xs text-[#716A63]">
                    Skips the intermediate Called step for faster solo-doctor operation.
                  </span>
                </span>
              </label>

              <Input
                label="Token prefix"
                optionalLabel="optional"
                maxLength={10}
                value={tokenPrefix}
                onChange={(e) => setTokenPrefix(e.target.value)}
                placeholder="e.g. A (renders A-001)"
              />

              <Button type="submit" loading={saveMutation.isPending}>
                Save settings
              </Button>
            </form>

            <div className="rounded-[14px] border border-[#E8E3DD] bg-white p-5 sm:p-6 space-y-4">
              <h2 className="text-base font-bold text-[#202020]">Recent notification deliveries</h2>
              <p className="text-xs text-[#716A63]">
                WhatsApp and operational notifications run asynchronously so messaging errors never
                interrupt your queue.
              </p>
              {notificationsQuery.isLoading ? (
                <Skeleton className="h-32" />
              ) : (notificationsQuery.data?.length ?? 0) === 0 ? (
                <p className="py-6 text-center text-sm text-[#716A63]">
                  No notification attempts yet.
                </p>
              ) : (
                <ul className="divide-y divide-[#E8E3DD] text-xs">
                  {notificationsQuery.data!.slice(0, 10).map((n) => (
                    <li key={n.id} className="flex items-center justify-between py-2.5 gap-2">
                      <div>
                        <p className="font-semibold text-[#202020]">{n.template_key}</p>
                        <p className="text-[#716A63]">
                          {n.channel.toUpperCase()} • {n.recipient_reference || "—"}
                          {n.last_error_code ? ` • ${n.last_error_code}` : ""}
                        </p>
                      </div>
                      <StatusBadge
                        status={
                          n.status === "sent"
                            ? "completed"
                            : n.status === "failed"
                              ? "rejected"
                              : "pending"
                        }
                        label={n.status}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </ClinicShell>
  );
}

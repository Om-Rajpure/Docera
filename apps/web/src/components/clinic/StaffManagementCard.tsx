"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Copy,
  Eye,
  Mail,
  Phone,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  UserCheck,
  UserX,
  Users,
  X,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { StatusBadge } from "@/components/data-display/StatusBadge";
import { Alert } from "@/components/feedback/Alert";
import { Skeleton } from "@/components/feedback/Skeleton";
import { Button } from "@/components/primitives/Button";
import { Input } from "@/components/primitives/Input";
import { ApiClientError, apiRequest } from "@/lib/api-client";
import { sanitizeIndianMobileInput, validateOptionalIndianMobile } from "@/lib/phone";

interface MemberRow {
  membership_id: string;
  user_id: string;
  full_name: string;
  email: string | null;
  phone_e164: string | null;
  role: string;
  status: string;
  permission_bundle: string | null;
  permissions: string[];
  joined_at: string | null;
}

interface InvitationRow {
  id: string;
  full_name: string | null;
  email: string | null;
  phone_e164: string | null;
  role: string;
  permission_bundle: string | null;
  status: string;
  expires_at: string;
  created_at: string;
}

interface InviteResponse {
  invitation_id: string;
  invite_url: string;
  delivery_configured: boolean;
  delivery_channel: string;
}

interface StaffManagementCardProps {
  clinicId: string;
  canInvite: boolean;
  canUpdateRole: boolean;
  canRevoke: boolean;
}

function formatRoleLabel(role: string): string {
  return role.replace(/_/g, " ");
}

function formatDisplayPhone(phone: string | null): string | null {
  if (!phone) return null;
  return phone.startsWith("+91") && phone.length === 13 ? phone.slice(3) : phone;
}

export function StaffManagementCard({
  clinicId,
  canInvite,
  canUpdateRole,
  canRevoke,
}: StaffManagementCardProps) {
  const queryClient = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [mobile, setMobile] = useState("");
  const [mobileTouched, setMobileTouched] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"receptionist" | "doctor">("receptionist");
  const [bundle, setBundle] = useState<"basic" | "queue_operator">("basic");
  const [formError, setFormError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [createdInvite, setCreatedInvite] = useState<InviteResponse | null>(null);
  const [copied, setCopied] = useState(false);
  const [inspectedMemberId, setInspectedMemberId] = useState<string | null>(null);

  const membersQuery = useQuery({
    queryKey: ["clinic-members", clinicId],
    enabled: Boolean(clinicId),
    queryFn: () => apiRequest<MemberRow[]>(`/clinics/${clinicId}/members`),
  });

  const invitationsQuery = useQuery({
    queryKey: ["clinic-invitations", clinicId],
    enabled: Boolean(clinicId),
    queryFn: () => apiRequest<InvitationRow[]>(`/clinics/${clinicId}/invitations`),
  });

  const refreshStaff = () => {
    queryClient.invalidateQueries({ queryKey: ["clinic-members", clinicId] });
    queryClient.invalidateQueries({ queryKey: ["clinic-invitations", clinicId] });
  };

  const inviteMutation = useMutation({
    mutationFn: () =>
      apiRequest<InviteResponse>(`/clinics/${clinicId}/invitations`, {
        method: "POST",
        body: {
          full_name: fullName.trim(),
          email: email.trim().toLowerCase(),
          phone_e164: mobile.trim(),
          role,
          permission_bundle: role === "receptionist" ? bundle : undefined,
        },
      }),
    onSuccess: (res) => {
      setFormError(null);
      setActionNotice(null);
      setCreatedInvite(res);
      setFullName("");
      setMobile("");
      setMobileTouched(false);
      setEmail("");
      setRole("receptionist");
      setBundle("basic");
      setFormOpen(false);
      refreshStaff();
    },
    onError: (err) => {
      setFormError(
        err instanceof ApiClientError ? err.message : "Could not create staff invitation.",
      );
    },
  });

  const memberStatusMutation = useMutation({
    mutationFn: ({
      membershipId,
      status,
      permissionBundle,
    }: {
      membershipId: string;
      status?: "active" | "suspended";
      permissionBundle?: "basic" | "queue_operator";
    }) =>
      apiRequest(`/clinics/${clinicId}/members/${membershipId}`, {
        method: "PATCH",
        body: {
          ...(status ? { status } : {}),
          ...(permissionBundle ? { permission_bundle: permissionBundle } : {}),
        },
      }),
    onSuccess: () => {
      setActionNotice({ type: "success", text: "Staff access updated." });
      refreshStaff();
    },
    onError: (err) => {
      setActionNotice({
        type: "error",
        text: err instanceof ApiClientError ? err.message : "Could not update member.",
      });
    },
  });

  const removeMemberMutation = useMutation({
    mutationFn: (membershipId: string) =>
      apiRequest(`/clinics/${clinicId}/members/${membershipId}`, { method: "DELETE" }),
    onSuccess: () => {
      setActionNotice({ type: "success", text: "Clinic access removed for this member." });
      refreshStaff();
    },
    onError: (err) => {
      setActionNotice({
        type: "error",
        text: err instanceof ApiClientError ? err.message : "Could not remove member.",
      });
    },
  });

  const resendInviteMutation = useMutation({
    mutationFn: (invitationId: string) =>
      apiRequest<InviteResponse>(`/clinics/${clinicId}/invitations/${invitationId}/resend`, {
        method: "POST",
      }),
    onSuccess: (res) => {
      setCreatedInvite(res);
      setActionNotice({ type: "success", text: "Fresh activation link generated." });
      refreshStaff();
    },
    onError: (err) => {
      setActionNotice({
        type: "error",
        text: err instanceof ApiClientError ? err.message : "Could not resend invitation.",
      });
    },
  });

  const revokeInviteMutation = useMutation({
    mutationFn: (invitationId: string) =>
      apiRequest(`/clinics/${clinicId}/invitations/${invitationId}/revoke`, {
        method: "POST",
      }),
    onSuccess: () => {
      setActionNotice({ type: "success", text: "Invitation revoked." });
      refreshStaff();
    },
    onError: (err) => {
      setActionNotice({
        type: "error",
        text: err instanceof ApiClientError ? err.message : "Could not revoke invitation.",
      });
    },
  });

  const mobileRequiredError =
    mobile.length === 0
      ? "Enter a 10-digit Indian mobile number."
      : validateOptionalIndianMobile(mobile);
  const showMobileError =
    (mobile.length > 0 && !/^[6-9]/.test(mobile)) || mobileTouched
      ? (mobileRequiredError ?? undefined)
      : undefined;

  function handleInviteSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setMobileTouched(true);

    if (fullName.trim().length < 2) {
      setFormError("Enter the receptionist's full name (at least 2 characters).");
      return;
    }
    if (mobileRequiredError) {
      setFormError(mobileRequiredError);
      return;
    }
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setFormError("Enter a valid email address for account sign-in.");
      return;
    }

    inviteMutation.mutate();
  }

  const visibleMembers = (membersQuery.data ?? []).filter((m) => m.status !== "revoked");
  const visibleInvitations = (invitationsQuery.data ?? []).filter(
    (inv) => inv.status === "pending" || inv.status === "expired",
  );

  return (
    <section
      aria-labelledby="staff-management-heading"
      className="rounded-[14px] border border-[#E8E3DD] bg-white p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[#C65D25]" aria-hidden="true" />
            <h2 id="staff-management-heading" className="text-base font-bold text-[#202020]">
              Staff Management
            </h2>
          </div>
          <p className="text-xs text-[#716A63]">Manage the people who help run your clinic.</p>
        </div>

        {canInvite && (
          <Button
            variant={formOpen ? "secondary" : "primary"}
            size="sm"
            onClick={() => {
              setFormError(null);
              setFormOpen((prev) => !prev);
            }}
          >
            {formOpen ? (
              <>
                <X className="h-4 w-4" aria-hidden="true" />
                Close form
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add receptionist
              </>
            )}
          </Button>
        )}
      </div>

      {actionNotice && (
        <Alert variant={actionNotice.type === "success" ? "success" : "error"}>
          {actionNotice.text}
        </Alert>
      )}

      {createdInvite && (
        <Alert
          variant={createdInvite.delivery_configured ? "success" : "info"}
          title={
            createdInvite.delivery_configured
              ? "Invitation sent"
              : "Invitation created (manual link sharing required)"
          }
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                navigator.clipboard?.writeText(createdInvite.invite_url);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? "Copied" : "Copy link"}
            </Button>
          }
        >
          <p>
            {createdInvite.delivery_configured
              ? "An invitation email was queued. You can also share this single-use activation link:"
              : "Automated email/SMS delivery is not configured in this environment yet. Share this single-use activation link with your staff member so they can set their password:"}
          </p>
          <p className="font-token mt-1.5 break-all text-xs text-[#202020]">
            {createdInvite.invite_url}
          </p>
        </Alert>
      )}

      {formOpen && canInvite && (
        <form
          onSubmit={handleInviteSubmit}
          noValidate
          className="rounded-[12px] border border-[#E8E3DD] bg-[#FAF8F5] p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#202020]">
              Invite {role === "receptionist" ? "receptionist" : "doctor"}
            </h3>
            <div className="inline-flex rounded-[8px] border border-[#E8E3DD] bg-white p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setRole("receptionist")}
                className={`rounded-[6px] px-2.5 py-1 cursor-pointer ${
                  role === "receptionist" ? "bg-[#202020] text-white" : "text-[#716A63]"
                }`}
              >
                Receptionist
              </button>
              <button
                type="button"
                onClick={() => setRole("doctor")}
                className={`rounded-[6px] px-2.5 py-1 cursor-pointer ${
                  role === "doctor" ? "bg-[#202020] text-white" : "text-[#716A63]"
                }`}
              >
                Doctor
              </button>
            </div>
          </div>

          {formError && <Alert variant="error">{formError}</Alert>}

          <div className="grid gap-3.5 sm:grid-cols-2">
            <Input
              label="Full name"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Priya Patil"
            />
            <Input
              label="Mobile number"
              required
              type="tel"
              inputMode="numeric"
              maxLength={10}
              value={mobile}
              onChange={(e) => setMobile(sanitizeIndianMobileInput(e.target.value))}
              onBlur={() => setMobileTouched(true)}
              placeholder="9876543210"
              error={showMobileError}
              helperText="10-digit Indian mobile number starting with 6–9."
              labelTrailing={
                <span className="font-token text-xs text-[#716A63]">{mobile.length}/10</span>
              }
            />
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <Input
              label="Email address"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="priya@clinic.in"
              helperText="Used for secure sign-in and invitation verification."
            />

            {role === "receptionist" && (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="receptionist-scope" className="text-sm font-medium text-[#202020]">
                  Receptionist access level
                </label>
                <select
                  id="receptionist-scope"
                  value={bundle}
                  onChange={(e) => setBundle(e.target.value as "basic" | "queue_operator")}
                  className="min-h-[44px] rounded-[10px] border border-[#E8E3DD] bg-white px-3 text-sm text-[#202020]"
                >
                  <option value="basic">Basic desk (view queue + register walk-ins)</option>
                  <option value="queue_operator">
                    Queue operator (also approve bookings + call patients)
                  </option>
                </select>
              </div>
            )}
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setFormOpen(false)}
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              loading={inviteMutation.isPending}
              className="w-full sm:w-auto"
            >
              Create invitation link
            </Button>
          </div>
        </form>
      )}

      {membersQuery.isLoading || invitationsQuery.isLoading ? (
        <Skeleton className="h-36 w-full" />
      ) : (
        <div className="space-y-3">
          {visibleMembers.length === 0 && visibleInvitations.length === 0 ? (
            <p className="rounded-[12px] border border-dashed border-[#CFC6BC] bg-[#FAF8F5] py-6 text-center text-sm text-[#716A63]">
              No additional staff members yet. Use &ldquo;Add receptionist&rdquo; to invite front-desk help.
            </p>
          ) : (
            <ul className="divide-y divide-[#E8E3DD] rounded-[12px] border border-[#E8E3DD]">
              {visibleMembers.map((member) => {
                const isOwner = member.role === "owner";
                const isExpanded = inspectedMemberId === member.membership_id;
                const displayPhone = formatDisplayPhone(member.phone_e164);
                return (
                  <li key={member.membership_id} className="p-3.5 sm:p-4 space-y-2.5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-bold text-[#202020]">{member.full_name}</p>
                          <span className="rounded-full border border-[#E8E3DD] bg-[#FAF8F5] px-2.5 py-0.5 text-[11px] font-semibold capitalize text-[#202020]">
                            {formatRoleLabel(member.role)}
                          </span>
                          <StatusBadge
                            status={member.status === "active" ? "published" : "paused"}
                            label={member.status === "active" ? "Active" : "Deactivated"}
                          />
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#716A63]">
                          {member.email && (
                            <span className="inline-flex items-center gap-1 break-all">
                              <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              {member.email}
                            </span>
                          )}
                          {displayPhone && (
                            <span className="inline-flex items-center gap-1 font-token">
                              <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              {displayPhone}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <Button
                          variant="tertiary"
                          size="sm"
                          onClick={() =>
                            setInspectedMemberId(isExpanded ? null : member.membership_id)
                          }
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{isExpanded ? "Hide" : "Details"}</span>
                        </Button>

                        {!isOwner && canUpdateRole && member.status === "active" && (
                          <Button
                            variant="tertiary"
                            size="sm"
                            loading={memberStatusMutation.isPending}
                            onClick={() =>
                              memberStatusMutation.mutate({
                                membershipId: member.membership_id,
                                status: "suspended",
                              })
                            }
                          >
                            <UserX className="h-3.5 w-3.5 text-[#9A5B13]" aria-hidden="true" />
                            <span>Deactivate</span>
                          </Button>
                        )}

                        {!isOwner && canUpdateRole && member.status === "suspended" && (
                          <Button
                            variant="tertiary"
                            size="sm"
                            loading={memberStatusMutation.isPending}
                            onClick={() =>
                              memberStatusMutation.mutate({
                                membershipId: member.membership_id,
                                status: "active",
                              })
                            }
                          >
                            <UserCheck className="h-3.5 w-3.5 text-[#166534]" aria-hidden="true" />
                            <span>Reactivate</span>
                          </Button>
                        )}

                        {!isOwner && canRevoke && (
                          <Button
                            variant="tertiary"
                            size="sm"
                            className="text-[#B91C1C]"
                            loading={removeMemberMutation.isPending}
                            onClick={() => removeMemberMutation.mutate(member.membership_id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Remove</span>
                          </Button>
                        )}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="rounded-[10px] border border-[#E8E3DD] bg-[#FAF8F5] p-3 text-xs space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[#202020]">
                            <Shield className="h-3.5 w-3.5 text-[#C65D25]" aria-hidden="true" />
                            {member.permissions.length} granted permissions
                            {member.permission_bundle ? ` (${member.permission_bundle.replace("_", " ")})` : ""}
                          </span>
                          {!isOwner && member.role === "receptionist" && canUpdateRole && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() =>
                                memberStatusMutation.mutate({
                                  membershipId: member.membership_id,
                                  permissionBundle:
                                    member.permission_bundle === "queue_operator"
                                      ? "basic"
                                      : "queue_operator",
                                })
                              }
                            >
                              Switch to{" "}
                              {member.permission_bundle === "queue_operator"
                                ? "Basic desk"
                                : "Queue operator"}
                            </Button>
                          )}
                        </div>
                        <p className="text-[#716A63] break-words">
                          {member.permissions.join(" • ")}
                        </p>
                      </div>
                    )}
                  </li>
                );
              })}

              {visibleInvitations.map((inv) => {
                const displayPhone = formatDisplayPhone(inv.phone_e164);
                const isExpired = inv.status === "expired";
                return (
                  <li key={inv.id} className="p-3.5 sm:p-4 bg-[#FAF8F5]/50">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-bold text-[#202020]">
                            {inv.full_name || inv.email || "Pending staff invite"}
                          </p>
                          <span className="rounded-full border border-[#E8E3DD] bg-white px-2.5 py-0.5 text-[11px] font-semibold capitalize text-[#202020]">
                            {formatRoleLabel(inv.role)}
                          </span>
                          <StatusBadge
                            status={isExpired ? "closed" : "pending"}
                            label={isExpired ? "Expired" : "Invitation pending"}
                          />
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#716A63]">
                          {inv.email && (
                            <span className="inline-flex items-center gap-1 break-all">
                              <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              {inv.email}
                            </span>
                          )}
                          {displayPhone && (
                            <span className="inline-flex items-center gap-1 font-token">
                              <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              {displayPhone}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {canInvite && (
                          <Button
                            variant="secondary"
                            size="sm"
                            loading={resendInviteMutation.isPending}
                            onClick={() => resendInviteMutation.mutate(inv.id)}
                          >
                            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Resend</span>
                          </Button>
                        )}
                        {canRevoke && (
                          <Button
                            variant="tertiary"
                            size="sm"
                            className="text-[#B91C1C]"
                            loading={revokeInviteMutation.isPending}
                            onClick={() => revokeInviteMutation.mutate(inv.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Revoke</span>
                          </Button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

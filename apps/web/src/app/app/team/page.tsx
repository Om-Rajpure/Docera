"use client";

import { StaffManagementCard } from "@/components/clinic/StaffManagementCard";
import { Alert } from "@/components/feedback/Alert";
import { ClinicShell } from "@/components/layout/ClinicShell";
import { useActiveClinic } from "@/hooks/useClinicContext";

export default function TeamManagementPage() {
  const { clinicId, hasPermission } = useActiveClinic();
  const canReadMembers = hasPermission("clinic.members.read");

  return (
    <ClinicShell>
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-bold text-[#202020] sm:text-2xl">
            Team &amp; receptionist access
          </h1>
          <p className="mt-0.5 text-sm text-[#716A63]">
            Staff access is optional. Invite receptionists with scoped permissions or manage active
            clinic memberships.
          </p>
        </div>

        {!canReadMembers ? (
          <Alert variant="error" title="Restricted team settings">
            Only clinic owners or administrators can view or manage clinic staff.
          </Alert>
        ) : clinicId ? (
          <StaffManagementCard
            clinicId={clinicId}
            canInvite={hasPermission("clinic.members.invite")}
            canUpdateRole={hasPermission("clinic.members.role_update")}
            canRevoke={hasPermission("clinic.members.revoke")}
          />
        ) : null}
      </div>
    </ClinicShell>
  );
}

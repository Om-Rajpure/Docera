import type { ClinicMembershipSummary, UserProfile } from "@docera/shared-types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { clearMobileTokens, getMobileAccessToken, mobileApiRequest } from "./api";

interface MobileClinicContextValue {
  user: UserProfile | null;
  isLoading: boolean;
  activeMembership: ClinicMembershipSummary | null;
  clinicId: string | null;
  selectClinic: (id: string) => void;
  hasPermission: (perm: string) => boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const MobileClinicContext = createContext<MobileClinicContextValue | null>(null);

export function MobileClinicProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hasToken, setHasToken] = useState<boolean | null>(null);

  useEffect(() => {
    getMobileAccessToken().then((t) => setHasToken(Boolean(t)));
  }, []);

  const meQuery = useQuery({
    queryKey: ["mobile-me"],
    enabled: hasToken === true,
    queryFn: () => mobileApiRequest<UserProfile>("/me"),
    retry: false,
  });

  const memberships = meQuery.data?.memberships ?? [];
  useEffect(() => {
    if (!selectedId && memberships[0]) {
      setSelectedId(memberships[0].clinic_id);
    }
  }, [memberships, selectedId]);

  const activeMembership =
    memberships.find((m) => m.clinic_id === selectedId) ?? memberships[0] ?? null;

  const refreshProfile = async () => {
    setHasToken(Boolean(await getMobileAccessToken()));
    await queryClient.invalidateQueries({ queryKey: ["mobile-me"] });
  };

  const signOut = async () => {
    await mobileApiRequest("/auth/logout", { method: "POST" }).catch(() => null);
    await clearMobileTokens();
    setHasToken(false);
    setSelectedId(null);
    queryClient.clear();
  };

  return (
    <MobileClinicContext.Provider
      value={{
        user: meQuery.data ?? null,
        isLoading: hasToken === null || (hasToken && meQuery.isLoading),
        activeMembership,
        clinicId: activeMembership?.clinic_id ?? null,
        selectClinic: setSelectedId,
        hasPermission: (perm: string) => Boolean(activeMembership?.permissions.includes(perm)),
        refreshProfile,
        signOut,
      }}
    >
      {children}
    </MobileClinicContext.Provider>
  );
}

export function useMobileClinic() {
  const ctx = useContext(MobileClinicContext);
  if (!ctx) throw new Error("useMobileClinic must be used within MobileClinicProvider");
  return ctx;
}

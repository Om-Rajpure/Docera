"use client";

import type { ClinicMembershipSummary, UserProfile } from "@docera/shared-types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ApiClientError, apiRequest } from "@/lib/api-client";

const CLINIC_STORAGE_KEY = "docera_active_clinic_id";

export function useAuthUser(options?: { redirectIfUnauth?: boolean }) {
  const router = useRouter();
  const query = useQuery({
    queryKey: ["me"],
    queryFn: () => apiRequest<UserProfile>("/me"),
    retry: false,
  });

  useEffect(() => {
    if (
      options?.redirectIfUnauth &&
      query.error instanceof ApiClientError &&
      query.error.status === 401
    ) {
      router.replace("/login");
    }
  }, [options?.redirectIfUnauth, query.error, router]);

  return query;
}

export function useActiveClinic() {
  const queryClient = useQueryClient();
  const meQuery = useAuthUser({ redirectIfUnauth: true });
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const memberships: ClinicMembershipSummary[] = useMemo(
    () => meQuery.data?.memberships ?? [],
    [meQuery.data?.memberships],
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = window.localStorage.getItem(CLINIC_STORAGE_KEY);
    if (saved && memberships.some((m) => m.clinic_id === saved)) {
      setSelectedId(saved);
    } else if (memberships[0]) {
      setSelectedId(memberships[0].clinic_id);
      window.localStorage.setItem(CLINIC_STORAGE_KEY, memberships[0].clinic_id);
    }
  }, [memberships]);

  const selectClinic = useCallback((clinicId: string) => {
    setSelectedId(clinicId);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(CLINIC_STORAGE_KEY, clinicId);
    }
  }, []);

  const activeMembership =
    memberships.find((m) => m.clinic_id === selectedId) ?? memberships[0] ?? null;

  const hasPermission = useCallback(
    (perm: string) => Boolean(activeMembership?.permissions.includes(perm)),
    [activeMembership],
  );

  const logout = useCallback(async () => {
    await apiRequest("/auth/logout", { method: "POST" }).catch(() => null);
    queryClient.clear();
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(CLINIC_STORAGE_KEY);
    }
  }, [queryClient]);

  return {
    user: meQuery.data ?? null,
    isLoading: meQuery.isLoading,
    error: meQuery.error,
    memberships,
    activeMembership,
    clinicId: activeMembership?.clinic_id ?? null,
    selectClinic,
    hasPermission,
    logout,
    refetchUser: meQuery.refetch,
  };
}

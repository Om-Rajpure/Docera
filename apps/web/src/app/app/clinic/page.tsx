"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { StatusBadge } from "@/components/data-display/StatusBadge";
import { Alert } from "@/components/feedback/Alert";
import { Skeleton } from "@/components/feedback/Skeleton";
import { ClinicShell } from "@/components/layout/ClinicShell";
import { Button } from "@/components/primitives/Button";
import { Input } from "@/components/primitives/Input";
import { useActiveClinic } from "@/hooks/useClinicContext";
import { ApiClientError, apiRequest } from "@/lib/api-client";
import { sanitizeIndianMobileInput, validateOptionalIndianMobile } from "@/lib/phone";

interface OperatingHour {
  weekday: number;
  opens_at: string | null;
  closes_at: string | null;
  is_closed: boolean;
}

interface ClinicProfile {
  id: string;
  name: string;
  slug: string;
  specialty: string | null;
  public_phone: string | null;
  public_instructions: string | null;
  address_line: string | null;
  city: string | null;
  timezone: string;
  status: string;
  operating_hours: OperatingHour[];
}

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export default function ClinicProfilePage() {
  const queryClient = useQueryClient();
  const { clinicId, hasPermission, refetchUser } = useActiveClinic();

  const clinicQuery = useQuery({
    queryKey: ["clinic-profile", clinicId],
    enabled: Boolean(clinicId),
    queryFn: () => apiRequest<ClinicProfile>(`/clinics/${clinicId}`),
  });

  const [name, setName] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [publicPhone, setPublicPhone] = useState("");
  const [addressLine, setAddressLine] = useState("");
  const [city, setCity] = useState("");
  const [instructions, setInstructions] = useState("");
  const [hours, setHours] = useState<OperatingHour[]>([]);
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (!clinicQuery.data) return;
    const c = clinicQuery.data;
    setName(c.name);
    setSpecialty(c.specialty || "");
    setPublicPhone(c.public_phone || "");
    setAddressLine(c.address_line || "");
    setCity(c.city || "");
    setInstructions(c.public_instructions || "");
    setHours(
      c.operating_hours.length > 0
        ? c.operating_hours.map((h) => ({
            ...h,
            opens_at: h.opens_at ? h.opens_at.slice(0, 5) : "09:00",
            closes_at: h.closes_at ? h.closes_at.slice(0, 5) : "18:00",
          }))
        : WEEKDAYS.map((_, idx) => ({
            weekday: idx,
            opens_at: "09:00",
            closes_at: "18:00",
            is_closed: idx === 6,
          })),
    );
  }, [clinicQuery.data]);

  const canEdit = hasPermission("clinic.profile.update");

  const saveProfile = useMutation({
    mutationFn: () =>
      apiRequest(`/clinics/${clinicId}`, {
        method: "PATCH",
        body: {
          name,
          specialty: specialty || null,
          public_phone: publicPhone || null,
          address_line: addressLine || null,
          city: city || null,
          public_instructions: instructions || null,
        },
      }),
    onSuccess: () => {
      setNotice({ type: "success", text: "Clinic profile saved." });
      queryClient.invalidateQueries({ queryKey: ["clinic-profile", clinicId] });
      refetchUser();
    },
    onError: (err) =>
      setNotice({ type: "error", text: err instanceof ApiClientError ? err.message : "Save failed." }),
  });

  const toggleStatus = useMutation({
    mutationFn: (action: "publish" | "pause") =>
      apiRequest(`/clinics/${clinicId}/${action}`, { method: "POST" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["clinic-profile", clinicId] });
      refetchUser();
    },
  });

  const saveHours = useMutation({
    mutationFn: () =>
      apiRequest(`/clinics/${clinicId}/operating-hours`, {
        method: "PUT",
        body: {
          hours: hours.map((h) => ({
            weekday: h.weekday,
            is_closed: h.is_closed,
            opens_at: h.is_closed ? null : `${h.opens_at}:00`,
            closes_at: h.is_closed ? null : `${h.closes_at}:00`,
          })),
        },
      }),
    onSuccess: () => {
      setNotice({ type: "success", text: "Operating hours updated." });
      queryClient.invalidateQueries({ queryKey: ["clinic-profile", clinicId] });
    },
    onError: (err) =>
      setNotice({ type: "error", text: err instanceof ApiClientError ? err.message : "Could not save hours." }),
  });

  return (
    <ClinicShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-bold text-[#202020]">Clinic profile & hours</h1>
              {clinicQuery.data && <StatusBadge status={clinicQuery.data.status} />}
            </div>
            <p className="mt-0.5 text-sm text-[#716A63]">
              Information shown to patients on your public booking page.
            </p>
          </div>
          {canEdit && clinicQuery.data && (
            <div className="flex items-center gap-2">
              {clinicQuery.data.status === "published" ? (
                <Button
                  variant="secondary"
                  loading={toggleStatus.isPending}
                  onClick={() => toggleStatus.mutate("pause")}
                >
                  Pause public bookings
                </Button>
              ) : (
                <Button
                  loading={toggleStatus.isPending}
                  onClick={() => toggleStatus.mutate("publish")}
                >
                  Publish clinic page
                </Button>
              )}
            </div>
          )}
        </div>

        {notice && <Alert variant={notice.type === "success" ? "success" : "error"}>{notice.text}</Alert>}

        {clinicQuery.isLoading ? (
          <Skeleton className="h-72 w-full" />
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                setPhoneTouched(true);
                if (validateOptionalIndianMobile(publicPhone)) return;
                saveProfile.mutate();
              }}
              className="rounded-[14px] border border-[#E8E3DD] bg-white p-6 space-y-4"
            >
              <h2 className="text-base font-bold text-[#202020]">Clinic details</h2>
              <Input
                label="Clinic name"
                required
                disabled={!canEdit}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <Input
                label="Specialty"
                disabled={!canEdit}
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Address"
                  disabled={!canEdit}
                  value={addressLine}
                  onChange={(e) => setAddressLine(e.target.value)}
                />
                <Input
                  label="City"
                  disabled={!canEdit}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                />
              </div>
              <Input
                label="Public phone"
                optionalLabel="optional"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                disabled={!canEdit}
                value={publicPhone}
                onChange={(e) => setPublicPhone(sanitizeIndianMobileInput(e.target.value))}
                onBlur={() => setPhoneTouched(true)}
                placeholder="9876543210"
                error={
                  (publicPhone.length > 0 && !/^[6-9]/.test(publicPhone)) || phoneTouched
                    ? (validateOptionalIndianMobile(publicPhone) ?? undefined)
                    : undefined
                }
                helperText="10-digit Indian mobile number starting with 6–9."
                labelTrailing={
                  <span className="font-token text-xs text-[#716A63]">
                    {publicPhone.length}/10
                  </span>
                }
              />
              <div className="flex flex-col gap-1.5">
                <label htmlFor="pub-inst" className="text-sm font-medium text-[#202020]">
                  Patient instructions
                </label>
                <textarea
                  id="pub-inst"
                  rows={3}
                  disabled={!canEdit}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="e.g. Please arrive at the waiting room when 2 people remain ahead of you."
                  className="rounded-[10px] border border-[#E8E3DD] bg-white p-3 text-sm text-[#202020]"
                />
              </div>
              {canEdit && (
                <Button type="submit" loading={saveProfile.isPending}>
                  Save profile
                </Button>
              )}
            </form>

            <div className="rounded-[14px] border border-[#E8E3DD] bg-white p-6 space-y-4">
              <h2 className="text-base font-bold text-[#202020]">Operating hours</h2>
              <div className="space-y-2.5">
                {hours.map((h, idx) => (
                  <div
                    key={h.weekday}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#E8E3DD] bg-[#FAF8F5] px-3 py-2 text-sm"
                  >
                    <span className="w-24 font-semibold text-[#202020]">{WEEKDAYS[h.weekday]}</span>
                    <label className="flex items-center gap-1.5 text-xs text-[#716A63]">
                      <input
                        type="checkbox"
                        checked={h.is_closed}
                        disabled={!hasPermission("clinic.settings.manage")}
                        onChange={(e) => {
                          const next = [...hours];
                          next[idx] = { ...h, is_closed: e.target.checked };
                          setHours(next);
                        }}
                      />
                      Closed
                    </label>
                    {!h.is_closed && (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="time"
                          value={h.opens_at || "09:00"}
                          disabled={!hasPermission("clinic.settings.manage")}
                          onChange={(e) => {
                            const next = [...hours];
                            next[idx] = { ...h, opens_at: e.target.value };
                            setHours(next);
                          }}
                          className="rounded-[6px] border border-[#E8E3DD] bg-white px-2 py-1 text-xs"
                        />
                        <span>–</span>
                        <input
                          type="time"
                          value={h.closes_at || "18:00"}
                          disabled={!hasPermission("clinic.settings.manage")}
                          onChange={(e) => {
                            const next = [...hours];
                            next[idx] = { ...h, closes_at: e.target.value };
                            setHours(next);
                          }}
                          className="rounded-[6px] border border-[#E8E3DD] bg-white px-2 py-1 text-xs"
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
              {hasPermission("clinic.settings.manage") && (
                <Button loading={saveHours.isPending} onClick={() => saveHours.mutate()}>
                  Save operating hours
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </ClinicShell>
  );
}

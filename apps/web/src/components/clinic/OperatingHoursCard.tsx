"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Clock, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Alert } from "@/components/feedback/Alert";
import { Button } from "@/components/primitives/Button";
import { ApiClientError, apiRequest } from "@/lib/api-client";
import {
  WEEKDAY_NAMES,
  buildDayDrafts,
  flattenDayDrafts,
  summarizeOperatingHours,
  validateOperatingHourDrafts,
  type DayScheduleDraft,
  type OperatingHourItem,
} from "@/lib/operating-hours";

interface OperatingHoursCardProps {
  clinicId: string;
  hours: OperatingHourItem[];
  canEdit: boolean;
  onSaved?: () => void;
}

export function OperatingHoursCard({
  clinicId,
  hours,
  canEdit,
  onSaved,
}: OperatingHoursCardProps) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [drafts, setDrafts] = useState<DayScheduleDraft[]>(() => buildDayDrafts(hours));
  const [dayErrors, setDayErrors] = useState<Record<number, string>>({});
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (!editing) {
      setDrafts(buildDayDrafts(hours));
    }
  }, [hours, editing]);

  const summaryGroups = summarizeOperatingHours(hours);

  const saveMutation = useMutation({
    mutationFn: (payloadHours: OperatingHourItem[]) =>
      apiRequest<OperatingHourItem[]>(`/clinics/${clinicId}/operating-hours`, {
        method: "PUT",
        body: { hours: payloadHours },
      }),
    onSuccess: () => {
      setNotice({ type: "success", text: "Operating hours updated." });
      setDayErrors({});
      setEditing(false);
      queryClient.invalidateQueries({ queryKey: ["clinic-profile", clinicId] });
      onSaved?.();
    },
    onError: (err) => {
      setNotice({
        type: "error",
        text: err instanceof ApiClientError ? err.message : "Could not save operating hours.",
      });
    },
  });

  function handleOpenEditor() {
    setNotice(null);
    setDayErrors({});
    setDrafts(buildDayDrafts(hours));
    setEditing(true);
  }

  function handleCancel() {
    setDayErrors({});
    setDrafts(buildDayDrafts(hours));
    setEditing(false);
  }

  function handleSave() {
    const validationErrors = validateOperatingHourDrafts(drafts);
    if (Object.keys(validationErrors).length > 0) {
      setDayErrors(validationErrors);
      setNotice({
        type: "error",
        text: "Please fix the highlighted operating hours before saving.",
      });
      return;
    }
    setNotice(null);
    saveMutation.mutate(flattenDayDrafts(drafts));
  }

  function toggleDayClosed(weekday: number, isClosed: boolean) {
    setDrafts((prev) =>
      prev.map((d) =>
        d.weekday === weekday
          ? {
              ...d,
              is_closed: isClosed,
              slots:
                d.slots.length > 0 ? d.slots : [{ opens_at: "09:00", closes_at: "18:00" }],
            }
          : d,
      ),
    );
    setDayErrors((prev) => {
      if (!prev[weekday]) return prev;
      const next = { ...prev };
      delete next[weekday];
      return next;
    });
  }

  function updateSlot(
    weekday: number,
    slotIndex: number,
    field: "opens_at" | "closes_at",
    value: string,
  ) {
    setDrafts((prev) =>
      prev.map((d) =>
        d.weekday === weekday
          ? {
              ...d,
              slots: d.slots.map((s, idx) =>
                idx === slotIndex ? { ...s, [field]: value } : s,
              ),
            }
          : d,
      ),
    );
    setDayErrors((prev) => {
      if (!prev[weekday]) return prev;
      const next = { ...prev };
      delete next[weekday];
      return next;
    });
  }

  function addSlot(weekday: number) {
    setDrafts((prev) =>
      prev.map((d) =>
        d.weekday === weekday
          ? {
              ...d,
              is_closed: false,
              slots: [...d.slots, { opens_at: "16:00", closes_at: "20:00" }],
            }
          : d,
      ),
    );
  }

  function removeSlot(weekday: number, slotIndex: number) {
    setDrafts((prev) =>
      prev.map((d) =>
        d.weekday === weekday && d.slots.length > 1
          ? {
              ...d,
              slots: d.slots.filter((_, idx) => idx !== slotIndex),
            }
          : d,
      ),
    );
  }

  return (
    <section
      aria-labelledby="operating-hours-heading"
      className="rounded-[14px] border border-[#E8E3DD] bg-white p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-[#C65D25]" aria-hidden="true" />
            <h2 id="operating-hours-heading" className="text-base font-bold text-[#202020]">
              Operating Hours
            </h2>
          </div>
          <p className="text-xs text-[#716A63]">
            Displayed on your public booking page and QR check-in view.
          </p>
        </div>

        {canEdit && !editing && (
          <Button variant="secondary" size="sm" onClick={handleOpenEditor}>
            Change operating hours
          </Button>
        )}
      </div>

      {notice && (
        <Alert variant={notice.type === "success" ? "success" : "error"}>{notice.text}</Alert>
      )}

      {!editing ? (
        <dl className="divide-y divide-[#E8E3DD] rounded-[12px] border border-[#E8E3DD] bg-[#FAF8F5]">
          {summaryGroups.map((group) => (
            <div
              key={`${group.label}-${group.value}`}
              className="flex flex-col gap-0.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
            >
              <dt className="text-sm font-semibold text-[#202020]">{group.label}</dt>
              <dd
                className={`text-sm font-medium ${
                  group.isClosed ? "text-[#716A63]" : "text-[#202020]"
                }`}
              >
                {group.value}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <div className="space-y-3">
          <div className="space-y-2">
            {drafts.map((day) => {
              const dayName = WEEKDAY_NAMES[day.weekday] ?? "";
              const dayError = dayErrors[day.weekday];
              return (
                <div
                  key={day.weekday}
                  className={`rounded-[12px] border px-3.5 py-3 space-y-2.5 ${
                    dayError ? "border-[#FCA5A5] bg-[#FEF2F2]" : "border-[#E8E3DD] bg-[#FAF8F5]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-bold text-[#202020]">{dayName}</span>
                    <div className="flex items-center gap-2">
                      {!day.is_closed && day.slots.length < 3 && (
                        <button
                          type="button"
                          onClick={() => addSlot(day.weekday)}
                          className="inline-flex items-center gap-1 rounded-[7px] border border-[#E8E3DD] bg-white px-2 py-1 text-[11px] font-semibold text-[#202020] hover:bg-[#F1ECE5] cursor-pointer"
                        >
                          <Plus className="h-3 w-3 text-[#C65D25]" aria-hidden="true" />
                          Split session
                        </button>
                      )}
                      <button
                        type="button"
                        role="switch"
                        aria-checked={!day.is_closed}
                        aria-label={`${dayName} open status`}
                        onClick={() => toggleDayClosed(day.weekday, !day.is_closed)}
                        className={`inline-flex min-h-[30px] items-center rounded-full border px-3 text-xs font-semibold transition-colors cursor-pointer ${
                          day.is_closed
                            ? "border-[#E8E3DD] bg-white text-[#716A63]"
                            : "border-[#86EFAC] bg-[#DCFCE7] text-[#166534]"
                        }`}
                      >
                        {day.is_closed ? "Closed" : "Open"}
                      </button>
                    </div>
                  </div>

                  {!day.is_closed && (
                    <div className="space-y-2">
                      {day.slots.map((slot, slotIdx) => (
                        <div key={slotIdx} className="flex flex-wrap items-center gap-2">
                          <div className="flex items-center gap-1.5 flex-1 min-w-[220px]">
                            <label className="sr-only" htmlFor={`open-${day.weekday}-${slotIdx}`}>
                              {dayName} opening time
                            </label>
                            <input
                              id={`open-${day.weekday}-${slotIdx}`}
                              type="time"
                              value={slot.opens_at}
                              onChange={(e) =>
                                updateSlot(day.weekday, slotIdx, "opens_at", e.target.value)
                              }
                              className="min-h-[38px] flex-1 rounded-[8px] border border-[#E8E3DD] bg-white px-2.5 text-xs sm:text-sm text-[#202020]"
                            />
                            <span className="text-xs font-semibold text-[#716A63]">to</span>
                            <label className="sr-only" htmlFor={`close-${day.weekday}-${slotIdx}`}>
                              {dayName} closing time
                            </label>
                            <input
                              id={`close-${day.weekday}-${slotIdx}`}
                              type="time"
                              value={slot.closes_at}
                              onChange={(e) =>
                                updateSlot(day.weekday, slotIdx, "closes_at", e.target.value)
                              }
                              className="min-h-[38px] flex-1 rounded-[8px] border border-[#E8E3DD] bg-white px-2.5 text-xs sm:text-sm text-[#202020]"
                            />
                          </div>
                          {day.slots.length > 1 && (
                            <button
                              type="button"
                              aria-label={`Remove session ${slotIdx + 1} for ${dayName}`}
                              onClick={() => removeSlot(day.weekday, slotIdx)}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-[8px] border border-[#E8E3DD] bg-white text-[#B91C1C] hover:bg-[#FEE2E2] cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {dayError && (
                    <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                      {dayError}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:items-center sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              disabled={saveMutation.isPending}
              onClick={handleCancel}
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button
              type="button"
              loading={saveMutation.isPending}
              onClick={handleSave}
              className="w-full sm:w-auto"
            >
              Save changes
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

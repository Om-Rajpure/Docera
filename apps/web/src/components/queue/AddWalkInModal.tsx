"use client";

import type { QueueEntryDTO } from "@docera/shared-types";
import { UserPlus, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Alert } from "@/components/feedback/Alert";
import { Button } from "@/components/primitives/Button";
import { Input } from "@/components/primitives/Input";
import { ApiClientError, apiRequest, createIdempotencyKey } from "@/lib/api-client";

interface AddWalkInModalProps {
  clinicId: string;
  sessionId: string;
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function AddWalkInModal({
  clinicId,
  sessionId,
  open,
  onClose,
  onSuccess,
}: AddWalkInModalProps) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdEntry, setCreatedEntry] = useState<QueueEntryDTO | null>(null);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setError(null);
    setLoading(true);
    try {
      const entry = await apiRequest<QueueEntryDTO>(
        `/clinics/${clinicId}/queue-sessions/${sessionId}/walk-ins`,
        {
          method: "POST",
          idempotencyKey: createIdempotencyKey(),
          body: {
            display_name: name.trim(),
            phone_e164: phone.trim() || null,
            whatsapp_consent: Boolean(phone.trim() && consent),
          },
        },
      );
      setCreatedEntry(entry);
      setName("");
      setPhone("");
      setConsent(false);
      onSuccess();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not add walk-in patient.");
    } finally {
      setLoading(false);
    }
  }

  function handleClose() {
    setCreatedEntry(null);
    setError(null);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="walkin-modal-title"
    >
      <div className="w-full max-w-md rounded-[16px] border border-[#E8E3DD] bg-white p-6">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#FDF3EC] text-[#C65D25]">
              <UserPlus className="h-4 w-4" aria-hidden="true" />
            </div>
            <h2 id="walkin-modal-title" className="text-lg font-bold text-[#202020]">
              Add walk-in patient
            </h2>
          </div>
          <Button variant="tertiary" size="sm" onClick={handleClose} aria-label="Close modal">
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <p className="mt-2 text-xs text-[#716A63]">
          Walk-in patients without a mobile phone are fully supported and join the same unified queue.
        </p>

        {createdEntry && (
          <Alert variant="success" className="mt-4" title="Added to queue">
            Token <span className="font-token font-bold">#{createdEntry.token_label}</span>{" "}
            assigned to <strong>{createdEntry.patient_display_name}</strong>.
          </Alert>
        )}

        {error && (
          <Alert variant="error" className="mt-4">
            {error}
          </Alert>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <Input
            label="Patient name"
            required
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Suresh Kulkarni"
          />
          <Input
            label="Mobile number"
            optionalLabel="optional"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+919876543210"
            helperText="Leave blank if the patient does not have a mobile phone."
          />

          {phone.trim().length > 0 && (
            <label className="flex items-start gap-2.5 rounded-[10px] border border-[#E8E3DD] bg-[#FAF8F5] p-3 text-xs text-[#202020]">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#C65D25]"
              />
              <span>
                Patient agreed to receive WhatsApp queue updates for this visit.
              </span>
            </label>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <Button variant="secondary" onClick={handleClose}>
              {createdEntry ? "Done" : "Cancel"}
            </Button>
            <Button type="submit" loading={loading} disabled={!name.trim()}>
              {createdEntry ? "Add another walk-in" : "Add to queue"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

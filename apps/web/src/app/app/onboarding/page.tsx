"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Alert } from "@/components/feedback/Alert";
import { ClinicShell } from "@/components/layout/ClinicShell";
import { Button } from "@/components/primitives/Button";
import { Input } from "@/components/primitives/Input";
import { useActiveClinic } from "@/hooks/useClinicContext";
import { ApiClientError, apiRequest } from "@/lib/api-client";
import { sanitizeIndianMobileInput, validateOptionalIndianMobile } from "@/lib/phone";

export default function OnboardingPage() {
  const router = useRouter();
  const { refetchUser } = useActiveClinic();
  const [name, setName] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [addressLine, setAddressLine] = useState("");
  const [city, setCity] = useState("");
  const [publicPhone, setPublicPhone] = useState("");
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [publishNow, setPublishNow] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rawPhoneError = validateOptionalIndianMobile(publicPhone);
  const showImmediatePrefixError =
    publicPhone.length > 0 && !/^[6-9]/.test(publicPhone);
  const phoneError =
    showImmediatePrefixError || phoneTouched ? (rawPhoneError ?? undefined) : undefined;

  function handlePhoneChange(nextRaw: string) {
    const cleaned = sanitizeIndianMobileInput(nextRaw);
    setPublicPhone(cleaned);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setPhoneTouched(true);

    const mobileValidationError = validateOptionalIndianMobile(publicPhone);
    if (mobileValidationError) {
      return;
    }

    setLoading(true);
    try {
      await apiRequest("/clinics", {
        method: "POST",
        body: {
          name,
          specialty: specialty || null,
          address_line: addressLine || null,
          city: city || null,
          public_phone: publicPhone || null,
          publish_immediately: publishNow,
        },
      });
      await refetchUser();
      router.push("/app/queue");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not create clinic.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <ClinicShell>
      <div className="mx-auto max-w-xl space-y-5">
        <div>
          <h1 className="text-2xl font-bold text-[#202020]">Set up your clinic</h1>
          <p className="mt-1 text-sm text-[#716A63]">
            Complete the essentials below to generate your clinic booking link, QR code, and live
            queue.
          </p>
        </div>

        <div className="rounded-[14px] border border-[#E8E3DD] bg-white p-5 sm:p-6">
          {error && (
            <Alert variant="error" className="mb-4">
              {error}
            </Alert>
          )}
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <Input
              label="Clinic name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Deshmukh Family Clinic"
            />
            <Input
              label="Specialty"
              optionalLabel="recommended"
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value)}
              placeholder="e.g. General Medicine, Pediatrics"
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Clinic address"
                optionalLabel="recommended"
                value={addressLine}
                onChange={(e) => setAddressLine(e.target.value)}
                placeholder="12 MG Road"
              />
              <Input
                label="City"
                optionalLabel="recommended"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Pune"
              />
            </div>

            <Input
              label="Public clinic phone"
              optionalLabel="optional"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              maxLength={10}
              pattern="[6-9][0-9]{9}"
              value={publicPhone}
              onChange={(e) => handlePhoneChange(e.target.value)}
              onBlur={() => setPhoneTouched(true)}
              placeholder="9876543210"
              error={phoneError}
              helperText="10-digit Indian mobile number starting with 6–9 (no +91 or spaces)."
              labelTrailing={
                <span
                  className={`font-token text-xs font-medium ${
                    publicPhone.length === 10 && !rawPhoneError
                      ? "text-[#166534]"
                      : "text-[#716A63]"
                  }`}
                >
                  {publicPhone.length}/10
                </span>
              }
            />

            <label className="flex items-start gap-2.5 rounded-[10px] border border-[#E8E3DD] bg-[#FAF8F5] p-3.5 text-sm text-[#202020]">
              <input
                type="checkbox"
                checked={publishNow}
                onChange={(e) => setPublishNow(e.target.checked)}
                className="mt-1 h-4 w-4 accent-[#C65D25]"
              />
              <span>
                <strong>Publish public booking page immediately</strong>
                <span className="block text-xs text-[#716A63]">
                  Patients with your link or QR code can see clinic hours and request tokens once you
                  open a queue.
                </span>
              </span>
            </label>

            <Button type="submit" loading={loading} size="lg" className="w-full">
              Create clinic &amp; open workspace
            </Button>
          </form>
        </div>
      </div>
    </ClinicShell>
  );
}

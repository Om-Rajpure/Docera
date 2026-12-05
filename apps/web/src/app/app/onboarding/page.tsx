"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ClinicShell } from "@/components/layout/ClinicShell";
import { Alert } from "@/components/feedback/Alert";
import { Button } from "@/components/primitives/Button";
import { Input } from "@/components/primitives/Input";
import { useActiveClinic } from "@/hooks/useClinicContext";
import { ApiClientError, apiRequest } from "@/lib/api-client";

export default function OnboardingPage() {
  const router = useRouter();
  const { refetchUser } = useActiveClinic();
  const [name, setName] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [addressLine, setAddressLine] = useState("");
  const [city, setCity] = useState("");
  const [publicPhone, setPublicPhone] = useState("");
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  const [publishNow, setPublishNow] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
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
          timezone,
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
      <div className="mx-auto max-w-xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#202020]">Set up your clinic</h1>
          <p className="mt-1 text-sm text-[#716A63]">
            Complete the essentials below to generate your clinic booking link, QR code, and live queue.
          </p>
        </div>

        <div className="rounded-[14px] border border-[#E8E3DD] bg-white p-6">
          {error && (
            <Alert variant="error" className="mb-4">
              {error}
            </Alert>
          )}
          <form onSubmit={handleSubmit} className="space-y-4">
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
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Public clinic phone"
                optionalLabel="optional"
                value={publicPhone}
                onChange={(e) => setPublicPhone(e.target.value)}
                placeholder="+912025550123"
              />
              <div className="flex flex-col gap-1.5">
                <label htmlFor="clinic-tz" className="text-sm font-medium text-[#202020]">
                  Clinic timezone
                </label>
                <select
                  id="clinic-tz"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="min-h-[44px] rounded-[10px] border border-[#E8E3DD] bg-white px-3 text-[15px] text-[#202020]"
                >
                  <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                  <option value="Asia/Dubai">Asia/Dubai (GST)</option>
                  <option value="Asia/Singapore">Asia/Singapore (SGT)</option>
                  <option value="Europe/London">Europe/London (GMT/BST)</option>
                  <option value="America/New_York">America/New_York (ET)</option>
                </select>
              </div>
            </div>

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
                  Patients with your link or QR code can see clinic hours and request tokens once you open a queue.
                </span>
              </span>
            </label>

            <Button type="submit" loading={loading} size="lg" className="w-full">
              Create clinic & open workspace
            </Button>
          </form>
        </div>
      </div>
    </ClinicShell>
  );
}

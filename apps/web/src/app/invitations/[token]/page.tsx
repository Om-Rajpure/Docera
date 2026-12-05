"use client";

import type { UserProfile } from "@docera/shared-types";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Alert } from "@/components/feedback/Alert";
import { Skeleton } from "@/components/feedback/Skeleton";
import { Button } from "@/components/primitives/Button";
import { DoceraLogo } from "@/components/primitives/DoceraLogo";
import { Input } from "@/components/primitives/Input";
import { ApiClientError, apiRequest } from "@/lib/api-client";
import { sanitizeIndianMobileInput, validateOptionalIndianMobile } from "@/lib/phone";

interface InvitationPreview {
  clinic_name: string;
  clinic_city: string | null;
  role: string;
  full_name: string | null;
  email: string | null;
  phone_e164: string | null;
  status: string;
  expires_at: string;
  has_existing_account: boolean;
}

function stripIndiaPrefix(phone: string | null): string {
  if (!phone) return "";
  return phone.startsWith("+91") && phone.length === 13 ? phone.slice(3) : phone.replace(/\D/g, "").slice(0, 10);
}

export default function AcceptInvitationPage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();

  const previewQuery = useQuery({
    queryKey: ["public-invitation", params.token],
    queryFn: () => apiRequest<InvitationPreview>(`/public/invitations/${params.token}`),
    retry: false,
  });

  const meQuery = useQuery({
    queryKey: ["me-invite-check"],
    queryFn: () => apiRequest<UserProfile>("/me"),
    retry: false,
  });

  const [fullName, setFullName] = useState("");
  const [mobile, setMobile] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [acceptedRole, setAcceptedRole] = useState<string | null>(null);

  useEffect(() => {
    if (!previewQuery.data) return;
    setFullName((prev) => prev || previewQuery.data.full_name || "");
    setMobile((prev) => prev || stripIndiaPrefix(previewQuery.data.phone_e164));
  }, [previewQuery.data]);

  function destinationForRole(role: string): string {
    return role === "receptionist" ? "/app/reception" : "/app/queue";
  }

  async function handleAcceptSignedIn() {
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ role: string }>("/invitations/accept", {
        method: "POST",
        body: { token: params.token },
      });
      setAcceptedRole(res.role);
      setTimeout(() => router.push(destinationForRole(res.role)), 600);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not accept invitation.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleActivateNewAccount(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (fullName.trim().length < 2) {
      setError("Please enter your full name (at least 2 characters).");
      return;
    }
    const mobileError = validateOptionalIndianMobile(mobile);
    if (mobileError) {
      setError(mobileError);
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ role: string }>(`/public/invitations/${params.token}/activate`, {
        method: "POST",
        body: {
          full_name: fullName.trim(),
          password,
          phone_e164: mobile.trim() || null,
        },
      });
      setAcceptedRole(res.role);
      setTimeout(() => router.push(destinationForRole(res.role)), 600);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not activate account.");
    } finally {
      setSubmitting(false);
    }
  }

  const preview = previewQuery.data;
  const isSignedIn = Boolean(meQuery.data);
  const roleLabel = preview ? preview.role.replace(/_/g, " ") : "staff";

  return (
    <div className="min-h-screen flex flex-col justify-center bg-[#FAF8F5] px-4 py-10">
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center gap-3">
          <Link href="/">
            <DoceraLogo variant="full" size="md" tone="light" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-[#202020]">Clinic team invitation</h1>
            {preview ? (
              <p className="mt-1 text-sm text-[#716A63]">
                You&apos;ve been invited to join <strong>{preview.clinic_name}</strong> as a{" "}
                <span className="capitalize font-semibold">{roleLabel}</span>.
              </p>
            ) : (
              <p className="mt-1 text-sm text-[#716A63]">
                Activate your clinic access on Docera.
              </p>
            )}
          </div>
        </div>

        <div className="rounded-[14px] border border-[#E8E3DD] bg-white p-6 space-y-4">
          {previewQuery.isLoading ? (
            <Skeleton className="h-44 w-full" />
          ) : previewQuery.error || !preview ? (
            <Alert variant="error" title="Invalid invitation link">
              This invitation link is invalid or no longer available. Contact your clinic
              administrator for a new link.
            </Alert>
          ) : acceptedRole ? (
            <Alert variant="success" title="Account ready">
              Your access to {preview.clinic_name} is active. Redirecting to your workspace…
            </Alert>
          ) : preview.status !== "pending" ? (
            <Alert
              variant={preview.status === "accepted" ? "info" : "error"}
              title={
                preview.status === "accepted"
                  ? "Invitation already accepted"
                  : preview.status === "revoked"
                    ? "Invitation revoked"
                    : "Invitation expired"
              }
            >
              {preview.status === "accepted" ? (
                <span>
                  This invitation has already been activated.{" "}
                  <Link href="/login" className="font-semibold underline">
                    Sign in here
                  </Link>
                  .
                </span>
              ) : (
                "This invitation can no longer be used. Ask the clinic owner to issue a fresh invitation link."
              )}
            </Alert>
          ) : isSignedIn ? (
            <div className="space-y-4">
              {error && <Alert variant="error">{error}</Alert>}
              <div className="rounded-[10px] border border-[#E8E3DD] bg-[#FAF8F5] p-3.5 text-xs text-[#716A63] space-y-1">
                <p>
                  Signed in as <strong className="text-[#202020]">{meQuery.data?.email}</strong>
                </p>
                {preview.email && (
                  <p>
                    Invited email: <strong className="text-[#202020]">{preview.email}</strong>
                  </p>
                )}
              </div>
              <Button
                onClick={handleAcceptSignedIn}
                loading={submitting}
                className="w-full"
                size="lg"
              >
                Accept invitation &amp; join clinic
              </Button>
            </div>
          ) : preview.has_existing_account ? (
            <div className="space-y-4">
              <Alert variant="info" title="Existing Docera account detected">
                An account already exists for <strong>{preview.email}</strong>. Sign in with your
                existing password to accept this clinic membership.
              </Alert>
              <Link
                href={`/login?next=${encodeURIComponent(`/invitations/${params.token}`)}`}
                className="inline-flex min-h-[46px] w-full items-center justify-center rounded-[10px] bg-[#C65D25] px-4 text-sm font-semibold text-white hover:bg-[#A94B1C]"
              >
                Sign in to accept invitation
              </Link>
            </div>
          ) : (
            <form onSubmit={handleActivateNewAccount} className="space-y-4" noValidate>
              {error && <Alert variant="error">{error}</Alert>}

              <Input
                label="Email address"
                type="email"
                value={preview.email ?? ""}
                disabled
                helperText="Locked to the email address on your invitation."
              />

              <Input
                label="Full name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your full name"
              />

              <Input
                label="Mobile number"
                optionalLabel="optional"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={mobile}
                onChange={(e) => setMobile(sanitizeIndianMobileInput(e.target.value))}
                placeholder="9876543210"
                labelTrailing={
                  <span className="font-token text-xs text-[#716A63]">{mobile.length}/10</span>
                }
              />

              <Input
                label="Create password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
              />

              <Input
                label="Confirm password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
              />

              <Button type="submit" loading={submitting} className="w-full" size="lg">
                Activate account &amp; open workspace
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

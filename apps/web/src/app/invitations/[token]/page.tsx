"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { Alert } from "@/components/feedback/Alert";
import { Button } from "@/components/primitives/Button";
import { DoceraLogo } from "@/components/primitives/DoceraLogo";
import { ApiClientError, apiRequest } from "@/lib/api-client";

export default function AcceptInvitationPage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);

  async function handleAccept() {
    setError(null);
    setLoading(true);
    try {
      await apiRequest("/invitations/accept", {
        method: "POST",
        body: { token: params.token },
      });
      setAccepted(true);
      setTimeout(() => router.push("/app/queue"), 800);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        setError("Please sign in or register with the invited email first, then reopen this link.");
      } else {
        setError(err instanceof ApiClientError ? err.message : "Could not accept invitation.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col justify-center bg-[#FAF8F5] px-4 py-10">
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center gap-3">
          <DoceraLogo variant="full" size="md" />
          <h1 className="text-2xl font-bold text-[#202020]">Clinic team invitation</h1>
          <p className="text-sm text-[#716A63]">
            Accept this invitation to join the clinic workspace on Docera.
          </p>
        </div>

        <div className="rounded-[14px] border border-[#E8E3DD] bg-white p-6 space-y-4">
          {error && <Alert variant="error">{error}</Alert>}
          {accepted ? (
            <Alert variant="success">Invitation accepted! Redirecting to clinic queue…</Alert>
          ) : (
            <div className="space-y-3">
              <Button onClick={handleAccept} loading={loading} className="w-full" size="lg">
                Accept clinic invitation
              </Button>
              <div className="flex justify-center gap-4 text-xs font-semibold text-[#A94B1C]">
                <Link href="/login">Sign in</Link>
                <Link href="/register">Create account</Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

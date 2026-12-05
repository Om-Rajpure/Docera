"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Alert } from "@/components/feedback/Alert";
import { Button } from "@/components/primitives/Button";
import { DoceraLogo } from "@/components/primitives/DoceraLogo";
import { Input } from "@/components/primitives/Input";
import { ApiClientError, apiRequest } from "@/lib/api-client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [step, setStep] = useState<"request" | "confirm" | "done">("request");
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleRequest(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string; dev_reset_token?: string }>(
        "/auth/password-reset/request",
        { method: "POST", body: { email } },
      );
      setInfo(
        res.dev_reset_token
          ? `${res.message} (Dev token pre-filled for local testing.)`
          : res.message,
      );
      if (res.dev_reset_token) setToken(res.dev_reset_token);
      setStep("confirm");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not submit reset request.");
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirm(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await apiRequest("/auth/password-reset/confirm", {
        method: "POST",
        body: { token, new_password: newPassword },
      });
      setStep("done");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not reset password.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col justify-center bg-[#FAF8F5] px-4 py-10">
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center gap-3">
          <Link href="/">
            <DoceraLogo variant="full" size="md" />
          </Link>
          <h1 className="text-2xl font-bold text-[#202020]">Reset your password</h1>
        </div>

        <div className="rounded-[14px] border border-[#E8E3DD] bg-white p-6 space-y-4">
          {error && <Alert variant="error">{error}</Alert>}
          {info && step !== "done" && <Alert variant="info">{info}</Alert>}

          {step === "request" && (
            <form onSubmit={handleRequest} className="space-y-4">
              <Input
                label="Account email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="doctor@clinic.in"
              />
              <Button type="submit" loading={loading} className="w-full">
                Send reset instructions
              </Button>
            </form>
          )}

          {step === "confirm" && (
            <form onSubmit={handleConfirm} className="space-y-4">
              <Input
                label="Reset token"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
              />
              <Input
                label="New password"
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
              <Button type="submit" loading={loading} className="w-full">
                Update password
              </Button>
            </form>
          )}

          {step === "done" && (
            <div className="space-y-4 text-center">
              <Alert variant="success">
                Your password has been updated and previous sessions were signed out.
              </Alert>
              <Link
                href="/login"
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-[10px] bg-[#C65D25] px-4 text-sm font-semibold text-white hover:bg-[#A94B1C]"
              >
                Return to sign in
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

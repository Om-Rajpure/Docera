"use client";

import type { UserProfile } from "@docera/shared-types";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { Alert } from "@/components/feedback/Alert";
import { Button } from "@/components/primitives/Button";
import { DoceraLogo } from "@/components/primitives/DoceraLogo";
import { Input } from "@/components/primitives/Input";
import { ApiClientError, apiRequest } from "@/lib/api-client";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get("next");
  const safeNext = nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : null;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ user: UserProfile }>("/auth/login", {
        method: "POST",
        body: { email, password },
      });
      if (safeNext) {
        router.push(safeNext);
        return;
      }
      if (res.user.memberships.length === 0) {
        router.push("/app/onboarding");
        return;
      }
      const primaryRole = res.user.memberships[0]?.role;
      if (primaryRole === "receptionist") {
        router.push("/app/reception");
      } else {
        router.push("/app/queue");
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not sign in. Please try again.");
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
          <div>
            <h1 className="text-2xl font-bold text-[#202020]">Sign in to Docera</h1>
            <p className="mt-1 text-sm text-[#716A63]">
              Manage your clinic queue, walk-ins, and patient requests.
            </p>
          </div>
        </div>

        <div className="rounded-[14px] border border-[#E8E3DD] bg-white p-6">
          {error && (
            <Alert variant="error" className="mb-4">
              {error}
            </Alert>
          )}
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Email address"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="doctor@clinic.in"
            />
            <Input
              label="Password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
            <div className="flex items-center justify-end">
              <Link
                href="/forgot-password"
                className="text-xs font-semibold text-[#A94B1C] hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <Button type="submit" loading={loading} className="w-full" size="lg">
              Sign in
            </Button>
          </form>
        </div>

        <p className="text-center text-sm text-[#716A63]">
          New clinic on Docera?{" "}
          <Link href="/register" className="font-semibold text-[#A94B1C] hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginFormContent />
    </Suspense>
  );
}

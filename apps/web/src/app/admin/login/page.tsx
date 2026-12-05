"use client";

import type { UserProfile } from "@docera/shared-types";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Alert } from "@/components/feedback/Alert";
import { Button } from "@/components/primitives/Button";
import { DoceraLogo } from "@/components/primitives/DoceraLogo";
import { Input } from "@/components/primitives/Input";
import { ApiClientError, apiRequest } from "@/lib/api-client";

export default function AdminLoginPage() {
  const router = useRouter();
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
      if (!res.user.platform_role) {
        setError("This account does not have OS7 platform administrator privileges.");
        return;
      }
      router.push("/admin");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Sign in failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] flex flex-col justify-center px-4 py-10">
      <div className="mx-auto max-w-md w-full space-y-6">
        <div className="flex flex-col items-center text-center gap-3">
          <DoceraLogo variant="full" size="md" />
          <div>
            <h1 className="text-2xl font-bold text-[#202020]">OS7 Platform Administration</h1>
            <p className="text-sm text-[#716A63]">Internal Docera operations & support console</p>
          </div>
        </div>
        <div className="rounded-[14px] border border-[#E8E3DD] bg-white p-6">
          {error && <Alert variant="error" className="mb-4">{error}</Alert>}
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="OS7 Operator Email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Input
              label="Password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Button type="submit" loading={loading} className="w-full" size="lg">
              Sign in to Admin Console
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}

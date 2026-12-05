"use client";

import type { UserProfile } from "@docera/shared-types";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Alert } from "@/components/feedback/Alert";
import { Button } from "@/components/primitives/Button";
import { DoceraLogo } from "@/components/primitives/DoceraLogo";
import { Input } from "@/components/primitives/Input";
import { ApiClientError, apiRequest } from "@/lib/api-client";

export default function RegisterPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await apiRequest<{ user: UserProfile }>("/auth/register", {
        method: "POST",
        body: {
          full_name: fullName,
          email,
          password,
          phone_e164: phone.trim() || null,
        },
      });
      router.push("/app/onboarding");
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Registration failed. Please try again.",
      );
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
            <h1 className="text-2xl font-bold text-[#202020]">Create your Docera account</h1>
            <p className="mt-1 text-sm text-[#716A63]">
              Set up your clinic in under two minutes. No receptionist required.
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
              label="Your full name"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Dr. Ananya Sharma"
            />
            <Input
              label="Email address"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ananya@clinic.in"
            />
            <Input
              label="Mobile number"
              optionalLabel="optional"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+919876543210"
              helperText="Include country code if provided."
            />
            <Input
              label="Password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
            />
            <Button type="submit" loading={loading} className="w-full" size="lg">
              Create account & continue
            </Button>
          </form>
        </div>

        <p className="text-center text-sm text-[#716A63]">
          Already registered?{" "}
          <Link href="/login" className="font-semibold text-[#A94B1C] hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

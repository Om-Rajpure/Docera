"use client";

import {
  BarChart3,
  Building2,
  ClipboardList,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  QrCode,
  Settings,
  Shield,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { StatusBadge } from "@/components/data-display/StatusBadge";
import { Alert } from "@/components/feedback/Alert";
import { Skeleton } from "@/components/feedback/Skeleton";
import { Button } from "@/components/primitives/Button";
import { DoceraLogo } from "@/components/primitives/DoceraLogo";
import { useActiveClinic } from "@/hooks/useClinicContext";

interface ClinicShellProps {
  children: ReactNode;
}

export function ClinicShell({ children }: ClinicShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    user,
    isLoading,
    error,
    memberships,
    activeMembership,
    selectClinic,
    hasPermission,
    logout,
  } = useActiveClinic();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] p-6">
        <div className="mx-auto max-w-6xl space-y-4">
          <Skeleton className="h-14 w-full" />
          <div className="grid gap-4 md:grid-cols-3">
            <Skeleton className="h-40" />
            <Skeleton className="h-40 md:col-span-2" />
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-4">
        <div className="max-w-md w-full">
          <Alert
            variant="error"
            title="Could not load workspace"
            action={
              <Button variant="secondary" size="sm" onClick={() => router.push("/login")}>
                Sign in
              </Button>
            }
          >
            Your session may have expired. Please sign in again.
          </Alert>
        </div>
      </div>
    );
  }

  if (!activeMembership && pathname !== "/app/onboarding") {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex flex-col items-center justify-center p-6 text-center">
        <DoceraLogo variant="full" size="md" />
        <h1 className="mt-6 text-2xl font-bold text-[#202020]">Set up your first clinic</h1>
        <p className="mt-2 max-w-md text-sm text-[#716A63]">
          Create your clinic profile to generate your public booking link, QR code, and live queue.
        </p>
        <Button className="mt-6" size="lg" onClick={() => router.push("/app/onboarding")}>
          Start clinic setup
        </Button>
      </div>
    );
  }

  const isReceptionist = activeMembership?.role === "receptionist";

  const navItems = [
    {
      href: isReceptionist ? "/app/reception" : "/app/dashboard",
      label: isReceptionist ? "Front Desk" : "Overview",
      icon: LayoutDashboard,
      show: true,
    },
    { href: "/app/queue", label: "Live Queue", icon: ListOrdered, show: hasPermission("queue.read") },
    {
      href: "/app/bookings",
      label: "Booking Requests",
      icon: ClipboardList,
      show: hasPermission("booking.read"),
    },
    { href: "/app/qr", label: "QR & Public Link", icon: QrCode, show: hasPermission("clinic.profile.read") },
    { href: "/app/clinic", label: "Clinic Profile", icon: Building2, show: hasPermission("clinic.profile.read") },
    { href: "/app/team", label: "Team", icon: Users, show: hasPermission("clinic.members.read") },
    { href: "/app/analytics", label: "History & Stats", icon: BarChart3, show: hasPermission("analytics.read") },
    { href: "/app/settings", label: "Settings", icon: Settings, show: hasPermission("clinic.settings.manage") },
  ].filter((item) => item.show);

  const mobileNav = navItems.slice(0, 5);

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#202020] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-[#E8E3DD] lg:bg-white">
        <div className="flex h-16 items-center gap-3 border-b border-[#E8E3DD] px-5">
          <Link href="/app/queue" className="flex items-center gap-2.5">
            <DoceraLogo variant="emblem" size="sm" />
            <div>
              <p className="text-sm font-bold leading-tight text-[#202020]">Docera</p>
              <p className="text-[11px] text-[#716A63]">An OS7 Product</p>
            </div>
          </Link>
        </div>

        {activeMembership && (
          <div className="border-b border-[#E8E3DD] p-4 space-y-2">
            <label htmlFor="clinic-switcher" className="block text-[11px] font-semibold uppercase tracking-wide text-[#716A63]">
              Active clinic
            </label>
            {memberships.length > 1 ? (
              <select
                id="clinic-switcher"
                value={activeMembership.clinic_id}
                onChange={(e) => selectClinic(e.target.value)}
                className="w-full rounded-[8px] border border-[#E8E3DD] bg-[#FAF8F5] px-2.5 py-2 text-sm font-semibold text-[#202020]"
              >
                {memberships.map((m) => (
                  <option key={m.clinic_id} value={m.clinic_id}>
                    {m.clinic_name}
                  </option>
                ))}
              </select>
            ) : (
              <p className="text-sm font-semibold text-[#202020] truncate">
                {activeMembership.clinic_name}
              </p>
            )}
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <StatusBadge status={activeMembership.clinic_status} />
              <span className="rounded-full bg-[#F1ECE5] px-2 py-0.5 text-[11px] font-semibold capitalize text-[#44403C]">
                {activeMembership.role.replace("_", " ")}
              </span>
            </div>
          </div>
        )}

        <nav className="flex-1 space-y-1 p-3" aria-label="Clinic navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-[42px] items-center gap-3 rounded-[10px] px-3 text-sm font-semibold transition-colors ${
                  active
                    ? "bg-[#FDF3EC] text-[#C65D25]"
                    : "text-[#716A63] hover:bg-[#F1ECE5] hover:text-[#202020]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
          {user?.platform_role && (
            <Link
              href="/admin"
              className="mt-4 flex min-h-[42px] items-center gap-3 rounded-[10px] border border-[#E8E3DD] px-3 text-sm font-semibold text-[#202020] hover:bg-[#F1ECE5]"
            >
              <Shield className="h-4 w-4 text-[#C65D25]" aria-hidden="true" />
              <span>OS7 Admin</span>
            </Link>
          )}
        </nav>

        <div className="border-t border-[#E8E3DD] p-4 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[#202020]">{user?.full_name}</p>
            <p className="truncate text-xs text-[#716A63]">{user?.email}</p>
          </div>
          <Button
            variant="tertiary"
            size="sm"
            aria-label="Sign out"
            onClick={async () => {
              await logout();
              router.push("/login");
            }}
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-0">
        {/* Mobile Top Bar */}
        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-[#E8E3DD] bg-white/95 backdrop-blur-sm px-4 lg:hidden">
          <Link href="/app/queue" className="flex items-center gap-2.5 min-w-0">
            <DoceraLogo variant="emblem" size="sm" />
            <span className="truncate text-sm font-bold text-[#202020]">
              {activeMembership?.clinic_name ?? "Docera"}
            </span>
          </Link>
          <div className="flex items-center gap-1.5 shrink-0">
            {activeMembership && <StatusBadge status={activeMembership.clinic_status} />}
            <Button
              variant="tertiary"
              size="sm"
              aria-label="Sign out"
              onClick={async () => {
                await logout();
                router.push("/login");
              }}
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </header>

        <main className="flex-1 mx-auto w-full max-w-[1240px] px-4 py-4 sm:p-6">{children}</main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile clinic navigation"
        className="no-print fixed bottom-0 left-0 right-0 z-30 border-t border-[#E8E3DD] bg-white/95 backdrop-blur-sm px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] lg:hidden"
      >
        <div
          className="mx-auto grid max-w-md gap-1"
          style={{ gridTemplateColumns: `repeat(${Math.max(mobileNav.length, 1)}, minmax(0, 1fr))` }}
        >
          {mobileNav.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-[10px] px-1 py-1 text-[11px] font-semibold transition-colors ${
                  active
                    ? "bg-[#FDF3EC] text-[#C65D25]"
                    : "text-[#716A63] hover:bg-[#FAF8F5] hover:text-[#202020]"
                }`}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                <span className="max-w-full truncate leading-tight">
                  {item.label.split(" ")[0]}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

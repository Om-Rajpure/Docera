"use client";

import { Activity, Building2, FileText, LifeBuoy, LogOut, ShieldAlert, Users } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Alert } from "@/components/feedback/Alert";
import { Skeleton } from "@/components/feedback/Skeleton";
import { Button } from "@/components/primitives/Button";
import { DoceraLogo } from "@/components/primitives/DoceraLogo";
import { useAuthUser } from "@/hooks/useClinicContext";
import { apiRequest } from "@/lib/api-client";

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const meQuery = useAuthUser({ redirectIfUnauth: false });

  if (meQuery.isLoading) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] p-6">
        <Skeleton className="h-14 w-full mb-4" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const user = meQuery.data;
  if (!user || !user.platform_role) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-4">
        <div className="max-w-md w-full space-y-4">
          <Alert
            variant="error"
            title="Restricted OS7 Operations Area"
            action={
              <Button size="sm" onClick={() => router.push("/admin/login")}>
                Admin Sign In
              </Button>
            }
          >
            Platform administrator privileges are required to view this console.
          </Alert>
        </div>
      </div>
    );
  }

  const nav = [
    { href: "/admin", label: "Overview & Health", icon: Activity },
    { href: "/admin/clinics", label: "Clinics", icon: Building2 },
    { href: "/admin/users", label: "Users", icon: Users },
    { href: "/admin/support", label: "Support Tickets", icon: LifeBuoy },
    { href: "/admin/audit", label: "Audit & Flags", icon: FileText },
  ];

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#202020] flex flex-col lg:flex-row">
      <aside className="lg:w-64 lg:border-r lg:border-[#E8E3DD] bg-[#202020] text-white flex flex-col">
        <div className="p-5 border-b border-white/10 space-y-2">
          <Link href="/admin" className="flex items-center gap-2.5">
            <DoceraLogo variant="emblem" size="sm" tone="dark" />
            <div>
              <p className="text-sm font-bold">OS7 Operations</p>
              <p className="text-[11px] text-[#E9A66B]">Docera Admin</p>
            </div>
          </Link>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#E9A66B]">
            <ShieldAlert className="h-3 w-3" aria-hidden="true" />
            {user.platform_role.replace("_", " ")} • {process.env.NEXT_PUBLIC_APP_ENV || "development"}
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {nav.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-[42px] items-center gap-3 rounded-[10px] px-3 text-sm font-semibold ${
                  active ? "bg-[#C65D25] text-white" : "text-white/75 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold">{user.full_name}</p>
            <p className="truncate text-[11px] text-white/60">{user.email}</p>
          </div>
          <button
            type="button"
            aria-label="Sign out"
            onClick={async () => {
              await apiRequest("/auth/logout", { method: "POST" }).catch(() => null);
              router.push("/admin/login");
            }}
            className="p-2 rounded-[8px] hover:bg-white/10 cursor-pointer"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </aside>

      <main className="flex-1 p-5 sm:p-8 max-w-6xl">{children}</main>
    </div>
  );
}

import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { SubNav } from "@/components/sub-nav";
import { NAV_CENTRAL, SUBNAV_CENTRAL } from "@/lib/nav";
import { requireRole } from "@/lib/auth";
import { isDemoMode } from "@/lib/demo/mode";
import { DemoBanner } from "@/components/demo-banner";

export const metadata: Metadata = {
  title: { default: "Administración", template: "%s · Administración" },
  robots: { index: false, follow: false },
};


export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireRole(["super_admin"]);

  return (
    <AppShell
      nav={NAV_CENTRAL}
      banner={isDemoMode() ? <DemoBanner /> : null}
      areaLabel="Central"
      user={{
        name: profile.full_name || "Administrador",
        email: profile.email,
        role: profile.role,
        avatarUrl: profile.avatar_url,
      }}
    >
      <SubNav groups={SUBNAV_CENTRAL} />
      {children}
    </AppShell>
  );
}

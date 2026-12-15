import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { SubNav } from "@/components/sub-nav";
import { NAV_CENTRAL, NAV_POLITICO, SUBNAV_CENTRAL } from "@/lib/nav";
import { NotificationsSlot } from "@/components/notifications-slot";
import { requireClientViewer, requireProfile } from "@/lib/auth";
import { CLIENT_ROLES } from "@/lib/types";
import { isDemoMode } from "@/lib/demo/mode";
import { DemoBanner } from "@/components/demo-banner";

export const metadata: Metadata = {
  title: { default: "Panel", template: "%s · Panel" },
  robots: { index: false, follow: false },
};

export default async function ClienteLayout({ children }: { children: React.ReactNode }) {
  const session = await requireProfile();

  // La administración central entra al panel del cliente solo para mirar
  // resultados / encuesta de un organismo (sin org propia).
  if (session.profile.role === "super_admin") {
    return (
      <AppShell
        nav={NAV_CENTRAL}
        banner={isDemoMode() ? <DemoBanner /> : null}
        areaLabel="Central"
        orgName="Vista del político"
        user={{
          name: session.profile.full_name || "Administrador",
          email: session.profile.email,
          role: session.profile.role,
          avatarUrl: session.profile.avatar_url,
        }}
      >
        <SubNav groups={SUBNAV_CENTRAL} />
        {children}
      </AppShell>
    );
  }

  const viewer = await requireClientViewer([...CLIENT_ROLES]);
  const { profile, organization } = viewer;

  return (
    <AppShell
      nav={NAV_POLITICO}
      banner={isDemoMode() ? <DemoBanner /> : null}
      areaLabel="Político"
      orgName={organization?.name ?? "Lectura personal"}
      headerExtra={<NotificationsSlot userId={profile.id} />}
      user={{
        name: profile.full_name || "Usuario",
        email: profile.email,
        role: profile.role,
        avatarUrl: profile.avatar_url,
      }}
    >
      {children}
    </AppShell>
  );
}

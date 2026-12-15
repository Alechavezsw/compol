import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { SubNav } from "@/components/sub-nav";
import {
  NAV_CENTRAL,
  NAV_POLITICO,
  NAV_POLITICO_LECTURA,
  SUBNAV_CENTRAL,
  SUBNAV_POLITICO,
  SUBNAV_POLITICO_EDITA,
} from "@/lib/nav";
import { NotificationsSlot } from "@/components/notifications-slot";
import { isClientReadOnly, requireClientViewer, requireProfile } from "@/lib/auth";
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
  const readOnly = isClientReadOnly(profile.role);

  return (
    <AppShell
      nav={readOnly ? NAV_POLITICO_LECTURA : NAV_POLITICO}
      banner={isDemoMode() ? <DemoBanner /> : null}
      areaLabel={readOnly ? "Político · solo mira" : "Político"}
      orgName={organization?.name ?? (readOnly ? "Lectura personal" : null)}
      headerExtra={<NotificationsSlot userId={profile.id} />}
      user={{
        name: profile.full_name || "Usuario",
        email: profile.email,
        role: profile.role,
        avatarUrl: profile.avatar_url,
      }}
    >
      <SubNav groups={readOnly ? SUBNAV_POLITICO : SUBNAV_POLITICO_EDITA} />
      {children}
    </AppShell>
  );
}

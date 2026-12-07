import { Suspense } from "react";
import { Bell } from "lucide-react";
import { NotificationsBell } from "@/components/notifications-bell";
import { listNotificationsForUser } from "@/lib/notifications";

function BellSkeleton() {
  return (
    <span
      className="inline-flex size-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]"
      aria-hidden
    >
      <Bell className="size-4 opacity-50" />
    </span>
  );
}

async function NotificationsLoader({ userId }: { userId: string }) {
  const items = await listNotificationsForUser(userId);
  return <NotificationsBell items={items} />;
}

/** Campana fuera del camino crítico del layout: el shell pinta y las notifs llegan después. */
export function NotificationsSlot({ userId }: { userId: string }) {
  return (
    <Suspense fallback={<BellSkeleton />}>
      <NotificationsLoader userId={userId} />
    </Suspense>
  );
}

import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { AppNotification } from "@/lib/types";

export const listNotificationsForUser = cache(async function listNotificationsForUser(
  userId: string,
  limit = 12,
) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .select("id, user_id, kind, title, body, href, read_at, created_at, meta")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  return (data ?? []) as AppNotification[];
});

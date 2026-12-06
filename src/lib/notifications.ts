import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { AppNotification } from "@/lib/types";

export async function listNotificationsForUser(userId: string, limit = 20) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  return (data ?? []) as AppNotification[];
}

import type { NotificationItem } from "../lib/types";
import { api } from "./client";

const BASE = "/api/v1/notifications/";

interface NotificationOut {
  id: string;
  kind: string;
  title: string;
  link: string;
  read_at: string | null;
  created_at: string;
}

/** The newest 50. Hiring and leave share this one inbox. */
export async function loadNotifications(): Promise<NotificationItem[]> {
  const { items } = await api.get<{ items: NotificationOut[] }>(`${BASE}?limit=50`);
  return items.map((n) => ({
    id: n.id,
    kind: n.kind,
    title: n.title,
    href: n.link,
    tab: n.kind === "recruitment" ? "ATS" : "HRMS",
    createdAt: n.created_at,
    read: !!n.read_at,
  }));
}
export const markNotificationRead = (id: string) => api.post(`${BASE}${id}/read/`);
/** This one and all that came before it. Later ones have not been seen yet. */
export const markNotificationsRead = (newestId: string) => api.post(`${BASE}read-all/`, { newest_id: newestId });

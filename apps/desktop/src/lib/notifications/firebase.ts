import { initializeApp, type FirebaseApp } from "firebase/app";
import { getMessaging, getToken, onMessage, type Messaging } from "firebase/messaging";

import { getSessionContext } from "@/sync/session";

export interface NotificationPayload {
  notification?: {
    title?: string;
    body?: string;
  };
  data?: Record<string, string>;
}

export type AppNotification = {
  id: string;
  title: string;
  body: string;
  data?: Record<string, string>;
  received_at: number;
  read_at: number | null;
};

type FirebaseState = {
  app: FirebaseApp | null;
  messaging: Messaging | null;
};

const state: FirebaseState = {
  app: null,
  messaging: null,
};

const STORAGE_NOTIFICATIONS_KEY = "notifications_history_v1";
const STORAGE_PERMISSION_ASKED_KEY = "push_permission_asked_v1";
const MAX_STORED_NOTIFICATIONS = 200;

function generateId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
  } catch {
    // ignore
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

function readStoredNotifications(): AppNotification[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_NOTIFICATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const out: AppNotification[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const obj = item as Record<string, unknown>;
      if (typeof obj.id !== "string") continue;
      if (typeof obj.title !== "string") continue;
      if (typeof obj.body !== "string") continue;
      if (typeof obj.received_at !== "number") continue;
      const read_at = typeof obj.read_at === "number" ? obj.read_at : obj.read_at === null ? null : null;
      const data = obj.data && typeof obj.data === "object" ? (obj.data as Record<string, string>) : undefined;
      out.push({
        id: obj.id,
        title: obj.title,
        body: obj.body,
        data,
        received_at: obj.received_at,
        read_at,
      });
    }
    return out;
  } catch {
    return [];
  }
}

function writeStoredNotifications(list: AppNotification[]): void {
  try {
    window.localStorage.setItem(STORAGE_NOTIFICATIONS_KEY, JSON.stringify(list.slice(0, MAX_STORED_NOTIFICATIONS)));
  } catch {
    // ignore
  }
}

function setAppBadge(count: number): void {
  try {
    const nav = navigator as unknown as {
      setAppBadge?: (n: number) => Promise<void> | void;
      clearAppBadge?: () => Promise<void> | void;
    };

    if (count > 0 && typeof nav.setAppBadge === "function") {
      void nav.setAppBadge(count);
      return;
    }
    if (count <= 0 && typeof nav.clearAppBadge === "function") {
      void nav.clearAppBadge();
    }
  } catch {
    // ignore
  }
}

function updateBadgeFromStorage(): void {
  const unread = getUnreadNotifications().length;
  setAppBadge(unread);
}

export function getUnreadNotifications(): AppNotification[] {
  return readStoredNotifications().filter((n) => n.read_at === null);
}

export function markAsRead(notificationId: string): void {
  const list = readStoredNotifications();
  const next = list.map((n) => (n.id === notificationId ? { ...n, read_at: Date.now() } : n));
  writeStoredNotifications(next);
  updateBadgeFromStorage();
}

export function playNotificationSound(): void {
  try {
    const audio = new Audio("/notification.mp3");
    audio.volume = 0.6;
    void audio.play().catch(() => {
      // Fallback beep (no asset required)
      try {
        const ctx = new AudioContext();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = 880;
        gain.gain.value = 0.06;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        setTimeout(() => {
          osc.stop();
          void ctx.close();
        }, 180);
      } catch {
        // ignore
      }
    });
  } catch {
    // ignore
  }
}

export function handleNotificationClick(data?: Record<string, string>): void {
  try {
    const type = data?.type ?? null;
    if (type === "PENDING_SALE") {
      window.location.hash = "#/pending-sales";
      return;
    }
    if (type === "LOW_STOCK") {
      window.location.hash = "#/inventory";
      return;
    }
    const path = data?.path ?? data?.link ?? null;
    if (path) {
      window.location.hash = path.startsWith("#") ? path : `#${path.startsWith("/") ? path : `/${path}`}`;
    }
  } catch {
    // ignore
  }
}

export function showDesktopNotification(title: string, body: string, data?: Record<string, string>): void {
  const record: AppNotification = {
    id: generateId(),
    title,
    body,
    data,
    received_at: Date.now(),
    read_at: null,
  };

  const list = [record, ...readStoredNotifications()];
  writeStoredNotifications(list);
  updateBadgeFromStorage();

  if (!("Notification" in window) || Notification.permission !== "granted") return;

  const notif = new Notification(title, { body, icon: "/logo.png", data: { id: record.id, ...(data ?? {}) } });
  notif.onclick = () => {
    try {
      window.focus();
    } catch {
      // ignore
    }
    markAsRead(record.id);
    handleNotificationClick(data);
  };
}

function getFirebaseConfig() {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY as string | undefined;
  const authDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined;
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined;
  const storageBucket = import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined;
  const messagingSenderId = import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined;
  const appId = import.meta.env.VITE_FIREBASE_APP_ID as string | undefined;

  if (!apiKey || !authDomain || !projectId || !storageBucket || !messagingSenderId || !appId) {
    return null;
  }

  return { apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId };
}

export async function initFirebase(): Promise<void> {
  if (state.app && state.messaging) return;

  const config = getFirebaseConfig();
  if (!config) {
    state.app = null;
    state.messaging = null;
    return;
  }

  state.app = initializeApp(config);
  state.messaging = getMessaging(state.app);
}

async function ensureNotificationPermission(): Promise<boolean> {
  if (!("Notification" in window)) return false;
  if (Notification.permission === "granted") return true;
  if (Notification.permission === "denied") return false;

  try {
    const asked = window.localStorage.getItem(STORAGE_PERMISSION_ASKED_KEY);
    if (asked) return false;
    window.localStorage.setItem(STORAGE_PERMISSION_ASKED_KEY, String(Date.now()));
  } catch {
    // ignore
  }

  try {
    const permission = await Notification.requestPermission();
    return permission === "granted";
  } catch {
    return false;
  }
}

async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  try {
    return await navigator.serviceWorker.register("/firebase-messaging-sw.js");
  } catch {
    return null;
  }
}

async function sendTokenToBackend(token: string, tenantId: string | null): Promise<void> {
  const apiUrl = import.meta.env.VITE_API_URL as string | undefined;
  if (!apiUrl) return;

  const session = getSessionContext();
  if (session.token) {
    await fetch(`${apiUrl}/api/admin/register-device`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify({
        fcm_token: token,
        device_name: navigator.userAgent,
        platform: "desktop",
      }),
    }).catch(() => null);
    return;
  }

  const apiKey = import.meta.env.VITE_DEVICES_API_KEY as string | undefined;
  await fetch(`${apiUrl}/api/admin/register-device-public`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(apiKey ? { "x-api-key": apiKey } : {}),
    },
    body: JSON.stringify({
      tenant_id: tenantId,
      fcm_token: token,
      device_name: navigator.userAgent,
      platform: "desktop",
    }),
  }).catch(() => null);
}

export async function registerForPushNotifications(tenantId: string | null): Promise<string | null> {
  try {
    await initFirebase();
    if (!state.messaging) return null;

    const ok = await ensureNotificationPermission();
    if (!ok) return null;

    const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined;
    if (!vapidKey) return null;

    const sw = await registerServiceWorker();
    const token = await getToken(state.messaging, sw ? { vapidKey, serviceWorkerRegistration: sw } : { vapidKey });
    if (!token) return null;

    await sendTokenToBackend(token, tenantId);
    return token;
  } catch {
    return null;
  }
}

export function listenForNotifications(onNotification: (payload: NotificationPayload) => void): void {
  if (!state.messaging) return;

  onMessage(state.messaging, (payload) => {
    const normalized: NotificationPayload = {
      notification: payload.notification ?? undefined,
      data: payload.data ?? undefined,
    };

    onNotification(normalized);

    const title = normalized.notification?.title ?? "Notificacion";
    const body = normalized.notification?.body ?? "";

    showDesktopNotification(title, body, normalized.data);
    playNotificationSound();
  });
}

export const notifications = {
  initFirebase,
  registerForPushNotifications,
  listenForNotifications,
  playNotificationSound,
  showDesktopNotification,
  handleNotificationClick,
  getUnreadNotifications,
  markAsRead,
};

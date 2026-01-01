import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getMessaging, getToken, onMessage, type Messaging } from 'firebase/messaging';

export interface NotificationPayload {
  notification?: {
    title?: string;
    body?: string;
  };
  data?: Record<string, string>;
}

type FirebaseState = {
  app: FirebaseApp | null;
  messaging: Messaging | null;
};

const state: FirebaseState = {
  app: null,
  messaging: null,
};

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

async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  try {
    return await navigator.serviceWorker.register('/firebase-messaging-sw.js');
  } catch {
    return null;
  }
}

async function sendTokenToBackend(token: string, tenantId: string | null): Promise<void> {
  const apiUrl = import.meta.env.VITE_API_URL as string | undefined;
  if (!apiUrl) return;

  const apiKey = import.meta.env.VITE_DEVICES_API_KEY as string | undefined;

  await fetch(`${apiUrl}/api/admin/register-device-public`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(apiKey ? { 'x-api-key': apiKey } : {}),
    },
    body: JSON.stringify({
      tenant_id: tenantId,
      fcm_token: token,
      device_name: navigator.userAgent,
      platform: 'desktop',
    }),
  }).catch(() => null);
}

export async function registerForPushNotifications(tenantId: string | null): Promise<string | null> {
  try {
    await initFirebase();
    if (!state.messaging) return null;

    if (!('Notification' in window)) return null;
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') return null;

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

    if (!('Notification' in window) || Notification.permission !== 'granted') return;

    const title = normalized.notification?.title ?? 'Notificación';
    const body = normalized.notification?.body ?? '';
    const notif = new Notification(title, { body, icon: '/logo.png' });
    notif.onclick = () => {
      window.focus();
      if (normalized.data?.type === 'PENDING_SALE') {
        window.location.hash = '#/pending-sales';
      }
    };

    try {
      const audio = new Audio('/notification.mp3');
      audio.volume = 0.5;
      void audio.play();
    } catch {
      // ignore
    }
  });
}


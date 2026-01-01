/* eslint-disable no-undef */
/* global importScripts, firebase */

importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyAEMPSZjAHSdzy5hshVLyJf3wxp4ACQ5Ds',
  authDomain: 'clownvps-306ab.firebaseapp.com',
  projectId: 'clownvps-306ab',
  storageBucket: 'clownvps-306ab.firebasestorage.app',
  messagingSenderId: '703877568322',
  appId: '1:703877568322:web:3b00fada6581430d559adb',
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title = payload?.notification?.title || 'Notificación';
  const options = {
    body: payload?.notification?.body || '',
    icon: '/logo.png',
    data: payload?.data || {},
  };
  self.registration.showNotification(title, options);
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsArr) => {
      const urlToOpen = new URL('/#/pending-sales', self.location.origin).href;
      const existing = clientsArr.find((c) => 'focus' in c);
      if (existing) {
        return existing.focus();
      }
      return self.clients.openWindow(urlToOpen);
    })
  );
});

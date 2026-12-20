// MasalaMart Firebase Cloud Messaging background service worker
// Registers push notification handling when the app is open in the background or closed.
self.addEventListener('push', function (event) {
  let payload = { title: 'MasalaMart Order Update', body: 'You have a new update on your order.' };
  try {
    if (event.data) {
      const parsed = event.data.json();
      payload = {
        title: parsed.notification?.title || parsed.data?.title || payload.title,
        body: parsed.notification?.body || parsed.data?.body || payload.body,
      };
    }
  } catch {
    if (event.data) {
      payload.body = event.data.text();
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      tag: 'masalamart-order-update',
      renotify: true,
      data: { url: '/' },
    })
  );
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
      for (const client of clientList) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow('/');
      }
      return undefined;
    })
  );
});

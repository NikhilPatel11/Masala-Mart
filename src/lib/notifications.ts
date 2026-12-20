export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export async function requestPushPermissionAndRegister(): Promise<{
  permission: NotificationPermission | 'unsupported';
  message: string;
}> {
  if (!isNotificationSupported()) {
    return {
      permission: 'unsupported',
      message: 'This browser does not support desktop or mobile push notifications.',
    };
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return {
        permission,
        message: 'Notifications are blocked. Enable them in browser site settings to receive live order alerts.',
      };
    }

    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.register('/firebase-messaging-sw.js').catch(() => undefined);
    }

    return {
      permission: 'granted',
      message: 'Order alerts enabled. You will receive instant browser notifications for new orders and status updates.',
    };
  } catch {
    return {
      permission: 'denied',
      message: 'Unable to activate push notifications on this device.',
    };
  }
}

export function showLocalOrderNotification(title: string, body: string): void {
  if (!isNotificationSupported() || Notification.permission !== 'granted') {
    return;
  }
  try {
    new Notification(title, {
      body,
      tag: 'masalamart-live-order',
    });
  } catch {
    // Some mobile webviews restrict direct Notification constructor and rely on ServiceWorker
  }
}

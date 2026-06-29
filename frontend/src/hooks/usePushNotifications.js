// usePushNotifications — manages the browser push notification subscription.
//
// Flow:
//   1. Fetch the VAPID public key from the backend
//   2. Request notification permission from the browser
//   3. Subscribe the service worker to the Push API
//   4. POST the subscription to /push/subscribe
//
// Gracefully handles:
//   - Browsers that don't support push (returns early)
//   - User denying permission (sets permission state)
//   - Missing VAPID key on the backend

import { useState, useCallback } from "react";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

function usePushNotifications(token) {
  const [permission, setPermission]   = useState(Notification?.permission || "default");
  const [subscribed, setSubscribed]   = useState(false);
  const [loading, setLoading]         = useState(false);
  const [error, setError]             = useState(null);

  // Converts the raw VAPID public key string to a Uint8Array for the browser API
  function urlBase64ToUint8Array(base64String) {
    const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
    const base64  = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
    const raw     = atob(base64);
    const arr     = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
    return arr;
  }

  const subscribe = useCallback(async () => {
    // Browser support check
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      setError("Push notifications are not supported by this browser.");
      return false;
    }

    setLoading(true);
    setError(null);

    try {
      // 1. Get the VAPID public key from the backend
      const keyRes = await fetch(`${API}/push/vapid-public-key`);
      const { key: vapidKey } = await keyRes.json();

      if (!vapidKey) {
        setError("Push notifications are not configured yet.");
        setLoading(false);
        return false;
      }

      // 2. Request permission
      const result = await Notification.requestPermission();
      setPermission(result);

      if (result !== "granted") {
        setLoading(false);
        return false;
      }

      // 3. Subscribe via the service worker
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey),
      });

      const sub = subscription.toJSON();

      // 4. Save to backend
      await fetch(`${API}/push/subscribe?token=${token}`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: sub.endpoint,
          p256dh:   sub.keys.p256dh,
          auth:     sub.keys.auth,
        }),
      });

      setSubscribed(true);
      setLoading(false);
      return true;

    } catch (err) {
      setError("Failed to subscribe. Please try again.");
      setLoading(false);
      return false;
    }
  }, [token]);


  const unsubscribe = useCallback(async () => {
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();

      if (subscription) {
        await fetch(
          `${API}/push/unsubscribe?endpoint=${encodeURIComponent(subscription.endpoint)}&token=${token}`,
          { method: "DELETE" }
        );
        await subscription.unsubscribe();
      }

      setSubscribed(false);
    } catch (err) {
      setError("Failed to unsubscribe.");
    }
  }, [token]);


  return { permission, subscribed, loading, error, subscribe, unsubscribe };
}

export default usePushNotifications;

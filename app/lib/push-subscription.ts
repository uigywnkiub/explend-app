import {
  BASE64URL_DASH_REGEXP,
  BASE64URL_UNDERSCORE_REGEXP,
} from '@/config/constants/regexp'

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding)
    .replace(BASE64URL_DASH_REGEXP, '+')
    .replace(BASE64URL_UNDERSCORE_REGEXP, '/')
  const rawData = atob(base64)

  return Uint8Array.from([...rawData].map((c) => c.charCodeAt(0)))
}

export async function registerPushSubscription({
  requestPermission = false,
}: { requestPermission?: boolean } = {}) {
  if (!('Notification' in window)) {
    throw new Error('This browser does not support notifications.')
  }
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    throw new Error('This browser does not support push notifications.')
  }

  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  if (!publicKey) throw new Error('Push notifications are not configured.')

  let permission = Notification.permission
  if (permission === 'default' && requestPermission) {
    permission = await Notification.requestPermission()
  }
  if (permission !== 'granted') return

  const registration = await navigator.serviceWorker.ready
  const existing = await registration.pushManager.getSubscription()
  const subscription =
    existing ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    }))

  const response = await fetch('/api/push/subscribe', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(subscription.toJSON()),
  })

  if (!response.ok) {
    if (!existing) await subscription.unsubscribe()
    throw new Error('Could not save this device for push notifications.')
  }
}

/* eslint-disable check-file/no-index */
/// <reference lib="webworker" />
import { APP_NAME } from '@/config/constants/main'
import {
  BASE64URL_DASH_REGEXP,
  BASE64URL_UNDERSCORE_REGEXP,
} from '@/config/constants/regexp'
import { ROUTE } from '@/config/constants/routes'

export {}

declare const self: ServiceWorkerGlobalScope & typeof globalThis

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding)
    .replace(BASE64URL_DASH_REGEXP, '+')
    .replace(BASE64URL_UNDERSCORE_REGEXP, '/')
  const rawData = atob(base64)

  return Uint8Array.from(
    [...rawData].map((character) => character.charCodeAt(0)),
  )
}

self.addEventListener('push', (event) => {
  let data: { title?: string; body?: string; icon?: string; url?: string } = {}
  try {
    data = event.data?.json() || {}
  } catch {
    data = {}
  }

  event.waitUntil(
    self.registration.showNotification(data.title || APP_NAME.SHORT, {
      body: data.body,
      icon: data.icon || '/icon.png',
      data: { url: data.url || ROUTE.HOME },
    }),
  )
})

self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      const oldEndpoint = event.oldSubscription?.endpoint
      const removeOldSubscription = async () => {
        if (!oldEndpoint) return
        await fetch('/api/push/subscribe', {
          method: 'DELETE',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint: oldEndpoint }),
        })
      }

      if (self.Notification.permission !== 'granted') {
        await removeOldSubscription()

        return
      }

      const applicationServerKey =
        event.oldSubscription?.options.applicationServerKey ??
        (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
          ? urlBase64ToUint8Array(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY)
          : undefined)

      if (!event.newSubscription && !applicationServerKey) {
        await removeOldSubscription()

        return
      }

      const subscription =
        event.newSubscription ??
        (await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey,
        }))

      await removeOldSubscription()

      const response = await fetch('/api/push/subscribe', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(subscription.toJSON()),
      })

      if (!response.ok) {
        throw new Error('Could not update the push subscription on the server.')
      }
    })(),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    self.clients.openWindow(event.notification.data?.url || ROUTE.HOME),
  )
})

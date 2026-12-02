import { type NextRequest, NextResponse } from 'next/server'

import * as Sentry from '@sentry/nextjs'
import { sendNotification, setVapidDetails } from 'web-push'

import { ROUTE } from '@/config/constants/routes'

import {
  getCachedCurrencyData,
  getCachedSubscriptionsData,
} from '@/app/lib/cached-queries'
import { createFormData, getEmojiFromCategory } from '@/app/lib/helpers'
import UserSettingsModel from '@/app/lib/models/user-settings.model'
import dbConnect from '@/app/lib/mongodb'
import { createTransactionForUser } from '@/app/lib/transaction-service'
import type { TPushSubscription, TTransaction } from '@/app/lib/types'

export const maxDuration = 60 // Secs.

const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY
const vapidSubject = process.env.RESEND_EMAIL
  ? `mailto:${process.env.RESEND_EMAIL}`
  : undefined

if (vapidPublicKey && vapidPrivateKey && vapidSubject) {
  setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey)
}

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get('authorization')
  if (
    !process.env.CRON_SECRET ||
    authHeader !== `Bearer ${process.env.CRON_SECRET}`
  ) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  if (!vapidPublicKey || !vapidPrivateKey || !vapidSubject) {
    return NextResponse.json(
      { error: 'Push notifications are not configured.' },
      { status: 500 },
    )
  }

  await dbConnect()

  const today = new Date()
  const todayDay = today.getDate()
  const lastDayOfMonth = new Date(
    today.getFullYear(),
    today.getMonth() + 1,
    0,
  ).getDate()

  const userIds = await UserSettingsModel.distinct('userId', {
    'subscriptions.autoRenew': true,
  })

  const results: {
    userId: TTransaction['userId']
    processed: string
    errors: string[]
    notified: boolean
  }[] = []

  for (const userId of userIds) {
    const processed: string[] = []
    const errors: string[] = []
    let notified = false

    const [subscriptions, currency, userSettings] = await Promise.all([
      getCachedSubscriptionsData(userId),
      getCachedCurrencyData(userId),
      UserSettingsModel.findOne({ userId })
        .select('pushSubscriptions -_id')
        .lean<{ pushSubscriptions?: TPushSubscription[] }>(),
    ])
    const pushSubs = [
      ...new Map(
        (userSettings?.pushSubscriptions ?? []).map((pushSub) => [
          pushSub.endpoint,
          pushSub,
        ]),
      ).values(),
    ]
    const eligibleSubs = subscriptions.filter((s) => {
      const renewDay = Number(s.renewDay)
      const effectiveRenewDay = Math.min(renewDay, lastDayOfMonth)

      return (
        s.autoRenew === true &&
        s.isPaused !== true &&
        effectiveRenewDay === todayDay
      )
    })

    for (const sub of eligibleSubs) {
      try {
        const formData = createFormData({
          category: sub.category,
          description: sub.description,
          amount: sub.amount,
          note: sub.note,
          isSubscription: true,
        })

        const created = await createTransactionForUser(
          userId,
          formData,
          `auto-renew:${sub._id}:${today.getFullYear()}-${today.getMonth() + 1}`,
        )

        if (created) processed.push(sub._id)
      } catch (err) {
        let msg = 'unknown error'
        if (err instanceof Error) {
          msg = err.message
        } else if (typeof err === 'string') {
          msg = err
        }

        errors.push(`sub ${sub._id}: ${msg}`)
      }
    }

    if (processed.length > 0) {
      if (pushSubs.length) {
        const processedSubs = eligibleSubs.filter((s) =>
          processed.includes(s._id),
        )

        for (const sub of processedSubs) {
          for (const pushSub of pushSubs) {
            try {
              await sendNotification(
                pushSub,
                JSON.stringify({
                  title: `Subscription Renewal`,
                  body: `${getEmojiFromCategory(sub.category)} ${sub.description} — ${sub.amount} ${currency.sign}`,
                  icon: '/icon.png',
                  url: ROUTE.SUBSCRIPTIONS,
                }),
              )
              notified = true
            } catch (err) {
              if (
                typeof err === 'object' &&
                err !== null &&
                'statusCode' in err &&
                (err.statusCode === 410 || err.statusCode === 404)
              ) {
                await UserSettingsModel.updateOne(
                  { userId },
                  {
                    $pull: {
                      pushSubscriptions: { endpoint: pushSub.endpoint },
                    },
                  },
                )
              } else {
                Sentry.captureException(err, { extra: { userId } })
              }
            }
          }
        }
      }
    }

    results.push({
      userId,
      processed: processed.length.toString(),
      errors,
      notified,
    })
  }

  return NextResponse.json({
    ok: true,
    date: new Date().toISOString(),
    results,
  })
}

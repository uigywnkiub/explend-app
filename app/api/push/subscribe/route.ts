import { type NextRequest, NextResponse } from 'next/server'

import { auth } from '@/auth'

import UserSettingsModel from '@/app/lib/models/user-settings.model'
import dbConnect from '@/app/lib/mongodb'

export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session?.user?.email) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const payload = await req.json()
  const endpoint =
    typeof payload?.endpoint === 'string' ? payload.endpoint.trim() : ''
  const p256dh = payload?.keys?.p256dh
  const authKey = payload?.keys?.auth
  let endpointUrl: URL

  try {
    endpointUrl = new URL(endpoint)
  } catch {
    return NextResponse.json({ error: 'Invalid subscription' }, { status: 400 })
  }

  if (
    endpointUrl.protocol !== 'https:' ||
    typeof p256dh !== 'string' ||
    typeof authKey !== 'string'
  ) {
    return NextResponse.json({ error: 'Invalid subscription' }, { status: 400 })
  }

  const subscription = {
    endpoint,
    expirationTime:
      typeof payload.expirationTime === 'number'
        ? payload.expirationTime
        : null,
    keys: { p256dh, auth: authKey },
  }

  await dbConnect()

  const userId = session.user.email
  await UserSettingsModel.updateMany(
    { userId: { $ne: userId }, 'pushSubscriptions.endpoint': endpoint },
    { $pull: { pushSubscriptions: { endpoint } } },
  )
  await UserSettingsModel.updateOne(
    { userId },
    { $pull: { pushSubscriptions: { endpoint } } },
  )
  await UserSettingsModel.updateOne(
    { userId },
    { $addToSet: { pushSubscriptions: subscription } },
    { upsert: true, setDefaultsOnInsert: false },
  )

  return NextResponse.json({ ok: true })
}

export async function DELETE(req: NextRequest) {
  const session = await auth()
  if (!session?.user?.email) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { endpoint } = await req.json()
  if (!endpoint) {
    return NextResponse.json({ error: 'Invalid endpoint' }, { status: 400 })
  }

  await dbConnect()

  await UserSettingsModel.updateOne(
    { userId: session.user.email },
    { $pull: { pushSubscriptions: { endpoint } } },
  )

  return NextResponse.json({ ok: true })
}

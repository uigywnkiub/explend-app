import { auth } from '@/auth'

import type { TUserId } from './types'

export async function requireAuthenticatedUserId(
  expectedUserId?: TUserId,
): Promise<NonNullable<TUserId>> {
  const userId = (await auth())?.user?.email
  if (!userId) throw new Error('You must be signed in.')
  if (arguments.length > 0 && expectedUserId !== userId) {
    throw new Error('You are not authorized to access this account.')
  }

  return userId
}

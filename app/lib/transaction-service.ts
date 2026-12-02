import { revalidatePath, revalidateTag } from 'next/cache'

import 'server-only'

import {
  DEFAULT_CATEGORY,
  DEFAULT_CATEGORY_EMOJI,
} from '@/config/constants/main'
import { ROUTE } from '@/config/constants/routes'

import TransactionModel from '@/app/lib/models/transaction.model'
import { parseCreateTransactionFormData } from '@/app/lib/schemas/transaction.schema'

import {
  getCachedUserCategoriesData,
  getUserTransactionsCacheTag,
} from './cached-queries'
import { capitalizeFirstLetter, getCategoryWithEmoji } from './helpers'
import dbConnect from './mongodb'
import type { TTransaction, TUserId } from './types'

export async function createTransactionForUser(
  userId: TUserId,
  formData: FormData,
  idempotencyKey?: string,
): Promise<boolean> {
  if (!userId) throw new Error('User ID is required to create a transaction.')

  const userCategories = await getCachedUserCategoriesData(userId)
  if (!userCategories.length) {
    throw new Error(
      'At least one category is required to create a transaction.',
    )
  }

  const formValues = parseCreateTransactionFormData(formData)
  const newTransaction: Omit<
    TTransaction,
    'createdAt' | 'updatedAt' | 'isEdited'
  > = {
    id: idempotencyKey ?? crypto.randomUUID(),
    userId,
    description: capitalizeFirstLetter(formValues.description).trim(),
    amount: formValues.amount,
    category:
      getCategoryWithEmoji(formValues.category, userCategories) ||
      (`${DEFAULT_CATEGORY_EMOJI} ${DEFAULT_CATEGORY}` as TTransaction['category']),
    isIncome: formValues.isIncome === 'true',
    isSubscription: formValues.isSubscription === 'true',
    isTest: formValues.isTest === 'true',
    balance: '0' as TTransaction['balance'],
    images: formValues.images,
  }
  const amount = parseFloat(newTransaction.amount)
  newTransaction.balance = (
    newTransaction.isIncome ? amount : -amount
  ).toString()

  const customDate = formValues.date ? new Date(formValues.date) : null
  const createPayload =
    customDate && !isNaN(customDate.getTime())
      ? { ...newTransaction, createdAt: customDate }
      : newTransaction

  await dbConnect()
  const session = await TransactionModel.startSession()
  try {
    session.startTransaction()
    await TransactionModel.create([createPayload], { session })
    await session.commitTransaction()
    revalidateTag(getUserTransactionsCacheTag(userId), { expire: 0 })
    revalidatePath(ROUTE.HOME)
  } catch (err) {
    await session.abortTransaction()
    if (
      idempotencyKey &&
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      err.code === 11000
    ) {
      return false
    }
    throw err
  } finally {
    session.endSession()
  }

  return true
}

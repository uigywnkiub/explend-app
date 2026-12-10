import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  addLimit,
  addSubscription,
  createTransaction,
  deleteTransaction,
  editTransactionById,
  setSubscriptionPaused,
} from '@/app/lib/actions'

vi.unmock('@/app/lib/actions')

const mocks = vi.hoisted(() => {
  const session = {
    startTransaction: vi.fn(),
    commitTransaction: vi.fn(),
    abortTransaction: vi.fn(),
    endSession: vi.fn(),
  }
  const findOneQuery = {
    select: vi.fn(),
    lean: vi.fn(),
  }

  return {
    requireAuthenticatedUserId: vi.fn(),
    createTransactionForUser: vi.fn(),
    dbConnect: vi.fn(),
    headers: vi.fn(),
    transactionModel: {
      startSession: vi.fn(),
      findOne: vi.fn(),
      updateOne: vi.fn(),
      deleteOne: vi.fn(),
      collection: { updateOne: vi.fn() },
    },
    settingsModel: { updateOne: vi.fn() },
    findOneQuery,
    session,
  }
})

vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}))
vi.mock('next/headers', () => ({
  cookies: vi.fn(),
  headers: mocks.headers,
}))
vi.mock('@sentry/nextjs', () => ({
  withServerActionInstrumentation: vi.fn(
    (_name: string, _options: unknown, callback: () => unknown) => callback(),
  ),
  captureException: vi.fn(),
}))
vi.mock('@auth/core/errors', () => ({ SignOutError: class SignOutError {} }))
vi.mock('resend', () => ({ Resend: class Resend {} }))
vi.mock('@/auth', () => ({ auth: vi.fn(), signOut: vi.fn() }))
vi.mock('@/app/lib/authenticated-user', () => ({
  requireAuthenticatedUserId: mocks.requireAuthenticatedUserId,
}))
vi.mock('@/app/lib/models/transaction.model', () => ({
  default: mocks.transactionModel,
}))
vi.mock('@/app/lib/models/user-settings.model', () => ({
  default: mocks.settingsModel,
}))
vi.mock('@/app/lib/mongodb', () => ({ default: mocks.dbConnect }))
vi.mock('@/app/lib/transaction-service', () => ({
  createTransactionForUser: mocks.createTransactionForUser,
}))
vi.mock('@/app/lib/cached-queries', () => ({
  getCachedAiFeaturesEnabledData: vi.fn(),
  getCachedBalanceCardData: vi.fn(),
  getCachedBalanceData: vi.fn(),
  getCachedCategoryLimitsData: vi.fn(),
  getCachedChartTransactionsData: vi.fn(),
  getCachedCountDocumentsData: vi.fn(),
  getCachedCurrencyData: vi.fn(),
  getCachedForecastMonthsBackData: vi.fn(),
  getCachedMonthlyReportTransactionsData: vi.fn(),
  getCachedRecentTransactionsForLimitsData: vi.fn(),
  getCachedSalaryDayData: vi.fn(),
  getCachedSubscriptionsData: vi.fn(),
  getCachedSubscriptionTransactionsData: vi.fn(),
  getCachedTableTransactionsData: vi.fn(),
  getCachedTransactionLimitData: vi.fn(),
  getCachedTransactionsData: vi.fn(),
  getCachedTransactionsWithChangedCategoryIdsData: vi.fn(),
  getCachedUserCategoriesData: vi.fn(),
  getUserSettingsCacheTag: vi.fn(),
  getUserTransactionsCacheTag: vi.fn(),
}))
vi.mock('@/app/lib/data', () => ({
  parseMonobankCsv: vi.fn(),
  parsePrivat24Xlsx: vi.fn(),
}))
vi.mock('@/app/lib/helpers', () => ({
  getCategoryItemNames: vi.fn(),
  resolveImportedCategory: vi.fn(),
}))
vi.mock('@/app/lib/ai', () => ({
  CompletionAIModel: {},
  ExpenseTipsAIModel: {},
  TextAIModel: {},
  UploadReceiptAIModel: {},
}))

const userId = 'owner@example.com'

describe('financial server actions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.requireAuthenticatedUserId.mockResolvedValue(userId)
    mocks.createTransactionForUser.mockResolvedValue(true)
    mocks.dbConnect.mockResolvedValue(undefined)
    mocks.headers.mockResolvedValue(new Headers())
    mocks.transactionModel.startSession.mockResolvedValue(mocks.session)
    mocks.transactionModel.findOne.mockReturnValue(mocks.findOneQuery)
    mocks.findOneQuery.select.mockReturnValue(mocks.findOneQuery)
    mocks.findOneQuery.lean.mockResolvedValue({ userId })
    mocks.transactionModel.updateOne.mockResolvedValue({ modifiedCount: 1 })
    mocks.transactionModel.deleteOne.mockResolvedValue({ deletedCount: 1 })
    mocks.settingsModel.updateOne.mockResolvedValue({ modifiedCount: 1 })
  })

  it('creates a transaction for the authenticated user', async () => {
    const formData = new FormData()

    await createTransaction(userId, formData)

    expect(mocks.requireAuthenticatedUserId).toHaveBeenCalledWith(userId)
    expect(mocks.createTransactionForUser).toHaveBeenCalledWith(
      userId,
      formData,
    )
  })

  it('does not create a transaction for another user', async () => {
    mocks.requireAuthenticatedUserId.mockRejectedValue(
      new Error('You are not authorized to access this account.'),
    )

    await expect(
      createTransaction('other@example.com', new FormData()),
    ).rejects.toThrow('You are not authorized to access this account.')
    expect(mocks.createTransactionForUser).not.toHaveBeenCalled()
  })

  it('edits a transaction only through a query scoped to the authenticated user', async () => {
    await editTransactionById('tx-1', { amount: ' 25 ', isIncome: false })

    expect(mocks.transactionModel.findOne).toHaveBeenCalledWith({
      id: 'tx-1',
      userId,
    })
    expect(mocks.transactionModel.updateOne).toHaveBeenCalledWith(
      { id: 'tx-1', userId },
      { amount: '25', balance: '-25', isIncome: false },
      { session: mocks.session },
    )
    expect(mocks.session.commitTransaction).toHaveBeenCalledOnce()
  })

  it('does not edit a transaction that does not belong to the authenticated user', async () => {
    mocks.findOneQuery.lean.mockResolvedValue(null)

    await expect(
      editTransactionById('tx-foreign', { description: 'changed' }),
    ).rejects.toThrow('Transaction not found.')
    expect(mocks.transactionModel.updateOne).not.toHaveBeenCalled()
    expect(mocks.session.abortTransaction).toHaveBeenCalledOnce()
  })

  it('deletes only a transaction owned by the authenticated user', async () => {
    await deleteTransaction('tx-1')

    expect(mocks.transactionModel.deleteOne).toHaveBeenCalledWith({
      id: 'tx-1',
      userId,
    })
  })

  it('stores category limits under the authenticated user', async () => {
    const categoryLimits = [{ categoryName: '🍽️ Food', limitAmount: '500' }]

    await addLimit(userId, categoryLimits)

    expect(mocks.settingsModel.updateOne).toHaveBeenCalledWith(
      { userId },
      { $set: { categoryLimits } },
      { upsert: true, setDefaultsOnInsert: false },
    )
  })

  it('rejects invalid subscription renewal days before writing', async () => {
    await expect(
      addSubscription(userId, [
        {
          category: 'Bills',
          description: 'Internet',
          amount: '20',
          autoRenew: true,
          renewDay: 32,
        },
      ]),
    ).rejects.toThrow('Renewal day must be between 1 and 31.')
    expect(mocks.settingsModel.updateOne).not.toHaveBeenCalled()
  })

  it('pauses a subscription for the authenticated user', async () => {
    await setSubscriptionPaused(userId, 'subscription-1', true)

    expect(mocks.settingsModel.updateOne).toHaveBeenCalledWith(
      { userId, 'subscriptions._id': 'subscription-1' },
      {
        $set: {
          'subscriptions.$.isPaused': true,
          'subscriptions.$.pausedAt': expect.any(String),
        },
      },
    )
    expect(
      mocks.settingsModel.updateOne.mock.calls[0][1].$set[
        'subscriptions.$.pausedAt'
      ],
    ).not.toBe('')
  })
})

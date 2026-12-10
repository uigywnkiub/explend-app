import { describe, expect, it } from 'vitest'

import { matchesTransactionSearch } from '@/app/lib/helpers'
import type { TTransaction } from '@/app/lib/types'

const transaction: TTransaction = {
  id: 'tx-1',
  userId: 'user@example.com',
  category: '🍽️ Food',
  description: 'Lunch at Cafe',
  amount: '125.50',
  balance: '-125.50',
  isIncome: false,
  isEdited: false,
  isSubscription: false,
  isTest: false,
  images: [],
  createdAt: new Date(2025, 2, 5, 12),
  updatedAt: new Date(2025, 2, 5, 12),
}

describe('matchesTransactionSearch', () => {
  it('matches description, amount, and category without case sensitivity', () => {
    expect(matchesTransactionSearch(transaction, '  CAFE ')).toBe(true)
    expect(matchesTransactionSearch(transaction, '125.50')).toBe(true)
    expect(matchesTransactionSearch(transaction, 'food')).toBe(true)
  })

  it.each([
    ['>100', true],
    ['>=125.50', true],
    ['<200', true],
    ['<=125.50', true],
    ['>100<200', true],
    ['>125.50', false],
    ['<125', false],
    ['>200<100', false],
  ])('evaluates amount query %s', (query, expected) => {
    expect(matchesTransactionSearch(transaction, query)).toBe(expected)
  })

  it('returns false when the query matches no transaction field', () => {
    expect(matchesTransactionSearch(transaction, 'rent')).toBe(false)
  })
})

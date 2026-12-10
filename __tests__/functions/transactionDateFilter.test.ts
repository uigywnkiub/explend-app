import { describe, expect, it } from 'vitest'

import { filterTransactionsByDateRange } from '@/app/lib/data'

describe('filterTransactionsByDateRange', () => {
  const start = new Date(2025, 2, 10)
  const end = new Date(2025, 2, 12)

  it('includes both boundary dates through the end of the final day', () => {
    const transactions = [
      { id: 'before', createdAt: new Date(2025, 2, 9, 23, 59, 59) },
      { id: 'start', createdAt: new Date(2025, 2, 10) },
      { id: 'middle', createdAt: new Date(2025, 2, 11, 14) },
      { id: 'end', createdAt: new Date(2025, 2, 12, 23, 59, 59, 999) },
      { id: 'after', createdAt: new Date(2025, 2, 13) },
    ]

    expect(
      filterTransactionsByDateRange(transactions, start, end).map((t) => t.id),
    ).toEqual(['start', 'middle', 'end'])
  })

  it('returns an empty array when no transaction is in range', () => {
    expect(
      filterTransactionsByDateRange(
        [{ createdAt: new Date(2025, 2, 9) }],
        start,
        end,
      ),
    ).toEqual([])
  })
})

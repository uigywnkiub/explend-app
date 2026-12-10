import { describe, expect, it } from 'vitest'

import { getExceededCategoryLimits } from '@/app/lib/data'

describe('getExceededCategoryLimits', () => {
  it('returns only categories whose spending is strictly above the limit', () => {
    expect(
      getExceededCategoryLimits({ Food: 120, Transport: 100, Bills: 0 }, [
        { categoryName: 'Food', limitAmount: '100' },
        { categoryName: 'Transport', limitAmount: '100' },
        { categoryName: 'Bills', limitAmount: '50' },
      ]),
    ).toEqual([
      { categoryName: 'Food', amount: 120, limit: 100, difference: 20 },
    ])
  })

  it('normalizes formatted currency limits before comparing', () => {
    const exceeded = getExceededCategoryLimits({ Food: 1234.51 }, [
      { categoryName: 'Food', limitAmount: '1 234,50' },
    ])

    expect(exceeded).toHaveLength(1)
    expect(exceeded[0]).toMatchObject({
      categoryName: 'Food',
      amount: 1234.51,
      limit: 1234.5,
    })
    expect(exceeded[0].difference).toBeCloseTo(0.01)
  })
})

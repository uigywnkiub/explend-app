import { describe, expect, it } from 'vitest'

import { getEligibleSubscriptionsForDate } from '@/app/lib/data'

describe('getEligibleSubscriptionsForDate', () => {
  it('selects due auto-renewing subscriptions and skips paused ones', () => {
    const subscriptions = [
      {
        _id: 'due',
        category: 'Bills',
        description: 'Internet',
        amount: '20',
        autoRenew: true,
        renewDay: 12,
      },
      {
        _id: 'paused',
        category: 'Bills',
        description: 'Phone',
        amount: '10',
        autoRenew: true,
        renewDay: 12,
        isPaused: true,
      },
      {
        _id: 'manual',
        category: 'Bills',
        description: 'Power',
        amount: '30',
        autoRenew: false,
        renewDay: 12,
      },
      {
        _id: 'later',
        category: 'Bills',
        description: 'Water',
        amount: '15',
        autoRenew: true,
        renewDay: 13,
      },
    ]

    expect(
      getEligibleSubscriptionsForDate(subscriptions, new Date(2025, 2, 12)).map(
        ({ _id }) => _id,
      ),
    ).toEqual(['due'])
  })

  it('clamps renewal days to the last day of shorter months', () => {
    const subscription = {
      _id: 'monthly',
      category: 'Bills',
      description: 'Internet',
      amount: '20',
      autoRenew: true,
      renewDay: 31,
    }

    expect(
      getEligibleSubscriptionsForDate([subscription], new Date(2025, 1, 28)),
    ).toEqual([subscription])
    expect(
      getEligibleSubscriptionsForDate([subscription], new Date(2025, 1, 27)),
    ).toEqual([])
  })
})

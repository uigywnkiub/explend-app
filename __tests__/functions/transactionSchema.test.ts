import { describe, expect, it } from 'vitest'

import {
  createTransactionSchema,
  parseCreateTransactionFormData,
} from '@/app/lib/schemas/transaction.schema'

const validTransaction = {
  description: '  lunch  ',
  amount: ' 1 234,50 ',
}

describe('createTransactionSchema', () => {
  it('trims the description, normalizes the amount, and applies defaults', () => {
    expect(createTransactionSchema.parse(validTransaction)).toMatchObject({
      description: 'lunch',
      amount: '1234.50',
      isIncome: 'false',
      isSubscription: 'false',
      isTest: 'false',
      images: [],
    })
  })

  it.each(['', '0', '-4', '1.2.3', 'abc'])(
    'rejects invalid amount %j',
    (amount) => {
      expect(() =>
        createTransactionSchema.parse({ ...validTransaction, amount }),
      ).toThrow()
    },
  )

  it('rejects a blank description and invalid date', () => {
    expect(() =>
      createTransactionSchema.parse({ ...validTransaction, description: '  ' }),
    ).toThrow('Description is required.')
    expect(() =>
      createTransactionSchema.parse({
        ...validTransaction,
        date: 'not-a-date',
      }),
    ).toThrow('Date must be valid.')
  })
})

describe('parseCreateTransactionFormData', () => {
  it('parses optional values and a JSON image list from FormData', () => {
    const formData = new FormData()
    formData.set('description', 'coffee')
    formData.set('amount', '4,25')
    formData.set('isIncome', 'true')
    formData.set('images', '["https://example.com/receipt.jpg"]')

    expect(parseCreateTransactionFormData(formData)).toMatchObject({
      description: 'coffee',
      amount: '4.25',
      isIncome: 'true',
      images: ['https://example.com/receipt.jpg'],
    })
  })

  it('rejects malformed image JSON', () => {
    const formData = new FormData()
    formData.set('description', 'coffee')
    formData.set('amount', '4')
    formData.set('images', '{bad json')

    expect(() => parseCreateTransactionFormData(formData)).toThrow(
      'Images must be valid JSON.',
    )
  })
})

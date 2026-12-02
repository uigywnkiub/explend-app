'use client'

import { PiMagnifyingGlass, PiMagnifyingGlassFill } from 'react-icons/pi'

import { Chip } from '@heroui/react'

import { DEFAULT_ICON_SIZE } from '@/config/constants/main'

import { getTransactionsTotals } from '@/app/lib/data'
import type { TCurrency, TTransaction } from '@/app/lib/types'

import AnimatedNumber from '../animated-number'
import { HoverableElement } from '../hoverables'
import InfoText from '../info-text'

type TProps = {
  currency: TCurrency
  searchedTransactionsByQuery: TTransaction[]
}

export default function SearchedTransactions({
  currency,
  searchedTransactionsByQuery,
}: TProps) {
  const { income, expense } = getTransactionsTotals(searchedTransactionsByQuery)
  const net = income - expense

  return (
    <section className='bg-content1 rounded-medium mx-auto mt-5 max-w-3xl p-3 shadow-xs'>
      <div className='flex flex-col gap-2 text-sm sm:flex-row sm:items-center sm:justify-between'>
        <div className='flex items-center justify-center gap-2 sm:justify-start'>
          <HoverableElement
            uKey='searched-totals-search'
            element={<PiMagnifyingGlass size={DEFAULT_ICON_SIZE} />}
            hoveredElement={<PiMagnifyingGlassFill size={DEFAULT_ICON_SIZE} />}
            withShift={false}
          />
          <h2 className='font-semibold'>Searched Totals</h2>
        </div>
        <div className='flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:gap-6'>
          <div className='flex items-center justify-between gap-2 sm:justify-start'>
            <InfoText isSm withAsterisk={false} text='Income:' />
            <Chip color='success' size='sm' variant='flat'>
              <AnimatedNumber value={income} /> {currency.sign}
            </Chip>
          </div>
          <div className='flex items-center justify-between gap-2 sm:justify-start'>
            <InfoText isSm withAsterisk={false} text='Expense:' />
            <Chip color='danger' size='sm' variant='flat'>
              <AnimatedNumber value={expense} /> {currency.sign}
            </Chip>
          </div>
          <div className='flex items-center justify-between gap-2 sm:justify-start'>
            <InfoText isSm withAsterisk={false} text='Net:' />
            <Chip
              color={net >= 0 ? 'success' : 'danger'}
              size='sm'
              variant='flat'
            >
              {net >= 0 ? '+ ' : ''}
              <AnimatedNumber value={net} isFormattedBalance /> {currency.sign}
            </Chip>
          </div>
        </div>
      </div>
    </section>
  )
}

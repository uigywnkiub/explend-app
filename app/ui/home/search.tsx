'use client'

import { useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { PiMagnifyingGlass, PiMagnifyingGlassFill } from 'react-icons/pi'
import { useDebounce } from 'react-use'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'

import { Accordion, AccordionItem, Button, Input } from '@heroui/react'
import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  startOfDay,
  startOfMonth,
  startOfWeek,
  startOfYear,
  subMonths,
} from 'date-fns'
import { haptic } from 'ios-haptics'

import { DEFAULT_ICON_SIZE } from '@/config/constants/main'
import {
  DEFAULT_PAGINATION_PAGE_NUMBER,
  SEARCH_PARAM,
} from '@/config/constants/navigation'

import { HoverableElement } from '../hoverables'
import InfoText from '../info-text'

const ACCORDION_ITEM_KEY = 'Search'
const QUICK_FILTER_ITEM_KEY = 'Date filters'
const QUICK_PERIODS = [
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'This week' },
  { key: 'month', label: 'This month' },
  { key: 'last-month', label: 'Last month' },
  { key: 'year', label: 'This year' },
  { key: 'all', label: 'All time' },
] as const
type TQuickPeriod = (typeof QUICK_PERIODS)[number]['key']

type TProps = {
  hasSearchedTransactionsByQuery: boolean
}

export default function Search({ hasSearchedTransactionsByQuery }: TProps) {
  const searchParams = useSearchParams()
  const currentQuery = searchParams.get(SEARCH_PARAM.QUERY)?.toString() || ''
  const currentPeriod = searchParams.get(SEARCH_PARAM.PERIOD) || ''
  const pathname = usePathname()
  const router = useRouter()
  const [searchTerm, setSearchTerm] = useState(currentQuery)
  const [isExpanded, setIsExpanded] = useState(Boolean(searchTerm))
  const [isDateFiltersExpanded, setIsDateFiltersExpanded] = useState(
    Boolean(currentPeriod),
  )
  const isInitialRender = useRef(true)
  const isInitialExpanded = useRef(Boolean(searchTerm))
  const isSearchPending = searchTerm.trim() !== currentQuery

  const onSearchChange = (term: string) => {
    const params = new URLSearchParams(searchParams)
    params.set(SEARCH_PARAM.PAGE, DEFAULT_PAGINATION_PAGE_NUMBER)
    if (term) {
      params.set(SEARCH_PARAM.QUERY, term)
    } else {
      params.delete(SEARCH_PARAM.QUERY)
    }
    router.replace(`${pathname}?${params.toString()}`)
  }

  const onPeriodSelect = (period: TQuickPeriod) => {
    haptic()
    const params = new URLSearchParams(searchParams)
    params.set(SEARCH_PARAM.PAGE, DEFAULT_PAGINATION_PAGE_NUMBER)

    if (period === 'all') {
      params.delete(SEARCH_PARAM.PERIOD)
      params.delete(SEARCH_PARAM.FROM)
      params.delete(SEARCH_PARAM.TO)
    } else {
      const now = new Date()
      let from: Date
      let to: Date

      switch (period) {
        case 'today':
          from = startOfDay(now)
          to = addDays(from, 1)
          break
        case 'week':
          from = startOfWeek(now, { weekStartsOn: 1 })
          to = addWeeks(from, 1)
          break
        case 'month':
          from = startOfMonth(now)
          to = addMonths(from, 1)
          break
        case 'last-month':
          to = startOfMonth(now)
          from = subMonths(to, 1)
          break
        case 'year':
          from = startOfYear(now)
          to = addYears(from, 1)
          break
      }

      params.set(SEARCH_PARAM.PERIOD, period)
      params.set(SEARCH_PARAM.FROM, from.toISOString())
      params.set(SEARCH_PARAM.TO, to.toISOString())
    }

    router.replace(`${pathname}?${params.toString()}`)
  }

  // Docs https://github.com/streamich/react-use/blob/master/docs/useDebounce.md
  const [isReady, cancel] = useDebounce(() => onSearchChange(searchTerm), 500, [
    searchTerm,
  ])

  const onExpandedChange = () => {
    haptic()
    setIsExpanded((prev) => {
      const newState = !prev
      if (newState) {
        isInitialExpanded.current = true
      }

      return newState
    })
  }

  const onDateFiltersExpandedChange = () => {
    haptic()
    setIsDateFiltersExpanded((prev) => !prev)
  }

  useEffect(() => {
    if (!isReady()) cancel()
  }, [cancel, isReady])

  useEffect(() => {
    // Skip the first render.
    if (isInitialRender.current) {
      isInitialRender.current = false

      return
    }

    if (isInitialExpanded.current) {
      if (hasSearchedTransactionsByQuery) {
        haptic.confirm()
        toast.success('Transactions found.')
      } else {
        haptic.error()
        toast.error('No transactions found.')
      }
    }
  }, [hasSearchedTransactionsByQuery])

  const accordionTitle = isExpanded
    ? `Hide ${ACCORDION_ITEM_KEY}`
    : `Show ${ACCORDION_ITEM_KEY}`

  return (
    <>
      <Accordion
        isCompact
        // hideIndicator
        onExpandedChange={onExpandedChange}
        defaultExpandedKeys={
          isInitialExpanded.current ? [ACCORDION_ITEM_KEY] : []
        }
        className='p-0'
      >
        <AccordionItem
          key={ACCORDION_ITEM_KEY}
          isCompact
          aria-label={accordionTitle}
          title={accordionTitle}
          classNames={{
            title: 'text-center cursor-pointer hover:opacity-hover ml-6',
          }}
        >
          <Input
            size='lg'
            color={
              !currentQuery || isSearchPending || hasSearchedTransactionsByQuery
                ? 'primary'
                : 'danger'
            }
            startContent={
              <Button isIconOnly className='bg-transparent'>
                <HoverableElement
                  uKey='camera'
                  element={<PiMagnifyingGlass size={DEFAULT_ICON_SIZE} />}
                  hoveredElement={
                    <PiMagnifyingGlassFill size={DEFAULT_ICON_SIZE} />
                  }
                  withShift={false}
                />
              </Button>
            }
            placeholder='Type search...'
            description={
              <InfoText
                text='You can search by date, description, category, or amount, including amount ranges using < or >.'
                withAsterisk={false}
              />
            }
            isClearable
            onClear={() => [onSearchChange(''), setSearchTerm('')]}
            onChange={(e) => setSearchTerm(e.target.value.trim())}
            defaultValue={searchTerm}
            classNames={{
              input: 'border-none focus:ring-0 placeholder:text-default-500',
              inputWrapper: 'h-16 md:h-20 my-2 px-3',
              description: 'text-left',
            }}
          />
          <Accordion
            isCompact
            onExpandedChange={onDateFiltersExpandedChange}
            defaultExpandedKeys={currentPeriod ? [QUICK_FILTER_ITEM_KEY] : []}
            className='p-0'
          >
            <AccordionItem
              key={QUICK_FILTER_ITEM_KEY}
              isCompact
              aria-label='Toggle date filters'
              title={isDateFiltersExpanded ? 'Hide Filters' : 'Show Filters'}
              classNames={{
                title:
                  'text-center cursor-pointer hover:opacity-hover ml-6 text-sm',
              }}
            >
              <div
                className='flex flex-wrap justify-center gap-2 pb-2'
                role='group'
                aria-label='Quick date filters'
              >
                {QUICK_PERIODS.map(({ key, label }) => (
                  <Button
                    key={key}
                    size='sm'
                    variant={
                      currentPeriod === key || (key === 'all' && !currentPeriod)
                        ? 'solid'
                        : 'flat'
                    }
                    color={
                      currentPeriod === key || (key === 'all' && !currentPeriod)
                        ? 'primary'
                        : 'default'
                    }
                    onPress={() => onPeriodSelect(key)}
                  >
                    {label}
                  </Button>
                ))}
              </div>
            </AccordionItem>
          </Accordion>
        </AccordionItem>
      </Accordion>
    </>
  )
}

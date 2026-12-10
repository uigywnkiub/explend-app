import toast from 'react-hot-toast'

import MCC_CATEGORY_MAP from '@/public/data/mcc-category-map.json'
import config from '@/tailwind.config'
import { CalendarDate } from '@internationalized/date'
import { type ClassValue, clsx } from 'clsx'
import {
  format,
  getDate,
  getMonth,
  getYear,
  isToday,
  isYesterday,
} from 'date-fns'
import { formatInTimeZone } from 'date-fns-tz'
import emojiRegex from 'emoji-regex'
import { extendTailwindMerge } from 'tailwind-merge'
import defaultTheme from 'tailwindcss/defaultTheme'

import { CURRENCY_CODE } from '@/config/constants/currencies'
import { LOCAL_STORAGE_KEY } from '@/config/constants/local-storage'
import {
  AI_NAME,
  DEFAULT_CATEGORY,
  DEFAULT_CATEGORY_EMOJI,
  DEFAULT_LANG,
  DEFAULT_TIME_ZONE,
  HIDDEN_AMOUNT_SIGN,
} from '@/config/constants/main'
import {
  DEFAULT_PAGINATION_PAGE_NUMBER,
  SEARCH_PARAM,
} from '@/config/constants/navigation'
import {
  AI_RETRY_DELAY_REGEXP,
  TRANSACTION_AMOUNT_COMPARISON_REGEXP,
  TRANSACTION_AMOUNT_RANGE_REGEXP,
  WHITESPACE_REGEXP,
} from '@/config/constants/regexp'
import { ROUTE } from '@/config/constants/routes'

import { getCategoryItemNameAI } from './actions'
import type {
  TApproxCategory,
  TBankParsedRow,
  TBrowserName,
  TCategories,
  TCategoriesItem,
  TChartData,
  TExpenseReport,
  TGetTransactions,
  THTMLElement,
  TRawTransaction,
  TSubscriptions,
  TTransaction,
} from './types'

const customTwMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': Object.keys(config?.theme?.extend?.fontSize || '').map(
        (key) => `text-${key}`,
      ),
    },
  },
})
export const cn = (...args: ClassValue[]) => {
  return customTwMerge(clsx(args))
}

export const getBreakpointWidth = (
  breakpoint: keyof typeof defaultTheme.screens,
): string => {
  return `(min-width: ${defaultTheme.screens[breakpoint]})`
}

export const capitalizeFirstLetter = (str: string): string => {
  if (!str) return str

  return str.charAt(0).toUpperCase() + str.slice(1)
}

export const getEmojiFromCategory = (
  category: TTransaction['category'],
): TTransaction['category'] => {
  const regex = emojiRegex()
  const match = category.match(regex)

  return match ? match[0] : ''
}

export const getCategoryWithoutEmoji = (
  category: TTransaction['category'],
): TTransaction['category'] => {
  const regex = emojiRegex()

  // Replace the emoji(s) at the beginning of the category with an empty string.
  return category.replace(regex, '').trim()
}

export const getCategoryMedalByAmount = (
  chartData: TChartData[],
  category: TTransaction['category'],
) => {
  const rankedCategories = [...chartData].sort((a, b) => b.expense - a.expense)

  const categoryRank = rankedCategories.findIndex(
    (item) => item.category === category,
  )

  if (categoryRank === 0) return '🥇'
  if (categoryRank === 1) return '🥈'
  if (categoryRank === 2) return '🥉'

  return ''
}

export const getCategoryWithEmoji = (
  category: FormDataEntryValue | null | undefined,
  categories: TCategories[],
): TTransaction['category'] => {
  if (!category || typeof category !== 'string') {
    return `${DEFAULT_CATEGORY_EMOJI} ${DEFAULT_CATEGORY}`
  }
  for (const { items } of categories) {
    const foundCategory = items.find((item) => item.name === category)
    if (foundCategory) {
      return `${foundCategory.emoji} ${category}`
    }
  }

  return category
}

export const toLowerCase = (str: string) => str.toLowerCase()
export const toUpperCase = (str: string) => str.toUpperCase()

export const getSlicedCurrencyCode = (code: CURRENCY_CODE): string => {
  return toLowerCase(code).slice(0, 2)
}

export const formatDate = (dateStr: Date, withoutDay: boolean = false) => {
  const date = new Date(dateStr)
  const currYear = new Date().getFullYear()
  const dateYear = date.getFullYear()

  if (isToday(date)) return 'Today'
  if (isYesterday(date)) return 'Yesterday'
  if (dateYear !== currYear) {
    return withoutDay
      ? format(date, 'MMMM d, yyyy')
      : format(date, 'EEEE, MMMM d, yyyy')
  }

  return withoutDay ? format(date, 'MMMM d') : format(date, 'EEEE, MMMM d')
}

export const matchesTransactionSearch = (
  transaction: TTransaction,
  query: string,
) => {
  const normalizedQuery = query.trim()
  const queryLower = toLowerCase(normalizedQuery)

  // Matches one or more chained comparisons, e.g. ">1000", "<5000", ">1000<5000", ">=1000<=5000".
  if (TRANSACTION_AMOUNT_RANGE_REGEXP.test(normalizedQuery)) {
    const comparisons = [
      ...normalizedQuery.matchAll(TRANSACTION_AMOUNT_COMPARISON_REGEXP),
    ]
    const amount = Number(transaction.amount)

    return comparisons.every(([, operator, amountString]) => {
      const comparisonAmount = parseFloat(amountString)

      switch (operator) {
        case '>':
          return amount > comparisonAmount
        case '>=':
          return amount >= comparisonAmount
        case '<':
          return amount < comparisonAmount
        case '<=':
          return amount <= comparisonAmount
        default:
          return true
      }
    })
  }

  return (
    toLowerCase(transaction.description).includes(queryLower) ||
    toLowerCase(transaction.amount).includes(queryLower) ||
    toLowerCase(getCategoryWithoutEmoji(transaction.category)).includes(
      queryLower,
    ) ||
    toLowerCase(formatDate(transaction.createdAt)).includes(queryLower)
  )
}

export const formatTime = (dateStr: Date): string => {
  const userTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const date = new Date(dateStr)
  const formatStr = userTimeZone.includes('America') ? 'hh:mm a' : 'HH:mm'

  return formatInTimeZone(date, userTimeZone || DEFAULT_TIME_ZONE, formatStr)
}

export const convertToNumber = (value: string | number): number => {
  if (typeof value === 'string') {
    // Remove any whitespace characters from the string and convert to number.
    return Number(value.replace(WHITESPACE_REGEXP, ''))
  }

  return value
}

export const safeConvertToNumber = (
  value: string | number,
  defaultValue = DEFAULT_PAGINATION_PAGE_NUMBER,
) => {
  const num = convertToNumber(value)
  if (Number.isNaN(num) || num <= 0) {
    return defaultValue
  }

  return num
}

export const isLocalStorageAvailable = (): boolean => {
  return typeof window !== 'undefined' && typeof localStorage !== 'undefined'
}

export const getBooleanFromLocalStorage = (
  key: string,
): boolean | undefined => {
  if (!isLocalStorageAvailable()) return

  return localStorage.getItem(key) === 'true'
}

export const toggleBooleanInLocalStorage = (key: string) => {
  if (!isLocalStorageAvailable()) return

  localStorage.setItem(key, (!getBooleanFromLocalStorage(key)).toString())
}

export const setInLocalStorage = (key: string, value: string) => {
  if (!isLocalStorageAvailable()) return

  localStorage.setItem(key, value)
}

export const getFromLocalStorage = (key: string): string | null => {
  if (!isLocalStorageAvailable()) return null

  return localStorage.getItem(key)
}

export const removeFromLocalStorage = (key: string) => {
  if (!isLocalStorageAvailable()) return

  localStorage.removeItem(key)
}

export const getFormattedCurrency = (
  value: number | string,
  isAmountHidden: boolean = getBooleanFromLocalStorage(
    LOCAL_STORAGE_KEY.IS_AMOUNT_HIDDEN,
  ) || false,
) => {
  const numericValue = convertToNumber(value)
  if (isAmountHidden)
    return HIDDEN_AMOUNT_SIGN.repeat(numericValue.toString().length)

  const formattedNumber = new Intl.NumberFormat('de-DE').format(numericValue)

  return formattedNumber.replace(/\./g, ' ')
}

export const getFormattedBalance = (balance: TTransaction['balance']) => {
  const formattedCurrency = getFormattedCurrency(balance)

  return Number(balance) < 0
    ? `- ${formattedCurrency.slice(1)}`
    : formattedCurrency
}

export const formatAmount = (value: string): string => {
  const rawAmount = value
    ?.replace(WHITESPACE_REGEXP, '')
    ?.replace(',', '.')
    ?.replace(/^0+/, '')

  return rawAmount
}

export const AMOUNT_LENGTH = 6
export const getFormattedAmountState = (
  e: React.ChangeEvent<HTMLInputElement>,
  setAmount: (value: React.SetStateAction<string>) => void,
) => {
  const rawAmount = formatAmount(e.target.value)
  if (!isNaN(Number(rawAmount)) && rawAmount.length <= AMOUNT_LENGTH) {
    setAmount(getFormattedCurrency(rawAmount, false))
  }
}

export const calculateEntryRange = (
  page: number | string,
  limit: number | string,
  totalEntries: TGetTransactions['totalEntries'],
) => {
  const parsedPage = convertToNumber(page)
  const parsedLimit = convertToNumber(limit)
  const parsedTotalEntries = convertToNumber(totalEntries)
  const startEntry = (parsedPage - 1) * parsedLimit + 1
  const endEntry = Math.min(parsedPage * parsedLimit, parsedTotalEntries)

  return { startEntry, endEntry }
}

export const copyToClipboard = async (
  successTitle: string,
  errorTitle: string,
  ref?: React.RefObject<THTMLElement | null>,
  text?: string,
): Promise<void> => {
  const content = text || ref?.current?.textContent || ''

  if (!content) {
    toast.error(errorTitle)

    return
  }

  try {
    await navigator.clipboard.writeText(content)
    toast.success(successTitle)
  } catch {
    toast.error(errorTitle)
  }
}

export const toCalendarDate = (date: Date) => {
  return new CalendarDate(getYear(date), getMonth(date) + 1, getDate(date))
}

export type TDayPeriod = 'morning' | 'noon' | 'sunset' | 'twilight' | 'night'

export const getDayPeriod = (timeZoneIANA: string): TDayPeriod => {
  const currentHour = formatInTimeZone(new Date(), timeZoneIANA, 'HH')
  const parsedHour = parseInt(currentHour, 10)

  if (parsedHour >= 5 && parsedHour < 11) {
    return 'morning'
  } else if (parsedHour >= 11 && parsedHour < 16) {
    return 'noon'
  } else if (parsedHour >= 16 && parsedHour < 19) {
    return 'sunset'
  } else if (parsedHour >= 19 && parsedHour < 21) {
    return 'twilight'
  } else {
    return 'night'
  }
}

export const getGreeting = (timeZoneIANA: string): string => {
  const dayPeriod = getDayPeriod(timeZoneIANA)

  if (dayPeriod === 'morning') {
    return 'Good morning'
  } else if (dayPeriod === 'noon') {
    return 'Good afternoon'
  } else if (dayPeriod === 'sunset' || dayPeriod === 'twilight') {
    return 'Good evening'
  } else {
    return 'Good night'
  }
}

const deepEqual = <T>(obj1: T, obj2: T): boolean => {
  if (obj1 === obj2) return true // If both values are strictly equal, they are deeply equal.

  if (
    typeof obj1 !== 'object' ||
    obj1 === null ||
    typeof obj2 !== 'object' ||
    obj2 === null
  ) {
    return false // If either value is not an object or is null, they are not deeply equal.
  }

  const keys1 = Object.keys(obj1 as object)
  const keys2 = Object.keys(obj2 as object)

  if (keys1.length !== keys2.length) {
    return false // If the objects have different numbers of keys, they are not deeply equal.
  }

  for (const key of keys1) {
    if (
      !keys2.includes(key) ||
      !deepEqual(
        (obj1 as Record<string, unknown>)[key],
        (obj2 as Record<string, unknown>)[key],
      )
    ) {
      return false // If the keys or their values are not deeply equal, return false.
    }
  }

  return true // If all keys and values are deeply equal, return true.
}
export const deepCompareArrays = <T>(arr1: T[], arr2: T[]): boolean => {
  if (arr1.length !== arr2.length) {
    return false // If the arrays have different lengths, they are not identical.
  }

  for (let i = 0; i < arr1.length; i++) {
    if (!deepEqual(arr1[i], arr2[i])) {
      return false // If any elements are not deeply equal, the arrays are not identical.
    }
  }

  return true // If all elements are deeply equal, the arrays are identical.
}

export const pluralize = (
  count: number,
  singular: string,
  plural: string,
): string => {
  const pluralRules = new Intl.PluralRules(DEFAULT_LANG)
  const pluralCategory = pluralRules.select(count)

  return pluralCategory === 'one' || pluralCategory === 'zero' || count === 0
    ? singular
    : plural
}

export const getBrowserName = (userAgent: string | null): TBrowserName => {
  if (!userAgent) return 'Unknown'

  if (/Edg/.test(userAgent)) {
    return 'Edge'
  } else if (/OPR/.test(userAgent) || /Opera/.test(userAgent)) {
    return 'Opera'
  } else if (/Firefox/.test(userAgent)) {
    return 'Firefox'
  } else if (/Chrome/.test(userAgent) && !/Edg/.test(userAgent)) {
    return 'Chrome'
  } else if (/Safari/.test(userAgent) && !/Chrome/.test(userAgent)) {
    return 'Safari'
  } else {
    return 'Unknown'
  }
}

export const getCategoryItemNames = (categories: TCategories[]) => {
  if (!categories) return []

  return categories
    .flatMap((subject) => subject.items.map((item) => item.name))
    .filter(Boolean) // Remove empty strings.
}

export const findApproxCategoryByValue = (
  value: string,
  categories: TCategories[],
): TApproxCategory | null => {
  if (!value || !categories) return null

  const countCategoryItems = categories.flatMap(
    (subject) => subject.items,
  ).length
  const compareCharactersUntil = Math.round(countCategoryItems * 0.1)
  const searchValue = toLowerCase(value.slice(0, compareCharactersUntil))
  const rawSearchValue = toLowerCase(value)

  for (const category of categories) {
    for (let idx = 0; idx < category.items.length; idx++) {
      const item = category.items[idx]
      const itemName = toLowerCase(item.name)

      if (
        rawSearchValue.includes(itemName) ||
        itemName.startsWith(searchValue)
      ) {
        return {
          subject: category.subject,
          item,
          itemIndex: idx,
        }
      }
    }
  }

  return null
}

// A function that returns user's locale as an IETF language tag, based on all available sources.
// export const userLocale = getUserLocale({
//   fallbackLocale: DEFAULT_LANG,
// })
export const userLocale = DEFAULT_LANG

export const getExpenseCategories = (
  categoriesData: TExpenseReport[],
  isGetTheFirstThree = true,
) => {
  return isGetTheFirstThree
    ? categoriesData.slice(0, 3).map((c) => c.category)
    : categoriesData.map((c) => c.category)
}

export const createSearchHrefWithKeyword = (keyword: string): string => {
  return `${ROUTE.HOME}?${SEARCH_PARAM.PAGE}=${DEFAULT_PAGINATION_PAGE_NUMBER}&${SEARCH_PARAM.QUERY}=${encodeURIComponent(keyword)}`
}

export const isValidArrayWithKeys = (
  data: unknown,
  requiredKeys: string[],
): boolean => {
  // Check if it's an array.
  if (!Array.isArray(data)) return false
  // Check if it's not empty.
  if (data.length === 0) return false

  // Validate each object in the array.
  return data.every((item) => {
    if (typeof item !== 'object' || !item) return false

    // Ensure all required keys are present and their values are strings.
    return requiredKeys.every(
      (key) => key in item && typeof item[key] === 'string',
    )
  })
}

export const sortArrayByKeyByReferenceArray = <
  T extends object,
  U extends object,
>(
  arrToSort: T[],
  refArr: U[],
  key: keyof T & keyof U, // Ensure the key exists in both types.
): T[] => {
  // Create a map of key values to their index in refArr.
  const keyOrderMap = new Map(
    refArr.map((item, idx) => [String(item[key]), idx]),
  )

  return arrToSort.toSorted((a, b) => {
    const aKey = String(a[key])
    const bKey = String(b[key])
    const aIdx = keyOrderMap.get(aKey) ?? Number.MAX_SAFE_INTEGER
    const bIdx = keyOrderMap.get(bKey) ?? Number.MAX_SAFE_INTEGER

    return aIdx - bIdx
  })
}

export const formatObjectIdToString = (
  _id: NonNullable<TRawTransaction['_id']>,
) => {
  return _id.toString()
}

export const getCategoriesMap = (
  categories: TCategories[],
): Map<string, TCategoriesItem> => {
  return new Map(
    categories.flatMap((category) =>
      category.items.map((item) => [item.name, item]),
    ),
  )
}

export const getRandomValue = <T>(
  input: T[] | Iterable<T> | string | number | boolean,
): T | null => {
  // Check for falsy input
  if (!input) return null

  // Handle boolean case
  if (typeof input === 'boolean') {
    return (Math.random() < 0.5 ? true : false) as T // Cast to T
  }

  // Handle number case
  if (typeof input === 'number') {
    return Math.floor(Math.random() * input) as T // Cast to T
  }

  // Handle string case
  if (typeof input === 'string') {
    return input[Math.floor(Math.random() * input.length)] as T // Cast to T
  }

  // Handle iterable cases
  const array = Array.from(input) // Convert iterable to array
  if (array.length === 0) return null // Handle empty iterable

  return array[Math.floor(Math.random() * array.length)]
}

export const createFormData = (data: Record<string, unknown>): FormData => {
  const formData = new FormData()
  Object.entries(data).forEach(([key, value]) => {
    formData.append(key, String(value)) // Convert non-string values to strings.
  })

  return formData
}

export const omit = <T extends Record<string, unknown>, K extends keyof T>(
  obj: T,
  keys: K[],
): Omit<T, K> => {
  if (typeof obj !== 'object' || obj === null || Array.isArray(obj)) {
    throw new Error('omit function only accepts plain objects.')
  }

  return Object.fromEntries(
    Object.entries(obj).filter(([key]) => !keys.includes(key as K)),
  ) as Omit<T, K>
}

export const formatPercentage = (
  value: number,
  negativeWithSpace: boolean = false,
): string => {
  let formattedValue = value.toFixed(2).toString()

  if (formattedValue.endsWith('.00')) {
    formattedValue = formattedValue.slice(0, -3)
  }

  if (negativeWithSpace && value < 0) {
    formattedValue = `- ${formattedValue.slice(1)}`
  }

  return formattedValue
}

export const convertStrToArrayBySeparator = (
  str: FormDataEntryValue | null | undefined,
  separator: string | RegExp = ',',
): string[] => {
  if (!str || typeof str !== 'string') return []

  return str
    .split(separator)
    .map((s) => s.trim())
    .filter(Boolean)
}

export const filterStrArrayByRegExp = (
  arr: string[],
  regexp: RegExp,
): string[] => {
  if (!Array.isArray(arr) || arr.length === 0) return []

  return arr
    .map((e) => e.trim())
    .filter((e) => typeof e === 'string' && regexp.test(e))
}

export const uniqueArray = (arr: string[]): string[] => {
  if (!Array.isArray(arr)) return []

  return Array.from(new Set(arr.map((s) => s.trim())))
}

export const triggerDownloadJSON = (content: string, filename: string) => {
  const blob = new Blob([content], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export const readFileAsText = async (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (e) => resolve(e.target?.result as string)
    reader.onerror = () => reject(new Error('Failed to read file'))
    reader.readAsText(file)
  })
}

export async function resolveImportedCategory(
  userCategories: TCategories[],
  description: TBankParsedRow['description'],
  mcc?: TBankParsedRow['mcc'],
  isAiFeaturesEnabled = true,
): Promise<TTransaction['category']> {
  if (isAiFeaturesEnabled) {
    try {
      const aiCategory = await getCategoryItemNameAI(
        userCategories,
        description,
      )
      const categoryNames = getCategoryItemNames(userCategories)
      // If AI returned Unknown skip to MCC.
      if (
        aiCategory &&
        aiCategory !== DEFAULT_CATEGORY &&
        categoryNames.includes(aiCategory)
      ) {
        return getCategoryWithEmoji(aiCategory, userCategories)
      }
    } catch {
      // Fall back to the MCC mapping when AI is unavailable.
    }
  }

  // MCC (Merchant Category Code).
  if (mcc) {
    const mccCategory =
      MCC_CATEGORY_MAP[mcc as unknown as keyof typeof MCC_CATEGORY_MAP]
    if (mccCategory) {
      const matched = getCategoryWithEmoji(mccCategory, userCategories)
      if (matched) {
        return matched
      }
    }
  }

  return `${DEFAULT_CATEGORY_EMOJI} ${DEFAULT_CATEGORY}`
}

export const getOrdinal = (
  day: NonNullable<TSubscriptions['renewDay']>,
): string => {
  if (day === 1) return '1st'
  if (day === 2) return '2nd'
  if (day === 3) return '3rd'

  return `${day}th`
}

export const getAIErrorMessage = (
  err: unknown,
  fallbackMessage: string,
): string => {
  const errorMessage = err instanceof Error ? err.message : String(err)
  const statusCode =
    typeof err === 'object' && err !== null && 'status' in err
      ? err.status
      : undefined
  const isTemporarilyUnavailable =
    statusCode === 503 ||
    /\b503\b|service unavailable|high demand/i.test(errorMessage)
  const isRateLimited =
    errorMessage.includes('429') || errorMessage.includes('Too Many Requests')

  if (isTemporarilyUnavailable) {
    return `${AI_NAME.FULL} is temporarily overloaded.`
  }

  if (isRateLimited) {
    const retryMatch = errorMessage.match(AI_RETRY_DELAY_REGEXP)
    const retrySeconds = retryMatch
      ? Math.ceil(parseFloat(retryMatch[1]))
      : null

    return retrySeconds
      ? `${AI_NAME.FULL} is busy. Please try again in ${retrySeconds}s.`
      : `${AI_NAME.FULL} is busy right now, please try again shortly.`
  }

  return fallbackMessage
}

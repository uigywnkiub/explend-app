import DEFAULT_CATEGORIES from '@/public/data/default-categories.json'
import { getLocalTimeZone } from '@internationalized/date'
import { parse } from 'csv-parse/sync'
import {
  differenceInCalendarMonths,
  eachDayOfInterval,
  endOfDay,
  endOfMonth,
  endOfToday,
  endOfWeek,
  format,
  getDay,
  isWithinInterval,
  startOfMonth,
  startOfToday,
  startOfWeek,
  subMonths,
  subWeeks,
} from 'date-fns'
import ExcelJS from 'exceljs'

import { WHITESPACE_REGEXP } from '@/config/constants/regexp'

import {
  formatAmount,
  formatPercentage,
  getCategoryWithoutEmoji,
  toCalendarDate,
  toLowerCase,
} from './helpers'
import type {
  TBankParsedRow,
  TCategories,
  TCategoriesItem,
  TCategoryLimits,
  TChartData,
  TExpenseReport,
  TForecastData,
  TForecastReport,
  TImportTransactions,
  TIncomeReport,
  TMonobankCsvRow,
  TSubscriptions,
  TTransaction,
  TTransactionType,
  TUserSettings,
  TWeeklySpendData,
} from './types'

export const calculateTotalAmount = (
  transactions: Pick<TTransaction, 'amount'>[],
) => {
  return transactions.reduce(
    (total, { amount }) => total + parseFloat(amount),
    0,
  )
}

export const filterTransactions = (transactions: TTransaction[]) => ({
  income: transactions.filter((t) => t.isIncome),
  expense: transactions.filter((t) => !t.isIncome),
})

export const getTransactionsTotals = (transactions: TTransaction[]) => {
  const { income, expense } = filterTransactions(transactions)

  return {
    income: calculateTotalAmount(income),
    expense: calculateTotalAmount(expense),
  }
}

export const calculateChartData = (
  income: TTransaction[],
  expense: TTransaction[],
) => {
  const accumulateByCategory = (transactions: TTransaction[]) =>
    transactions.reduce((totals, t) => {
      totals.set(
        t.category,
        (totals.get(t.category) || 0) + parseFloat(t.amount),
      )

      return totals
    }, new Map<string, number>())

  const categoryIncomeTotals = accumulateByCategory(income)
  const categoryExpenseTotals = accumulateByCategory(expense)

  const allCategories = new Set([
    ...categoryIncomeTotals.keys(),
    ...categoryExpenseTotals.keys(),
  ])

  const chartData: TChartData[] = Array.from(allCategories).map((category) => {
    const expense = categoryExpenseTotals.get(category) || 0
    const income = categoryIncomeTotals.get(category) || 0

    return {
      category,
      income,
      expense,
    }
  })

  return chartData
}

export const calculateTotalsByCategory = (
  transactions: TTransaction[],
  categoryWithoutEmoji: boolean = false,
) => {
  return transactions.reduce(
    (totals, { category, amount }) => {
      const modifiedCategory = categoryWithoutEmoji
        ? getCategoryWithoutEmoji(category)
        : category
      totals[modifiedCategory] =
        (totals[modifiedCategory] || 0) + parseFloat(amount)

      return totals
    },
    {} as Record<string, number>,
  )
}

export function getExceededCategoryLimits(
  categoryTotals: Record<string, number>,
  limits: TCategoryLimits[],
) {
  return limits.flatMap(({ categoryName, limitAmount }) => {
    const amount = categoryTotals[categoryName] || 0
    const limit = parseFloat(formatAmount(limitAmount))

    return amount > limit
      ? [{ categoryName, amount, limit, difference: amount - limit }]
      : []
  })
}

export function getEligibleSubscriptionsForDate(
  subscriptions: TSubscriptions[],
  date: Date,
): TSubscriptions[] {
  const todayDay = date.getDate()
  const lastDayOfMonth = new Date(
    date.getFullYear(),
    date.getMonth() + 1,
    0,
  ).getDate()

  return subscriptions.filter((subscription) => {
    if (!subscription.autoRenew || subscription.isPaused) return false

    const renewDay = Number(subscription.renewDay)
    const effectiveRenewDay = Math.min(renewDay, lastDayOfMonth)

    return effectiveRenewDay === todayDay
  })
}

export const calculateMonthlyReportData = (
  income: TTransaction[],
  expense: TTransaction[],
) => {
  const totalIncome = calculateTotalAmount(income)
  const totalExpense = calculateTotalAmount(expense)

  const totalsByExpenseCategory = calculateTotalsByCategory(expense)
  const totalsByIncomeCategory = calculateTotalsByCategory(income)

  // Do raw sorting data first to improve performance in some cases.
  const sortedExpenseEntries = Object.entries(totalsByExpenseCategory).sort(
    ([, spentA], [, spentB]) => spentB - spentA,
  )
  const sortedIncomeEntries = Object.entries(totalsByIncomeCategory).sort(
    ([, earnedA], [, earnedB]) => earnedB - earnedA,
  )

  const expenseReportData: TExpenseReport[] = sortedExpenseEntries.map(
    ([category, spent]) => {
      const percentage = formatPercentage((spent / totalExpense) * 100)

      return { category, spent, percentage }
    },
  )
  const incomeReportData: TIncomeReport[] = sortedIncomeEntries.map(
    ([category, earned]) => {
      const percentage = formatPercentage((earned / totalIncome) * 100)

      return { category, earned, percentage }
    },
  )

  return { totalIncome, totalExpense, expenseReportData, incomeReportData }
}

export const filterTransactionsByDateRange = <
  T extends Pick<TTransaction, 'createdAt'>,
>(
  transactions: T[],
  startDate: Date,
  endDate: Date,
): T[] => {
  return transactions.filter((transaction) =>
    isWithinInterval(new Date(transaction.createdAt), {
      start: startDate,
      end: endOfDay(endDate),
    }),
  )
}

export const getWeeklySpendData = (
  transactions: Pick<TTransaction, 'amount' | 'isIncome' | 'createdAt'>[],
): TWeeklySpendData => {
  const today = startOfToday()
  const currentWeekStart = startOfWeek(today, { weekStartsOn: 1 })
  const previousWeekStart = subWeeks(currentWeekStart, 1)
  const currentWeekDayIndex = (getDay(today) + 6) % 7
  const previousWeekEnd = endOfWeek(previousWeekStart, {
    weekStartsOn: 1,
  })
  const currentWeekTransactions = filterTransactionsByDateRange(
    transactions,
    currentWeekStart,
    today,
  ).filter((transaction) => !transaction.isIncome)
  const dailySpend = new Map<string, number>()

  currentWeekTransactions.forEach((transaction) => {
    const date = format(new Date(transaction.createdAt), 'EEE')
    const amount = Number(formatAmount(transaction.amount))

    dailySpend.set(date, (dailySpend.get(date) || 0) + amount)
  })

  const previousWeekTransactions = filterTransactionsByDateRange(
    transactions,
    previousWeekStart,
    previousWeekEnd,
  )

  const previousWeekDailySpend = new Map<string, number>()
  previousWeekTransactions
    .filter((transaction) => !transaction.isIncome)
    .forEach((transaction) => {
      const day = format(new Date(transaction.createdAt), 'EEE')
      const amount = Number(formatAmount(transaction.amount))

      previousWeekDailySpend.set(
        day,
        (previousWeekDailySpend.get(day) ?? 0) + amount,
      )
    })
  const previousWeekSpend = previousWeekTransactions.length
    ? calculateTotalAmount(
        previousWeekTransactions.filter((transaction) => !transaction.isIncome),
      )
    : null
  let currentWeekSpend = 0
  let previousWeekCumulativeSpend = 0
  const chartData = eachDayOfInterval({
    start: currentWeekStart,
    end: endOfWeek(currentWeekStart, { weekStartsOn: 1 }),
  }).map((date) => {
    const day = format(date, 'EEE')
    const dayIndex = (getDay(date) + 6) % 7

    previousWeekCumulativeSpend += previousWeekDailySpend.get(day) || 0

    if (dayIndex <= currentWeekDayIndex) {
      currentWeekSpend += dailySpend.get(day) || 0
    }

    return {
      day,
      dateLabel: format(date, 'MMM d'),
      tooltipDateLabel: format(date, 'EEE, MMM d'),
      cumulativeSpend:
        dayIndex <= currentWeekDayIndex ? currentWeekSpend : null,
      previousWeekCumulativeSpend,
    }
  })

  return {
    currentWeekSpend,
    previousWeekSpend,
    currentDay: format(today, 'EEE'),
    chartData,
  }
}

export const getTransactionsByCurrMonth = (transactions: TTransaction[]) => {
  const startOfMonthCalendarDate = toCalendarDate(startOfMonth(startOfToday()))
  const endOfMonthCalendarDate = toCalendarDate(endOfMonth(endOfToday()))
  const startDate = startOfMonthCalendarDate.toDate(getLocalTimeZone())
  const endDate = endOfMonthCalendarDate.toDate(getLocalTimeZone())

  return filterTransactionsByDateRange(transactions, startDate, endDate)
}

export const getTransactionsByPrevMonth = (transactions: TTransaction[]) => {
  const prevMonthStart = startOfMonth(subMonths(startOfToday(), 1))
  const prevMonthEnd = endOfMonth(subMonths(endOfToday(), 1))
  const startOfMonthCalendarDate = toCalendarDate(prevMonthStart)
  const endOfMonthCalendarDate = toCalendarDate(prevMonthEnd)
  const startDate = startOfMonthCalendarDate.toDate(getLocalTimeZone())
  const endDate = endOfMonthCalendarDate.toDate(getLocalTimeZone())

  return filterTransactionsByDateRange(transactions, startDate, endDate)
}

export const getFirstAndLastTransactions = (transactions: TTransaction[]) => {
  // Use for method O(n) complexity instead of sort method O(n log n).
  let firstTransaction: TTransaction | undefined = transactions[0]
  let lastTransaction: TTransaction | undefined = transactions[0]

  for (let i = 1; i < transactions.length; i++) {
    const currentTransaction = transactions[i]
    const currentCreatedAt = new Date(currentTransaction.createdAt)

    if (currentCreatedAt < new Date(firstTransaction.createdAt)) {
      firstTransaction = currentTransaction
    }

    if (currentCreatedAt > new Date(lastTransaction.createdAt)) {
      lastTransaction = currentTransaction
    }
  }

  if (typeof firstTransaction === 'undefined') firstTransaction = undefined
  if (typeof lastTransaction === 'undefined') lastTransaction = undefined

  return { firstTransaction, lastTransaction }
}

// Forecast related vars.
export const FORECAST_MONTHS_BACK = 6
const SMOOTHING_FACTOR = 0.4 // α for exponential smoothing (higher = more weight on recent).
const OUTLIER_CAP_MULTIPLIER = 2 // cap values at 2× the median.
const TREND_THRESHOLD = 0.05 // 5% change threshold for trend detection.

const getMedian = (values: number[]): number => {
  const sorted = [...values].filter((v) => v > 0).sort((a, b) => a - b)
  if (sorted.length === 0) return 0
  const mid = Math.floor(sorted.length / 2)

  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid]
}

const dampenOutliers = (values: number[]): number[] => {
  const median = getMedian(values)
  if (median === 0) return values
  const cap = median * OUTLIER_CAP_MULTIPLIER

  return values.map((v) => Math.min(v, cap))
}

const exponentialSmoothing = (values: number[]): number => {
  // values[0] = most recent, values[n] = oldest.
  // Reverse so we process from oldest to newest.
  const chronological = [...values].reverse()
  let smoothed = chronological[0]

  for (let i = 1; i < chronological.length; i++) {
    smoothed =
      SMOOTHING_FACTOR * chronological[i] + (1 - SMOOTHING_FACTOR) * smoothed
  }

  return smoothed
}

const detectTrend = (values: number[]): TForecastReport['trend'] => {
  // Simple linear regression on chronological values.
  const chronological = [...values].reverse()
  const n = chronological.length
  if (n < 2) return 'stable'

  let sumX = 0,
    sumY = 0,
    sumXY = 0,
    sumX2 = 0
  for (let i = 0; i < n; i++) {
    sumX += i
    sumY += chronological[i]
    sumXY += i * chronological[i]
    sumX2 += i * i
  }

  const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX)
  const avgValue = sumY / n

  if (avgValue === 0) return 'stable'

  // Normalize slope as percentage of average.
  const normalizedSlope = slope / avgValue

  return normalizedSlope > TREND_THRESHOLD
    ? 'up'
    : normalizedSlope < -TREND_THRESHOLD
      ? 'down'
      : 'stable'
}

export const calculateForecast = (
  transactions: TTransaction[],
  monthsBack: number = FORECAST_MONTHS_BACK,
): TForecastData => {
  const today = startOfToday()
  const currentMonthStart = startOfMonth(today)
  const earliest = transactions.reduce<Date | null>((min, transaction) => {
    const date = new Date(transaction.createdAt)

    return !min || date < min ? date : min
  }, null)
  const availableMonths = earliest
    ? differenceInCalendarMonths(currentMonthStart, startOfMonth(earliest))
    : 0
  const effectiveMonths = Math.min(monthsBack, availableMonths)

  // Gather data for each of the last N complete months (excludes current month).
  const monthlyData: {
    expenseByCategory: Map<string, number>
    incomeByCategory: Map<string, number>
  }[] = []

  for (let i = 1; i <= effectiveMonths; i++) {
    const monthStart = startOfMonth(subMonths(currentMonthStart, i))
    const monthEnd = endOfMonth(monthStart)
    const startDate = toCalendarDate(monthStart).toDate(getLocalTimeZone())
    const endDate = toCalendarDate(monthEnd).toDate(getLocalTimeZone())
    const monthTransactions = filterTransactionsByDateRange(
      transactions,
      startDate,
      endDate,
    )

    const expenseByCategory = new Map<string, number>()
    const incomeByCategory = new Map<string, number>()

    for (const t of monthTransactions) {
      const amount = parseFloat(t.amount)
      const map = t.isIncome ? incomeByCategory : expenseByCategory
      map.set(t.category, (map.get(t.category) || 0) + amount)
    }

    monthlyData.push({ expenseByCategory, incomeByCategory })
  }

  const buildForecast = (
    type: TTransactionType,
  ): { forecast: TForecastReport[]; total: number } => {
    const key = type === 'expense' ? 'expenseByCategory' : 'incomeByCategory'
    const allCategories = new Set<string>()
    for (const md of monthlyData) {
      for (const cat of md[key].keys()) allCategories.add(cat)
    }

    let total = 0
    const forecasts: Omit<TForecastReport, 'percentage'>[] = []

    for (const category of allCategories) {
      // values[0] = most recent month, values[n] = oldest.
      const rawValues = monthlyData.map((md) => md[key].get(category) || 0)

      // Skip categories that only appeared once with a trivial amount.
      const nonZeroCount = rawValues.filter((v) => v > 0).length
      if (nonZeroCount < 2 && rawValues[0] === 0) continue

      // Dampen outliers before smoothing.
      const dampened = dampenOutliers(rawValues)

      // Exponential smoothing for prediction.
      const forecastAmount =
        Math.round(exponentialSmoothing(dampened) * 100) / 100

      // Linear regression trend on raw values (not dampened, to reflect real direction).
      const trend = detectTrend(rawValues)

      total += forecastAmount
      forecasts.push({ category, amount: forecastAmount, trend })
    }

    forecasts.sort((a, b) => b.amount - a.amount)

    const forecast: TForecastReport[] = forecasts.map(
      ({ category, amount, trend }) => ({
        category,
        amount,
        percentage: total > 0 ? formatPercentage((amount / total) * 100) : '0',
        trend,
      }),
    )

    return { forecast, total: Math.round(total * 100) / 100 }
  }

  const { forecast: expenseForecast, total: totalExpense } =
    buildForecast('expense')
  const { forecast: incomeForecast, total: totalIncome } =
    buildForecast('income')

  return { totalExpense, totalIncome, expenseForecast, incomeForecast }
}

export const getTransactionsWithChangedCategory = (
  transactions: TTransaction[],
  categories: TCategories[] = DEFAULT_CATEGORIES,
): TTransaction[] => {
  return transactions.filter((t) => {
    // Avoid showing a user error page when category data is malformed.
    try {
      return !categories.some((category) => {
        return category.items.some(
          (item) => `${item.emoji} ${item.name}` === t.category,
        )
      })
    } catch {
      // Do not throw any error, it is auto-handle to avoid showing a user error page.
    }
  })
}

export const getUserCategories = (
  categories?: TCategories[] | TUserSettings | null,
): TCategories[] => {
  if (Array.isArray(categories) && categories.length > 0) {
    return categories
  }

  if (
    categories &&
    'categories' in categories &&
    Array.isArray(categories.categories) &&
    categories.categories.length > 0
  ) {
    return categories.categories
  }

  return DEFAULT_CATEGORIES
}

export const deepCloneCategories = (
  categories: TCategories[],
): TCategories[] => {
  return categories.map((category) => ({
    ...category,
    items: category.items.map((item) => ({ ...item })),
  }))
}

export const getTransactionCountByCategory = (
  transactions: TTransaction[],
  category: TTransaction['category'],
): number => {
  const normalizedCategory = toLowerCase(getCategoryWithoutEmoji(category))

  return transactions.reduce((count, t) => {
    const normalizedTransactionCategory = toLowerCase(
      getCategoryWithoutEmoji(t.category),
    )

    return normalizedTransactionCategory === normalizedCategory
      ? count + 1
      : count
  }, 0)
}

export const parseMonobankCsv = (
  csvText: string,
): {
  rows: TBankParsedRow[]
  skipped: TImportTransactions['skipped']
} => {
  const raw: TMonobankCsvRow[] = parse(csvText, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  })

  let skipped = 0
  const rows: TBankParsedRow[] = []

  for (const row of raw) {
    const rawAmount = parseFloat(
      row['Сума в валюті картки (UAH)']?.replace(WHITESPACE_REGEXP, '') || '',
    )
    const description = row['Деталі операції']?.trim()
    const dateStr = row['Дата i час операції']?.trim()

    if (isNaN(rawAmount) || !description || !dateStr) {
      skipped++
      continue
    }

    const [datePart, timePart] = dateStr.split(' ')
    const [day, month, year] = datePart.split('.')
    const createdAt = new Date(`${year}-${month}-${day}T${timePart}`)

    if (isNaN(createdAt.getTime())) {
      skipped++
      continue
    }

    rows.push({ rawAmount, description, createdAt, mcc: Number(row['MCC']) })
  }

  return { rows, skipped }
}

export const parsePrivat24Xlsx = async (
  base64: string,
): Promise<{
  rows: TBankParsedRow[]
  skipped: TImportTransactions['skipped']
}> => {
  const nodeBuffer = Buffer.from(base64, 'base64')
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(nodeBuffer as unknown as ArrayBuffer)

  const sheet = workbook.worksheets[0]

  // Build column index map from header row (row 2).
  const headerRow = sheet.getRow(2)
  const colIndex: Record<string, number> = {}
  headerRow.eachCell((cell, colNumber) => {
    colIndex[String(cell.value).trim()] = colNumber
  })

  const dateCol = colIndex['Дата']
  const descCol = colIndex['Опис операції']
  const amountCol = colIndex['Сума в валюті картки']

  if (!dateCol || !descCol || !amountCol) {
    throw new Error(
      'Privat24 XLSX: unexpected format — required columns not found',
    )
  }

  let skipped = 0
  const rows: TBankParsedRow[] = []

  sheet.eachRow((row, rowNumber) => {
    if (rowNumber <= 2) return

    const rawAmount = parseFloat(
      String(row.getCell(amountCol).value || '').replace(WHITESPACE_REGEXP, ''),
    )
    const description = String(row.getCell(descCol).value || '').trim()
    const dateStr = String(row.getCell(dateCol).value || '').trim()

    if (isNaN(rawAmount) || !description || !dateStr) {
      skipped++

      return
    }

    const [datePart, timePart] = dateStr.split(' ')
    const [day, month, year] = datePart.split('.')
    const createdAt = new Date(`${year}-${month}-${day}T${timePart}`)

    if (isNaN(createdAt.getTime())) {
      skipped++

      return
    }

    rows.push({ rawAmount, description, createdAt })
  })

  return { rows, skipped }
}

export const getUniqueCategoriesFromDefaults = (
  categories: TCategories[],
): TCategoriesItem[] => {
  const defaultsCategories = new Set(
    DEFAULT_CATEGORIES.flatMap((c) =>
      c.items.map((i) => `${i.emoji}::${toLowerCase(i.name.trim())}`),
    ),
  )

  return categories.flatMap((c) =>
    c.items.filter(
      (i) =>
        !i.__isPlaceholder &&
        i.name.trim() !== '' &&
        !defaultsCategories.has(`${i.emoji}::${toLowerCase(i.name.trim())}`),
    ),
  )
}

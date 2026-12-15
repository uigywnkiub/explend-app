import { Metadata } from 'next'

import {
  DEFAULT_TRANSACTION_LIMIT,
  NAV_TITLE,
  SEARCH_PARAM,
} from '@/config/constants/navigation'
import { siteMeta } from '@/config/site-meta'

import {
  createTransaction,
  getAiFeaturesEnabled,
  getAuthSession,
  getCachedBalance,
  getCachedCurrency,
  getCachedTransactionLimit,
  getCachedTransactions,
  getCachedUserCategories,
} from '../lib/actions'
import { getUserCategories } from '../lib/data'
import { formatDate, matchesTransactionSearch, pluralize } from '../lib/helpers'
import type {
  TGroupedTransactions,
  TTotalsTransaction,
  TTransaction,
} from '../lib/types'
import BalanceCardSection from '../ui/home/balance-card-section'
import CreateTestTransactions from '../ui/home/create-test-transactions'
import DeleteTestTransactions from '../ui/home/delete-test-transactions'
import Search from '../ui/home/search'
import SearchedTransactions from '../ui/home/searched-transactions'
import TransactionForm from '../ui/home/transaction-form'
import TransactionList from '../ui/home/transaction-list'
import TransactionPageNav from '../ui/home/transaction-page-nav'
import NoTransactionsPlug from '../ui/no-transactions-plug'
import PaginationList from '../ui/pagination/pagination-list'
import WithSidebarContent from '../ui/sidebar/with-sidebar-content'

export const metadata: Metadata = {
  title: `${NAV_TITLE.HOME} | ${siteMeta.title}`,
  description:
    'Track your expenses and income with Explend. Get insights, manage budgets, and achieve your financial goals.',
}

async function HomePageContent(props: {
  searchParams?: Promise<{
    [SEARCH_PARAM.QUERY]?: string
    [SEARCH_PARAM.PAGE]?: string
    [SEARCH_PARAM.PERIOD]?: string
    [SEARCH_PARAM.FROM]?: string
    [SEARCH_PARAM.TO]?: string
  }>
}) {
  const searchParams = await props.searchParams
  const session = await getAuthSession()
  const userId = session?.user?.email
  const query = searchParams?.[SEARCH_PARAM.QUERY] || ''
  const fromParam = searchParams?.[SEARCH_PARAM.FROM]
  const toParam = searchParams?.[SEARCH_PARAM.TO]
  const fromDate = fromParam ? new Date(fromParam) : null
  const toDate = toParam ? new Date(toParam) : null
  const hasValidDateRange = Boolean(
    fromDate &&
    toDate &&
    !Number.isNaN(fromDate.getTime()) &&
    !Number.isNaN(toDate.getTime()) &&
    toDate > fromDate,
  )
  const hasActiveFilters = Boolean(query || hasValidDateRange)
  const page = Number(searchParams?.[SEARCH_PARAM.PAGE]) || 1
  const balancePromise = getCachedBalance(userId)
  const userTransactionLimitPromise = getCachedTransactionLimit(userId)
  const transactionsPromise = userTransactionLimitPromise.then(
    (userTransactionLimit) => {
      const transactionLimit = userTransactionLimit || DEFAULT_TRANSACTION_LIMIT
      const fetchLimit = hasActiveFilters ? Infinity : transactionLimit
      const offset = hasActiveFilters ? 0 : (page - 1) * transactionLimit

      return getCachedTransactions(userId, offset, fetchLimit, hasActiveFilters)
    },
  )
  const [
    userTransactionLimit,
    currency,
    transactionData,
    userCategoriesFromSettings,
    isAiFeaturesEnabled,
  ] = await Promise.all([
    userTransactionLimitPromise,
    getCachedCurrency(userId),
    transactionsPromise,
    getCachedUserCategories(userId),
    getAiFeaturesEnabled(userId),
  ])
  const { transactions, totalEntries, totalPages } = transactionData
  const userCategories = getUserCategories(userCategoriesFromSettings)
  const limit = userTransactionLimit || DEFAULT_TRANSACTION_LIMIT

  const createTransactionWithExtraData = createTransaction.bind(null, userId)

  const hasTestTransactions = transactions.some((t) => t.isTest)

  const allSearchedTransactionsByQuery = hasActiveFilters
    ? transactions.filter((transaction) => {
        if (query && !matchesTransactionSearch(transaction, query)) return false
        if (!hasValidDateRange || !fromDate || !toDate) return true

        const createdAt = new Date(transaction.createdAt)

        return createdAt >= fromDate && createdAt < toDate
      })
    : []

  const hasSearchedTransactionsByQuery = Boolean(
    query && allSearchedTransactionsByQuery.length > 0,
  )
  const searchedTransactionsByQuery = allSearchedTransactionsByQuery.slice(
    (page - 1) * limit,
    page * limit,
  )
  const searchedTotalPages = Math.ceil(
    allSearchedTransactionsByQuery.length / limit,
  )

  const groupedTransactionsByDate: TGroupedTransactions = (
    hasActiveFilters ? searchedTransactionsByQuery : transactions
  )?.reduce((acc: Record<string, TTransaction[]>, t: TTransaction) => {
    const date = formatDate(t.createdAt)
    if (!acc[date]) {
      acc[date] = []
    }
    acc[date].push(t)

    return acc
  }, {})

  const totalsTransactionsByDate: TTotalsTransaction = Object.fromEntries(
    Object.entries(groupedTransactionsByDate).map(([date, transactions]) => {
      const totals = transactions.reduce(
        (totals, t) => {
          const amount = parseFloat(t.amount)
          if (t.isIncome) {
            totals.income += amount
          } else {
            totals.expense += amount
          }

          return totals
        },
        { income: 0, expense: 0 },
      )

      return [date, totals]
    }),
  )

  const content = (
    <>
      <TransactionPageNav
        groups={Object.entries(groupedTransactionsByDate).map(
          ([date, items]) => ({
            date,
            items: items.map(({ description, category, amount, isIncome }) => ({
              description,
              category,
              amount,
              isIncome,
            })),
          }),
        )}
      />
      <div className='mx-auto max-w-3xl'>
        <h1 className='mb-4 text-center text-3xl font-semibold md:mb-8'>
          {NAV_TITLE.HOME}
        </h1>
        <div className='mx-auto flex flex-col gap-y-0'>
          <BalanceCardSection
            user={session?.user}
            balancePromise={balancePromise}
            currency={currency}
            hasTransactions={totalEntries > 0}
            transactionCount={totalEntries}
          />
          <form action={createTransactionWithExtraData} className='mt-4'>
            <TransactionForm
              currency={currency}
              userCategories={userCategories}
              isAiFeaturesEnabled={isAiFeaturesEnabled}
            />
          </form>
          <div className='text-default-500 text-center'>
            {totalEntries === 0 ? (
              <div className='mt-4'>
                <NoTransactionsPlug />
              </div>
            ) : (
              <>
                <Search
                  hasSearchedTransactionsByQuery={
                    hasSearchedTransactionsByQuery
                  }
                />
                <div className='my-2 pt-4 text-sm'>
                  {hasActiveFilters ? (
                    <p className='hover:text-foreground inline hover:cursor-none'>
                      {allSearchedTransactionsByQuery.length === 0
                        ? 'No Transactions Found'
                        : `Found ${pluralize(
                            allSearchedTransactionsByQuery.length,
                            'Transaction',
                            'Transactions',
                          )}`}
                    </p>
                  ) : (
                    <p className='hover:text-foreground inline hover:cursor-none'>
                      Last{' '}
                      {pluralize(
                        transactions.length,
                        'Transaction',
                        'Transactions',
                      )}
                    </p>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
        {totalEntries === 0 && (
          <div className='mt-6'>
            <CreateTestTransactions
              userId={userId}
              currency={currency}
              userCategories={userCategories}
            />
          </div>
        )}
        <TransactionList
          groupedTransactionsByDate={groupedTransactionsByDate}
          totalsTransactionsByDate={totalsTransactionsByDate}
          userId={userId}
          currency={currency}
          userCategories={userCategories}
        />
        {hasActiveFilters && allSearchedTransactionsByQuery.length > 0 && (
          <SearchedTransactions
            currency={currency}
            searchedTransactionsByQuery={allSearchedTransactionsByQuery}
          />
        )}
        <div className='mx-auto mt-4'>
          {hasActiveFilters ? (
            allSearchedTransactionsByQuery.length > 0 && (
              <PaginationList
                totalPages={searchedTotalPages}
                totalEntries={allSearchedTransactionsByQuery.length}
                limit={limit}
              />
            )
          ) : (
            <>
              {totalEntries > 0 && (
                <PaginationList
                  totalPages={totalPages}
                  totalEntries={totalEntries}
                  limit={limit}
                />
              )}
              {hasTestTransactions && (
                <div className='mt-6'>
                  <DeleteTestTransactions userId={userId} />
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  )

  return content
}

export default function Page(props: {
  searchParams?: Promise<{
    [SEARCH_PARAM.QUERY]?: string
    [SEARCH_PARAM.PAGE]?: string
  }>
}) {
  return (
    <WithSidebarContent title={NAV_TITLE.HOME}>
      <HomePageContent {...props} />
    </WithSidebarContent>
  )
}

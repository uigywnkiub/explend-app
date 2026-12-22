'use client'

import { type RefObject, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useHoverDirty } from 'react-use'

import {
  getCategoryWithoutEmoji,
  getEmojiFromCategory,
  getFormattedCurrency,
} from '@/app/lib/helpers'

type Item = {
  description: string
  category: string
  amount: string
  isIncome: boolean
}
type Group = { date: string; items: Item[] }

function HoverItem({
  group,
  index,
  active,
  current,
  hoverIndex,
  setHoverIndex,
}: {
  group: Group
  index: number
  active: boolean
  current: boolean
  hoverIndex: number | null
  setHoverIndex: (index: number | null) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const hovered = useHoverDirty(ref as unknown as RefObject<Element>)

  return (
    <div
      ref={ref}
      onMouseEnter={() => {
        setHoverIndex(index)
      }}
      onMouseLeave={() => setHoverIndex(null)}
      className='group relative flex h-4 w-8 items-center justify-end'
    >
      <button
        aria-label={`Go to ${group.date}`}
        onClick={() =>
          document
            .getElementById(`transaction-date-${index}`)
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }
        className='flex h-full w-full items-center justify-end py-1'
      >
        <span
          aria-hidden='true'
          style={{
            width:
              hoverIndex === null
                ? undefined
                : `${Math.max(14, 34 - Math.abs(index - hoverIndex) * 7)}px`,
          }}
          className={`group-hover:bg-foreground h-1 rounded-full transition-[width,background-color] duration-300 ease-[cubic-bezier(.2,.8,.2,1)] ${current ? 'bg-default-700 group-hover:bg-foreground w-7' : active ? 'bg-default-400 group-hover:bg-foreground w-5' : 'bg-default-200 w-3'}`}
        />
      </button>
      {hovered && (
        <div className='animate-in fade-in slide-in-from-right-2 bg-content1 absolute top-1/2 right-11 z-[60] w-72 -translate-y-1/2 rounded-2xl p-4 text-sm shadow-xl duration-200'>
          <div className='mb-2 font-semibold'>{group.date}</div>
          {group.items.slice(0, 3).map((item, i) => (
            <div
              key={i}
              className='text-default-500 flex justify-between gap-2 py-1'
            >
              <span className='min-w-0 flex-1 truncate'>
                {getEmojiFromCategory(item.category)}{' '}
                {item.description || getCategoryWithoutEmoji(item.category)}
              </span>
              <span
                className={`shrink-0 whitespace-nowrap ${item.isIncome ? 'text-success' : ''}`}
              >
                {item.isIncome ? '+' : '−'} {getFormattedCurrency(item.amount)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function PortalNav({ groups }: { groups: Group[] }) {
  const [mounted, setMounted] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [hoverIndex, setHoverIndex] = useState<number | null>(null)
  useEffect(() => setMounted(true), [])
  useEffect(() => {
    if (!mounted) return
    setActiveIndex(0)
    const scrollRoot = document.querySelector('main')
    let frame = 0
    const updateActive = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        if (!scrollRoot) return
        const targets = groups
          .map((_, index) =>
            document.getElementById(`transaction-date-${index}`),
          )
          .filter((el): el is HTMLElement => Boolean(el))
        if (!targets.length) return
        const rootRect = scrollRoot.getBoundingClientRect()
        const activationLine = rootRect.top + rootRect.height * 0.38
        let nextIndex = 0
        for (const [index, target] of targets.entries()) {
          if (target.getBoundingClientRect().top <= activationLine)
            nextIndex = index
          else break
        }
        const atBottom =
          scrollRoot.scrollTop + scrollRoot.clientHeight >=
          scrollRoot.scrollHeight - 4
        setActiveIndex(atBottom ? targets.length - 1 : nextIndex)
      })
    }
    scrollRoot?.addEventListener('scroll', updateActive, { passive: true })
    window.addEventListener('resize', updateActive)
    const initialFrame = requestAnimationFrame(() =>
      requestAnimationFrame(updateActive),
    )

    return () => {
      cancelAnimationFrame(initialFrame)
      cancelAnimationFrame(frame)
      scrollRoot?.removeEventListener('scroll', updateActive)
      window.removeEventListener('resize', updateActive)
    }
  }, [groups, mounted])

  if (!mounted) return null

  return createPortal(
    <nav
      aria-label='Transaction dates'
      className='fixed top-1/2 right-2 z-[100] hidden max-h-[80vh] -translate-y-1/2 flex-col gap-0 xl:right-8 xl:flex'
    >
      {groups.map((group, index) => (
        <HoverItem
          key={group.date}
          group={group}
          index={index}
          active={index <= activeIndex}
          current={index === activeIndex}
          hoverIndex={hoverIndex}
          setHoverIndex={setHoverIndex}
        />
      ))}
    </nav>,
    document.body,
  )
}

export default function TransactionPageNav({ groups }: { groups: Group[] }) {
  if (!groups.length) return null

  return <PortalNav groups={groups} />
}

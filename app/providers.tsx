'use client'

import { DefaultToastOptions, Toaster } from 'react-hot-toast'

import { useRouter } from 'next/navigation'

import { HeroUIProvider } from '@heroui/react'
import { useTheme } from '@wrksz/themes/client'

import { getResolvedToastCfg, TOAST_POSITION } from '@/config/constants/toast'

import { userLocale } from './lib/helpers'
import PullToRefresh from './ui/pull-to-refresh'

export default function Providers({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const { theme } = useTheme()

  return (
    <HeroUIProvider navigate={router.push} locale={userLocale}>
      <Toaster
        position={TOAST_POSITION}
        toastOptions={getResolvedToastCfg(theme) as DefaultToastOptions}
      />
      <PullToRefresh />
      {children}
    </HeroUIProvider>
  )
}

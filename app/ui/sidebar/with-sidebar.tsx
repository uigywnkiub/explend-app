import { Suspense } from 'react'

import ChangelogWrapper from '../changelog-wrapper'
import Footer from '../footer'
import PushPermission from '../push-permission'
import Hamburger from './hamburger'
import MaskAmountInfo from './mask-amount-info'
import Navbar from './navbar'
import User from './user'

export default function WithSidebar({
  contentNearby,
}: Readonly<{
  contentNearby: React.ReactNode
}>) {
  const linkWrapper =
    'item-center flex flex-col items-start gap-4 w-full md:w-56'
  const contentWrapper = 'content-wrapper flex-1 overflow-auto p-4 md:p-8'

  return (
    <div className='h-screen overflow-hidden'>
      <input type='checkbox' id='sidebar-toggle' className='hidden' />

      <div className='flex h-full'>
        <aside
          className='fixed-no-scroll hidden h-full w-64 flex-none md:flex'
          role='complementary'
        >
          <div className='flex h-screen flex-col items-start justify-between gap-6 overflow-x-hidden overflow-y-scroll p-8'>
            <nav className={linkWrapper} aria-label='Top left menu'>
              <Suspense fallback={null}>
                <Navbar linksGroup='top' withLogo />
              </Suspense>
            </nav>
            <nav className={linkWrapper} aria-label='Bottom left menu'>
              <Suspense fallback={null}>
                <Navbar linksGroup='bottom' />
              </Suspense>
              <div className='h-14 w-full shrink-0'>
                <Suspense
                  fallback={
                    <div
                      aria-hidden='true'
                      className='flex h-full w-full items-center gap-3'
                    >
                      <div className='bg-default-200 h-10 w-10 shrink-0 animate-pulse rounded-full' />
                      <div className='flex flex-1 flex-col gap-2'>
                        <div className='bg-default-200 h-3 w-2/5 animate-pulse rounded' />
                        <div className='bg-default-200 h-3 w-3/4 animate-pulse rounded' />
                      </div>
                    </div>
                  }
                >
                  <div className='flex h-full w-full items-center'>
                    <User />
                  </div>
                </Suspense>
              </div>
            </nav>
          </div>
        </aside>
        <main className={contentWrapper} role='main'>
          {contentNearby}
          <footer
            className='text-default-500 mt-32 flex flex-col-reverse items-center justify-center gap-2 text-center'
            role='contentinfo'
          >
            <Footer />
          </footer>
        </main>
      </div>

      <Hamburger />
      <MaskAmountInfo />
      <ChangelogWrapper />
      <PushPermission />
    </div>
  )
}

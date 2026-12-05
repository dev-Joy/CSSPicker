import { useEffect } from 'react'
import { AmbiguousPair } from './components/AmbiguousPair'
import { TokenButton } from './components/TokenButton'
import { Popover } from './components/ui/Popover'
import { UpgradeButton } from './components/UpgradeButton'

export function App() {
  useEffect(() => {
    document.documentElement.dataset.fixtureHydrated = 'true'
  }, [])

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col gap-8 p-8">
      <header className="flex flex-col gap-2">
        <p className="text-sm font-medium text-sky-600 dark:text-sky-400">CSSPicker Fixture</p>
        <h1 className="text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          React 19 + Tailwind v4 + shadcn/ui
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Tailwind v4 유틸리티와 shadcn 스타일 컴포넌트를 사용하는 Vite 앱입니다.
        </p>
      </header>
      <section className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <UpgradeButton />
        <TokenButton />
        <AmbiguousPair />
        <Popover trigger="플랜 비교">
          <ul className="flex flex-col gap-2">
            <li className="flex items-center justify-between gap-6">
              <span>무료 플랜</span>
              <span className="text-slate-500 dark:text-slate-400">월 0원</span>
            </li>
            <li className="flex items-center justify-between gap-6">
              <span>프로 플랜</span>
              <span className="font-semibold text-sky-600 dark:text-sky-400">월 12,000원</span>
            </li>
          </ul>
        </Popover>
      </section>
    </main>
  )
}

import { useEffect } from 'react';
import { AmbiguousPair } from './components/AmbiguousPair';
import { TextCases } from './components/TextCases';
import { TokenButton } from './components/TokenButton';
import { Popover } from './components/ui/Popover';
import { UpgradeButton } from './components/UpgradeButton';

export function App() {
  useEffect(() => {
    document.documentElement.dataset.fixtureHydrated = 'true';
  }, []);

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
      <section
        aria-label="중첩 레이어 테스트"
        data-testid="nested-layer-1"
        className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
      >
        <div
          data-testid="nested-layer-2"
          className="rounded-lg border border-slate-300 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/50"
        >
          <div
            data-testid="nested-layer-3"
            className="pointer-events-none rounded-md border border-dashed border-sky-400 p-4"
          >
            <div
              data-testid="nested-layer-4"
              className="overflow-hidden rounded-md bg-sky-50/70 p-4 dark:bg-sky-950/30"
            >
              <div
                data-testid="nested-layer-5"
                className="flex items-center justify-between gap-3 rounded bg-white/90 p-3 dark:bg-slate-900/90"
              >
                <button
                  type="button"
                  data-testid="nested-layer-6"
                  className="pointer-events-auto rounded-md bg-sky-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-sky-700"
                >
                  중첩 타깃 버튼
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
      <TextCases />
    </main>
  );
}

import { useEffect } from 'react'
import { Button as UiButton } from '@scope/ui'
import { Button as WebButton } from './components/Button'

export function App() {
  useEffect(() => {
    document.documentElement.dataset.fixtureHydrated = 'true'
  }, [])

  return (
    <main className="page">
      <header className="page__header">
        <p className="page__eyebrow">CSSPicker Fixture</p>
        <h1 className="page__title">pnpm 모노레포</h1>
        <p className="page__description">
          workspace symlink로 연결된 공용 UI 패키지와 웹 앱 로컬 컴포넌트를 함께 렌더링합니다.
        </p>
      </header>
      <section className="panel">
        <h2 className="panel__title">워크스페이스 공용 컴포넌트</h2>
        <UiButton />
      </section>
      <section className="panel">
        <h2 className="panel__title">웹 앱 로컬 컴포넌트</h2>
        <WebButton />
      </section>
    </main>
  )
}

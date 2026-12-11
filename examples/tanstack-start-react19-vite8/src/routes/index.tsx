import { createFileRoute } from '@tanstack/react-router'
import { HydrationMarker } from '../components/HydrationMarker'
import { SubscribeButton } from '../components/SubscribeButton'

const Home = () => (
  <main className="mx-auto flex min-h-screen max-w-2xl flex-col items-start gap-6 px-6 py-16">
    <HydrationMarker />
    <h1 className="text-3xl font-semibold tracking-tight text-slate-900">
      TanStack Start SSR Fixture
    </h1>
    <p className="text-sm text-slate-600">
      서버 렌더 HTML → 클라이언트 hydration 후 소스 좌표 역매핑을 검증한다.
    </p>
    <SubscribeButton />
  </main>
)

export const Route = createFileRoute('/')({ component: Home })

import { AntdShowcase } from './antd-showcase'
import { PlanCard } from './plan-card'

export default function HomePage() {
  return (
    <main
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '1.5rem',
        maxWidth: '720px',
        margin: '0 auto',
        padding: '2rem',
      }}
    >
      <h1 style={{ fontSize: '1.75rem', margin: 0 }}>Next.js 16 + Ant Design 5</h1>
      <p style={{ margin: 0, color: '#475569' }}>
        App Router의 서버 컴포넌트에서 클라이언트 컴포넌트를 렌더링합니다.
      </p>
      <PlanCard />
      <AntdShowcase />
    </main>
  )
}

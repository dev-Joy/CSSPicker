import { useState } from 'react'

export const SubscribeButton = () => {
  const [subscribed, setSubscribed] = useState(false)

  return (
    <div className="flex items-center gap-3">
      {/* 라벨은 정적이어야 한다 — E2E 는 role=button + name='구독하기' 로 대상 요소를 찾는다. */}
      <button
        type="button"
        onClick={() => setSubscribed((previous) => !previous)}
        className="inline-flex items-center rounded-md bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700 focus-visible:outline-none"
      >
        구독하기
      </button>
      <span className="text-sm text-slate-600">{subscribed ? '구독 중 1회' : '구독 0회'}</span>
    </div>
  )
}

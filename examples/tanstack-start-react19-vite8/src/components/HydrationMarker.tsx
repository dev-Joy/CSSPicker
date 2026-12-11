import { useEffect } from 'react'

/** 수화 완료 마커는 클라이언트에서 1회만 설정한다(SSR HTML 위조 금지 — spec E-03). */
export const HydrationMarker = () => {
  useEffect(() => {
    document.documentElement.dataset.fixtureHydrated = 'true'
  }, [])

  return null
}

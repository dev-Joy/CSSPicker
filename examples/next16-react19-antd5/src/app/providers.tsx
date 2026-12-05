'use client'

import '@ant-design/v5-patch-for-react-19'
import { StyleProvider } from '@ant-design/cssinjs'
import { useEffect, type ReactNode } from 'react'

export function Providers({ children }: { children: ReactNode }) {
  useEffect(() => {
    document.documentElement.dataset.fixtureHydrated = 'true'
  }, [])

  return <StyleProvider layer>{children}</StyleProvider>
}

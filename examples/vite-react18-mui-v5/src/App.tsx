import { useEffect } from 'react'
import { CssBaseline, ThemeProvider } from '@mui/material'
import { CartCta } from './components/CartCta'
import { CheckoutDialog } from './components/CheckoutDialog'
import { theme } from './theme'

export function App() {
  useEffect(() => {
    document.documentElement.dataset.fixtureHydrated = 'true'
  }, [])

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <main className="page">
        <header className="page__header">
          <p className="page__eyebrow">CSSPicker Fixture</p>
          <h1 className="page__title">React 18 + MUI v5</h1>
          <p className="page__description">
            MUI 테마, Dialog Portal, OutlinedInput 스타일을 재현하는 Vite 앱입니다.
          </p>
        </header>
        <CartCta />
        <CheckoutDialog />
      </main>
    </ThemeProvider>
  )
}

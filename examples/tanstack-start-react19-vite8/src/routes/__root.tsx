import { createRootRoute, HeadContent, Scripts } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import appCss from '../styles/app.css?url'

const RootDocument = ({ children }: { children: ReactNode }) => (
  <html lang="ko">
    <head>
      <HeadContent />
      <link rel="stylesheet" href={appCss} />
    </head>
    <body>
      {children}
      <Scripts />
    </body>
  </html>
)

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'tanstack-start-react19-vite8' },
    ],
    // favicon 요청이 404 콘솔 오류를 만들지 않도록 빈 데이터 URL 을 쓴다(다른 Fixture 와 동일).
    links: [{ rel: 'icon', href: 'data:,' }],
  }),
  shellComponent: RootDocument,
})

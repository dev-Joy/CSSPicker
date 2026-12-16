# Third-Party Notices

CSSPicker 모노레포가 직접 의존하는 외부 오픈소스 목록입니다. 라이선스는 설치된 각 패키지 `package.json`의 `license` 필드를 확인해 기록했습니다(설치 버전 기준, 2026-12-04). 전이 의존성은 각 패키지의 라이선스 고지를 따릅니다.

## 런타임 의존성

| 패키지 | 버전 범위 | 설치 버전 | 라이선스 | 저장소 | 사용처 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `zod` | `^4.6.7` | 4.6.7 | MIT | https://github.com/colinhacks/zod | `@csspicker/shared`, `@csspicker/daemon`, `@csspicker/mcp-server` |
| `@jridgewell/trace-mapping` | `^0.3.31` | 0.3.31 | MIT | https://github.com/jridgewell/sourcemaps | `@csspicker/daemon` |
| `ws` | `^8.23.1` | 8.23.1 | MIT | https://github.com/websockets/ws | `@csspicker/daemon` (런타임), `@csspicker/mcp-server` (dev), `csspicker` (dev, 번들 포함) |
| `@modelcontextprotocol/sdk` | `^1.32.2` | 1.32.2 | MIT | https://github.com/modelcontextprotocol/typescript-sdk | `@csspicker/mcp-server` |
| `react` | `^19.3.1` | 19.3.1 | MIT | https://github.com/react/react | `@csspicker/extension` |
| `react-dom` | `^19.3.1` | 19.3.1 | MIT | https://github.com/react/react | `@csspicker/extension` |
| `@babel/parser` | `^7.29.17` | 7.29.17 | MIT | https://github.com/babel/babel | `@csspicker/vite-plugin` |
| `@babel/traverse` | `^7.29.0` | 7.29.18 | MIT | https://github.com/babel/babel | `@csspicker/vite-plugin` |
| `magic-string` | `^1.4.5` | 1.4.5 | MIT | https://github.com/Rich-Harris/magic-string | `@csspicker/vite-plugin` |

## 개발 의존성

| 패키지 | 버전 범위 | 설치 버전 | 라이선스 | 저장소 | 사용처 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `typescript` | `^6.0.3` | 6.0.3 | Apache-2.0 | https://github.com/microsoft/TypeScript | 루트 |
| `vitest` | `^5.1.2` | 5.1.2 | MIT | https://github.com/vitest-dev/vitest | 루트 |
| `@playwright/test` | `1.65.2` | 1.65.2 | Apache-2.0 | https://github.com/microsoft/playwright | 루트 (E2E) |
| `oxlint` | `^1.96.0` | 1.96.0 | MIT | https://github.com/oxc-project/oxc | 루트 |
| `oxfmt` | `^0.81.0` | 0.81.0 | MIT | https://github.com/oxc-project/oxc | 루트 |
| `@types/node` | `^22.20.7` | 22.20.7 | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped | 루트, `csspicker` |
| `@jridgewell/gen-mapping` | `^0.3.13` | 0.3.13 | MIT | https://github.com/jridgewell/sourcemaps | `@csspicker/daemon` |
| `@types/ws` | `^8.18.2` | 8.18.2 | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped | `@csspicker/daemon`, `@csspicker/mcp-server`, `csspicker` |
| `wxt` | `^0.21.5` | 0.21.5 | MIT | https://github.com/wxt-dev/wxt | `@csspicker/extension` |
| `@wxt-dev/module-react` | `^1.2.2` | 1.2.2 | MIT | https://github.com/wxt-dev/wxt | `@csspicker/extension` |
| `tailwindcss` | `^4.3.5` | 4.3.5 | MIT | https://github.com/tailwindlabs/tailwindcss | `@csspicker/extension` |
| `@tailwindcss/vite` | `^4.3.5` | 4.3.5 | MIT | https://github.com/tailwindlabs/tailwindcss | `@csspicker/extension` |
| `@types/react` | `^19.3.3` | 19.3.3 | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped | `@csspicker/extension` |
| `@types/react-dom` | `^19.3.0` | 19.3.0 | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped | `@csspicker/extension` |
| `happy-dom` | `^21.0.4` | 21.0.4 | MIT | https://github.com/capricorn86/happy-dom | `@csspicker/extension` |
| `fast-check` | `^4.11.0` | 4.11.0 | MIT | https://github.com/dubzzz/fast-check | 루트 (Property-based 퍼징 테스트) |
| `@types/babel__traverse` | `^7.28.0` | 7.28.0 | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped | `@csspicker/vite-plugin` |
| `vite` | `^8.4.1` | 8.4.1 | MIT | https://github.com/vitejs/vite | `@csspicker/extension`, `@csspicker/vite-plugin` (peer/dev), `csspicker` (dev, 빌드·프로젝트 런타임 동적 로드) |
| `@vitejs/plugin-react` | `^6.3.1` | 6.3.1 | MIT | https://github.com/vitejs/vite-plugin-react | `@csspicker/extension` (dev, embed IIFE 빌드) |

## E2E Fixture 의존성 (examples/)

`examples/` Fixture는 루트 워크스페이스와 분리 설치되며(각자 `package.json`·`pnpm-lock.yaml`), 아래 직접 의존을 E2E 대상 앱에서 사용합니다.

| 패키지 | 버전 범위 | 라이선스 | 저장소 | 사용처 |
| :--- | :--- | :--- | :--- | :--- |
| `react` | `18.3.1`, `19.3.1` | MIT | https://github.com/facebook/react | `vite-react18-mui-v5`, `vite-react19-shadcn-tw4`, `next16-react19-antd5`, `tanstack-start-react19-vite8`, `monorepo-pnpm-app` |
| `react-dom` | `18.3.1`, `19.3.1` | MIT | https://github.com/facebook/react | `vite-react18-mui-v5`, `vite-react19-shadcn-tw4`, `next16-react19-antd5`, `tanstack-start-react19-vite8`, `monorepo-pnpm-app` |
| `vite` | `^7.3.8`, `^8.4.2` | MIT | https://github.com/vitejs/vite | `vite-react18-mui-v5`, `vite-react19-shadcn-tw4`, `tanstack-start-react19-vite8`, `monorepo-pnpm-app` |
| `@vitejs/plugin-react` | `^5.2.0`, `^6.3.1` | MIT | https://github.com/vitejs/vite-plugin-react | `vite-react18-mui-v5`, `vite-react19-shadcn-tw4`, `tanstack-start-react19-vite8`, `monorepo-pnpm-app` |
| `tailwindcss` | `^4.3.5` | MIT | https://github.com/tailwindlabs/tailwindcss | `vite-react19-shadcn-tw4`, `tanstack-start-react19-vite8` |
| `@tailwindcss/vite` | `^4.3.5` | MIT | https://github.com/tailwindlabs/tailwindcss | `vite-react19-shadcn-tw4`, `tanstack-start-react19-vite8` |
| `@tanstack/react-start` | `^1.170.1` | MIT | https://github.com/TanStack/router | `tanstack-start-react19-vite8` |
| `@tanstack/react-router` | `1.171.0` | MIT | https://github.com/TanStack/router | `tanstack-start-react19-vite8` |
| `next` | `16.5.0` | MIT | https://github.com/vercel/next.js | `next16-react19-antd5` |
| `antd` | `^5.29.3` | MIT | https://github.com/ant-design/ant-design | `next16-react19-antd5` |
| `@ant-design/cssinjs` | `^2.2.0` | MIT | https://github.com/ant-design/cssinjs | `next16-react19-antd5` |
| `@ant-design/v5-patch-for-react-19` | `^1.0.3` | MIT | https://github.com/ant-design/v5-patch-for-react-19 | `next16-react19-antd5` |
| `@mui/material` | `^5.18.0` | MIT | https://github.com/mui/material-ui | `vite-react18-mui-v5` |
| `@emotion/react` | `^11.14.0` | MIT | https://github.com/emotion-js/emotion | `vite-react18-mui-v5` |
| `@emotion/styled` | `^11.14.1` | MIT | https://github.com/emotion-js/emotion | `vite-react18-mui-v5` |

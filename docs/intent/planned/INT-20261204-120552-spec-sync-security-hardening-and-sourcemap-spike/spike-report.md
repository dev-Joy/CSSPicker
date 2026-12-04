# T-07 역매핑 스파이크 리포트

- Intent: [INT-20261204-120552](intent.md)
- 실행일: 2026-12-05 (KST)
- 환경: macOS zsh, node v22.22.0, pnpm 10.26.1, 저장소 `/Users/dev-juhee/dev-Joy/CSSPicker`(읽기 전용)
- 하네스: `/private/var/folders/wn/nwdc6w8s6jvdlddhdrgq9clw0000gn/T/opencode/csspicker-spike` (저장소 밖, 완료 후 삭제)
- 브라우저 도구: **Playwright 1.65.2 + Chromium headless shell 159.0.8154.6** (하네스에만 설치, 10분 내 완료). 매트릭스 6종 모두 Playwright 사용, ego-browser 미사용(도구 우선순위 변경 지시 반영).

## 1. 요약

| 구분 | 결과 |
| :--- | :--- |
| 6매트릭스 클라이언트 `_debugStack` 역매핑 | **mapped 6 / fallback 0 / unmapped 0 (100%)** |
| `file:line` ground-truth 대조 | 6/6 일치 (`<div id="target">` 라인과 동일) |
| RSC 서버 프레임 | 경로 복원 5/5(웹팩: 원본 경로, 터보팩: `.next` 서버 청크), **원본 라인 매핑은 unverified** |
| `stacktrace-parser` 대체 가능성 | 표준·`webpack-internal` 프레임은 동등, **2단 `about://React/Server/…webpack-internal://` URI에서 스킴 손실** → 자체 파서 유지 권고 |
| `css-tree@3.2.1` gzip 증분(subset) | **+55.0KB** (raw +196.8KB) → 제안 임계 `≤50KB` 초과, T-08 판정 필요 |
| 프로덕션(보조) | Next 16 webpack `next build` 성공, `next start`에서 `_debugStack` **0건**(React production debug 정보 제거) |

- 모든 매트릭스에서 첫 사용자 프레임은 `Widget` 컴포넌트였고, 소스맵 역매핑 결과가 실제 `widget.tsx`의 `id="target"` 라인과 일치했다. **가짜 mapped 없음**.
- 실패·타임아웃 매트릭스는 없으며 20분 상한에 도달한 매트릭스도 없다.

## 2. 매트릭스 결과

공통 UI: `widget.tsx`(또는 Vite `src/widget.tsx`)의 `Widget` → `#target` div(ground truth), 내부에 `Badge` 중첩. Next는 `app/page.tsx`(서버) → `app/server-shell.tsx`(서버) → `app/widget.tsx`(`'use client'`) 구조.

| # | 앱 / 실제 설치 버전 | 모드 · 명령 · 포트 | `_debugStack` 원시 샘플(첫 사용자 프레임) | 파싱 프레임 수¹ | mapped / fallback / unmapped | 프레임 성격² | 해결 단계 | stack line → source line³ | ground truth 일치 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| M1 | Vite 8.4.1 + React 19.3.1 (`@vitejs/plugin-react` 6.3.1) | `vite --port 5173 --strictPort` · 5173 | `at Widget (http://localhost:5173/src/widget.tsx:21:45)` | 34 | **1 / 0 / 0** | uri-derived (`/src/`) | sourcemap (inline) | 21:45 → `src/widget.tsx:14:2` | ✅ line 14 |
| M2 | Next 15.5.29 + React 19.3.1 | `next dev -p 3001` (webpack 기본) · 3001 | `at Widget (webpack-internal:///(app-pages-browser)/./app/widget.tsx:29:95)` | 629 | **1 / 0 / 0** | uri-derived (`webpack-internal://`) | sourcemap (inline, eval) | 29:95 → `app/widget.tsx:16:2` | ✅ line 16 |
| M3 | Next 15.5.29 + React 19.3.1 | `next dev --turbopack -p 3002` · 3002 | `at Widget (http://localhost:3002/_next/static/chunks/_1b699f80._.js:34:385)` | 621 | **1 / 0 / 0** | sourcemap-required (청크) | sourcemap (external index map) | 34:385 → `app/widget.tsx:16:2` | ✅ line 16 |
| M4 | Next 15.5.29 + React 19.3.1 | RSC(서버 `page.tsx`→`server-shell.tsx`→클라이언트 `widget.tsx`) · 3001 | M2와 동일(`_debugStack` 존재) | 629 | **1 / 0 / 0** (클라이언트) | uri-derived | sourcemap (inline) | 29:95 → `app/widget.tsx:16:2` | ✅ line 16 |
| M5 | Next 16.5.0 + React 19.3.1 | `next dev -p 3003` (Turbopack 기본) · 3003 | `at Widget (http://localhost:3003/_next/static/chunks/_204244hhbx-ns._.js:32:384)` | 365 | **1 / 0 / 0** | sourcemap-required (청크) | sourcemap (external index map) | 32:384 → `app/widget.tsx:16:2` | ✅ line 16 |
| M6 | Next 16.5.0 + React 19.3.1 | `next dev --webpack -p 3004` · 3004 | `at Widget (webpack-internal:///(app-pages-browser)/./app/widget.tsx:28:95)` | 365 | **1 / 0 / 0** | uri-derived (`webpack-internal://`) | sourcemap (inline, eval) | 28:95 → `app/widget.tsx:16:2` | ✅ line 16 |

¹ 고유 `_debugStack` 문자열 전체를 자체 파서로 파싱한 프레임 수(라이브러리 포함). ² 지시된 `uri-derived` / `sourcemap-required` / `unmapped` 분류. ³ 소스맵 결과의 column은 0-based, 원본 `<div` 시작 column은 1-based 3 → `col 2`와 일치. Vite는 `widget.tsx` 14행, Next는 `'use client'`·import 때문에 16행이 `id="target"` 라인이다(파일 실측).

### 2.1 ground-truth 대조 상세

| # | 소스 파일 | `id="target"` 라인 | 첫 사용자 프레임 라인(변환 좌표) | 역매핑 라인 | 판정 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| M1 | `apps/vite19/src/widget.tsx` | 14 (`  <div id="target" …>`) | 21 | 14 | 일치 |
| M2/M4 | `apps/next15/app/widget.tsx` | 16 | 29 | 16 | 일치 |
| M3 | `apps/next15/app/widget.tsx` | 16 | 34 | 16 | 일치 |
| M5 | `apps/next16/app/widget.tsx` | 16 | 32 | 16 | 일치 |
| M6 | `apps/next16/app/widget.tsx` | 16 | 28 | 16 | 일치 |

- 라인 번호가 **번들 좌표**인 경우(M3/M5 청크, M2/M4/M6 webpack eval)와 원본 모듈 좌표인 경우(M1 `/src/`)를 구분해 기록했다. M1도 Vite 변환 좌표(21)이므로 소스맵이 필요했다.
- `mapped` 판정은 ① 원본 파일 실존(realpath, projectRoot 내부) ② 역매핑 라인 == ground-truth 라인을 모두 만족할 때만 부여했다.

### 2.2 소스맵 수집·응답 요약

| # | `page.on('response')` JS 응답 | `.map` 응답 | 인라인 맵 | 외부 맵 | 비고 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| M1 | 11 | 0 | 11 | 0 | Vite 모듈마다 `sourceMappingURL=data:…base64` |
| M2 | 4 청크 | 0 | 190 (eval 블록) | 0 | webpack `eval-source-map` |
| M3 | 16 청크 | 0 | 0 | 10 | 브라우저는 `.map` 미요청, 청크의 `sourceMappingURL`을 Node fetch |
| M4 | 4 청크 | 0 | 190 | 0 | M2와 동일 캡처(같은 앱/서버) |
| M5 | 16 청크 | 0 | 0 | 13 | Turbopack 외부 index map |
| M6 | 4 청크 | 0 | 211 | 0 | webpack `eval-source-map` |
| P1(보조) | 5 | 0 | 0 | 0 | 프로덕션 — `_debugStack` 자체가 없음 |

- 외부 맵은 청크 본문의 `//# sourceMappingURL=…` 정규식 추출 → `TraceMap`/`FlattenMap`에 주입했다. Turbopack 맵은 `sources`가 빈 **index map(`sections`)** 이라 `TraceMap`이 거부하며, `@jridgewell/trace-mapping`의 `FlattenMap`이 필요했다(중요 구현 포인트).
- 인라인 맵은 base64 페이로드 뒤에 webpack eval 문자열의 이스케이프 문자가 붙어 JSON 파싱이 깨질 수 있어, `^[A-Za-z0-9+/]+={0,2}`로 base64 구간만 잘라 디코드했다.

## 3. 정규화 규칙 검증

| 가설 | 실측 | 판정 |
| :--- | :--- | :--- |
| Vite `/@fs/` 제거 | 이번 구성(plugin-react, 프로젝트 내부 모듈)에서는 `/@fs/` 프레임 **미관측** | `unverified(패턴 미관측)` |
| Vite `/src/…` 경로 + 쿼리/해시 제거 | `/src/widget.tsx` 경로는 URI에서 직접 확보. 좌표는 변환 좌표(21)라 **소스맵 필요** | 경로=URI, 좌표=sourcemap |
| Next15 `webpack-internal:///(…)/./` 제거 | `webpack-internal:///` + `(app-pages-browser)/` + `./` 제거로 `app/widget.tsx` 확보. 단, 라인은 변환 좌표(29)라 **스킴 제거만으로는 불충분** | 경로=스킴 제거, 좌표=sourcemap |
| Turbopack `[project]/` 제거 | Next 15.5.29·16.5.0 Turbopack dev 클라이언트 스택은 `[project]/`가 아니라 `http://localhost:<port>/_next/static/chunks/*.js` + 외부 index map이었다 | **가설 기각(버전 차이)** |
| RSC `rsc://React/Server/file:///…` 2단 스킴 제거 | 실제 프리픽스는 `about://React/Server/`였다. webpack: `about://React/Server/webpack-internal:///(rsc)/./app/server-shell.tsx?4` → `app/server-shell.tsx` 복원. Turbopack: `about://React/Server/file:///…/.next/server/chunks/ssr/….js?4` → `.next` 서버 청크만 복원 | 2단 제거 자체는 유효, **literal `rsc://` 미관측** |
| 쿼리/해시 제거 | RSC의 `?4`·`?5` 토큰은 라인 번호로 입증되지 않는 **불명 토큰**이었다(동일 파일에서 4/5/6 혼재). 라인으로 사용하면 오판 위험 | `?` 절단은 경로 복원에만 사용, 좌표로 사용 금지 |
| Next16 차이 | 클라이언트 스택 스킴은 Next15와 동일(webpack-internal / 청크 HTTP). 차이는 ① Turbopack 기본 ② 인라인 eval 맵 수(211 vs 190) ③ 프로덕션 debug 정보 제거 | 매트릭스 구성 유지, 스킴 동일 |

- **RSC 서버 프레임 한계**: M2/M4/M6은 원본 모듈 경로까지 복원됐지만 좌표는 변환 좌표/불명 토큰이라 원본 라인 대조가 불가했다(`coordinateReliable=false`). M3/M5는 `.next` 서버 청크 경로만 확보되어 원본 소스 역매핑에는 **서버 청크 소스맵**이 별도로 필요하다(이번 스파이크 미적용). 따라서 RSC 서버 프레임은 `fallback`(경로만)으로 취급하고 **mapped로 표기하지 않았다**.
- M4는 클라이언트 `_debugStack`이 존재했다(0건 아님). `_debugInfo`도 `{name, env:"Server", owner}` 형태로 존재했으나 스택은 없었다. 따라서 `unverified(설계상 부재)`는 아니며, 서버 프레임의 **좌표**만 unverified다.

## 4. `stacktrace-parser@0.1.11` vs 자체 파서

실제 M1~M6 원시 스택(고유 문자열)으로 비교했다. `stacktrace-parser`는 `lineNumber` 필드를 사용한다.

| # | 고유 스택 | 자체 파서 프레임 | stacktrace-parser 프레임 | 첫 사용자 프레임 동일 | 비고 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| M1 | 5 | 34 | 34 | 5/5 | 완전 동등 |
| M2 | 45 | 629 | 646 | 3/45 | +17: `<anonymous>` 프레임 포함, RSC 2단 URI 손실 |
| M3 | 45 | 621 | 638 | 45/45 | +17: `<anonymous>` 포함 |
| M4 | 45 | 629 | 646 | 3/45 | M2와 동일 |
| M5 | 44 | 365 | 365 | 44/44 | 동등 |
| M6 | 44 | 365 | 365 | 2/44 | RSC 2단 URI 손실 |

### 4.1 URI 스킴 보존 표

| 스킴 | 관측 매트릭스 | 자체 파서 | stacktrace-parser | 비고 |
| :--- | :--- | :--- | :--- | :--- |
| `http(s)://` | M1~M5 | 보존 | 보존 | line/column 동일 |
| `webpack-internal://` | M2/M4/M6 | 보존 | 보존 | line/column 동일 |
| `about://React/Server/` + `webpack-internal:///(rsc)/…` | M2/M4/M6 | **보존** | **손실** — `rsc)/./app/server-shell.tsx?4`로 절단 | 괄호 `(rsc)`를 인자로 오인 |
| `about://React/Server/` + `file:///…/.next/…` | M3/M5 | 보존 | 보존 | — |
| `[project]/` | 없음 | — | — | `unverified(패턴 미관측)` |
| `/@fs/` | 없음 | — | — | `unverified(패턴 미관측)` |
| literal `rsc://` | 없음 | — | — | 실제는 `about://React/Server/` |

- 표준 Vite·webpack 클라이언트 프레임에서는 두 파서의 `file/line/column`이 동일했다.
- 그러나 ① 2단 RSC URI에서 stacktrace-parser가 스킴을 잃고, ② `<anonymous>`(라인 없음) 프레임을 추가하며, ③ 첫 사용자 프레임 선택 결과가 RSC 스택에서 달라진다. `file:line:column` 역매핑의 입력으로는 **자체 파서 유지가 안전**하다(T-08 판정용 근거).

## 5. `css-tree@3.2.1` content script 번들 증분

esbuild 0.28.2, `bundle:true`, `minify:true`, `platform:"browser"`, `format:"iife"`, `target:"es2022"` (WXT content 번들과 유사한 minify·target). gzip level 9.

| 엔트리 | raw bytes | gzip bytes | gzip KB | baseline 대비 gzip |
| :--- | ---: | ---: | ---: | ---: |
| baseline(빈 엔트리) | 82 | 98 | 0.1 | — |
| **subset `import { parse, generate, walk }`** | 201,614 | 56,403 | 55.1 | **+55.0KB** |
| namespace `import * as csstree` | 201,614 | 56,403 | 55.1 | +55.0KB |
| subset raw 증분 | — | — | — | +196.8KB |

- esbuild 트리셰이킹 결과 subset과 namespace가 동일했다(사용 API가 동일해 namespace도 필요한 부분만 포함).
- **T-08 판정 근거는 subset 수치(+55.0KB gzip)** 로 한다. 제안 임계 `≤50KB 채택`을 초과하고 `≤35KB 재검토`도 초과한다. 따라서 현 임계 기준으로는 **채택 보류/경량 파서 폴백(E-05)** 쪽이며, 최종 판정은 T-08에서 한다. 실제 content script 번들은 다른 의존성이 섞여 절대 크기가 달라질 수 있으므로 증분만 비교해야 한다.

## 6. unverified · 실패 · 한계

| 항목 | 상태 | 사유 / 시도 / 근거 |
| :--- | :--- | :--- |
| `[project]/` URI | `unverified(패턴 미관측)` | Next 15.5.29/16.5.0 Turbopack dev 클라이언트 스택은 청크 HTTP URL이었다. `grep`로 수집 스택 전체에서 `[project]/` 0건 |
| `/@fs/` URI | `unverified(패턴 미관측)` | 프로젝트 내부 모듈만 사용. `/@fs/` 프레임 0건 |
| literal `rsc://` | `unverified(패턴 미관측)` | 실제 RSC 프리픽스는 `about://React/Server/`. `rsc://` 프레임 0건 |
| RSC 서버 프레임 원본 라인 | `unverified(좌표 불명)` | 경로는 복원(webpack: 원본, Turbopack: `.next` 청크). `?4/?5/?6` 토큰이 라인으로 입증되지 않아 mapped 금지. 서버 청크 소스맵 미적용 |
| 프로덕션 역매핑 | `unverified(설계상 불가)` | Next16 webpack `next build` 성공 → `next start -p 3005` 캡처. 체인 45개 중 `_debugStack` 0, `_debugInfo` 0. React production이 debug 정보를 제거하므로 소스맵 이전에 입력이 없음 |
| Next15/16 Turbopack 프로덕션 빌드 | 미수행(선택) | 보조 1회는 Next16 webpack만 수행. Turbopack `next build`는 범위 밖 |
| 매트릭스 실패/타임아웃 | 없음 | 6/6 캡처 성공, 매트릭스별 20분 상한 미도달. 브라우저 콘솔 에러 0, 페이지 에러 0 |

- 캡처 실패가 없어 ego-browser 폴백은 발동하지 않았다(Playwright 1순위 지시).
- `next build` 로그 마지막 20줄 요지: `✓ Compiled successfully in 1641ms`, `✓ Generating static pages (3/3)`, `Exit 0`.

## 7. 환경 검증 · 재현성

| 항목 | 확인 결과 |
| :--- | :--- |
| CLI 플래그 | Next15: `--turbopack` 있음, `--webpack` 없음(webpack 기본). Next16: `--turbopack`·`--webpack` 모두 있음 |
| 포트 | 캡처 시작 전 `lsof -nP -iTCP:5173,3001,3002,3003,3004 -sTCP:LISTEN` 0줄(순차 캡처) |
| 설치 버전(D-13 대조) | vite 8.4.1, next 15.5.29 / 16.5.0, react·react-dom 19.3.1, @vitejs/plugin-react 6.3.1 — **D-13 값과 정확히 일치(E-15 차이 없음)** |
| Vite 플러그인 호환 | `@vitejs/plugin-react@6.3.1` (peer: vite ^8.0.0), 설치·dev 기동 정상 |
| Next16 부수 변경 | 하네스 `apps/next16/tsconfig.json`에 `.next/dev/types` 추가·`jsx: react-jsx` 자동 변경, 하네스에 `AGENTS.md` 생성 — **저장소 밖 하네스에만 발생** |

재현 명령(요지, 하네스 기준):

```bash
# 설치 (앱별 독립, lock 충돌 방지)
(cd apps/vite19 && pnpm install --ignore-workspace)
(cd apps/next15 && pnpm install --ignore-workspace)
(cd apps/next16 && pnpm install --ignore-workspace)
(cd scripts   && pnpm install --ignore-workspace && pnpm exec playwright install chromium)

# 매트릭스별: 서버 기동 → 캡처 → 분석
pnpm exec vite --port 5173 --strictPort
node scripts/capture.mjs M1 http://localhost:5173/ "$PWD/apps/vite19" "$PWD/out"
node scripts/analyze.mjs M1 "$PWD/apps/vite19" http://localhost:5173/ "$PWD/out"
# Next: next dev [--turbopack|--webpack] -p <port> 후 동일 capture/analyze
```

## 8. 잔여물 정리 확인

| 항목 | 확인 |
| :--- | :--- |
| 서버 프로세스 | `lsof -nP -iTCP:5173,3001,3002,3003,3004,3005 -sTCP:LISTEN` → **0줄** |
| 하네스 | `rm -rf /private/var/folders/wn/nwdc6w8s6jvdlddhdrgq9clw0000gn/T/opencode/csspicker-spike` (리포트 작성 후 삭제) |
| 저장소 변경 | 본 리포트 1개만 추가. 기존 T-06 WIP(`.oxlintrc.json`·`package.json` 수정, `scripts/` untracked)는 **미접촉** |
| 저장소 의존성/lockfile | 변경 0건(모든 설치·Playwright 브라우저는 하네스/사용자 캐시에만) |

## 9. T-08 인계 메모

1. §6.6.2 정규화는 ① `about://React/Server/` 선제거 ② webpack-internal/`(rsc)/`/`./` 제거 ③ Vite `/src/`·`/@fs/` 처리 ④ **Turbopack은 URI 정규화가 아니라 청크 `sourceMappingURL` + `FlattenMap`(index map) 경로가 필수**임을 반영해야 한다.
2. `stacktrace-parser`는 표준 프레임에서 동등하지만 2단 RSC URI에서 스킴을 잃으므로, 자체 파서 유지(또는 RSC URI 보존 래퍼)가 안전하다.
3. `css-tree`는 subset gzip +55.0KB로 제안 임계 50KB를 초과한다. 채택 시 E-05(경량 파서 폴백) 검토가 필요하다.
4. 프로덕션은 `_debugStack` 부재로 역매핑 자체가 불가하므로, 기능은 dev/소스맵 존재 환경으로 범위를 명시해야 한다.

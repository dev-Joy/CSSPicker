# Agent Instructions

> 본 문서는 `CSSPicker` pnpm 모노레포의 **최소 검증·운영 규약**만 정의합니다. 전역 `AGENTS.md`의 공통 절차는 재서술하지 않으며 그대로 따릅니다.

## 1. 검증 명령 (저장소 루트 기준)

| 목적 | 명령 | 실행 대상 |
| :--- | :--- | :--- |
| 린트 | `pnpm lint` | `oxlint` (`.oxlintrc.json`) |
| 포맷 | `pnpm format` / `pnpm format:check` | `oxfmt` |
| 타입 | `pnpm typecheck` | `pnpm -r typecheck` (`tsconfig.base.json`) |
| 테스트 | `pnpm test` | `pnpm -r test` (`vitest`, E2E는 `Playwright`) |
| 빌드 | `pnpm build` | `pnpm -r build` |

- 참고: 모노레포 초기화 시 루트 `package.json`의 `devDependencies`에 `oxlint`·`oxfmt`를 추가합니다.

## 2. 파일 인코딩 및 줄바꿈 규칙

- 모든 텍스트 파일은 **UTF-8 (No BOM)**·**순수 LF**·파일 끝 개행·2-space 들여쓰기를 사용합니다(`.editorconfig`·`.gitattributes`가 SSOT).

## 3. 작업 원칙

- **Surgical Changes**: 요청된 범위만 최소 수정하고 무관한 코드·설정은 변경하지 않습니다.
- **제3자 오픈소스 고지**: 신규 외부 오픈소스 라이브러리·폰트를 도입할 경우 루트 `THIRD_PARTY_NOTICES.md`에 라이선스 고지를 기록합니다.
- **Spec/Plan Gate**: `docs/intent/` 연계 작업은 Spec/Plan Gate를 선행 통과한 뒤 구현에 착수합니다.

## 4. 코드 컨벤션

1. **패키지 의존 방향**: `packages/shared` ← `daemon`·`mcp-server`·`extension` 단방향입니다. `shared`는 `zod` 외 런타임 의존성을 두지 않고, `extension`은 Node 내장 모듈을 import하지 않습니다. `mcp-server`는 데몬과 HTTP로만 통신하며 큐를 직접 조작하지 않습니다.
2. **공유 계약 변경 순서**: 스키마 변경은 `docs/intent/planned/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6을 먼저 갱신한 뒤 `packages/shared`에 반영합니다. 다른 패키지에서 계약 타입을 재정의하지 않고 `@csspicker/shared`에서 import합니다.
3. **TS 문법 제약**: `enum`·`namespace` 대신 `as const` 유니언을 사용합니다(`erasableSyntaxOnly`). 타입 전용 import는 `import type`을 사용합니다(`verbatimModuleSyntax`). Node 대상 패키지(`shared`·`daemon`·`mcp-server`)는 상대 경로 import에 `.js` 확장자를 붙입니다(`NodeNext`).
4. **export 규칙**: named export를 기본으로 합니다. 예외는 WXT entrypoint(`defineBackground`·`defineContentScript` 등)의 default export입니다.
5. **파일 명명·테스트 위치**: React 컴포넌트는 `PascalCase.tsx`, 그 외는 `kebab-case.ts`를 사용합니다. 단위 테스트는 대상 옆 `*.test.ts(x)`, E2E는 루트 `e2e/`에 둡니다.
6. **보안 불변 규칙**: 페어링 토큰을 로그·stdout·커밋에 남기지 않습니다(대화형 TTY 1회 출력만 허용). `~/.csspicker/runtime.json`은 권한 `0600`으로 생성하고, 데몬은 `127.0.0.1`에만 바인딩합니다.
7. **검증 범위**: 단일 패키지 수정은 `pnpm --filter <pkg> test`, `packages/shared` 수정은 전체 `pnpm test`·`pnpm typecheck`를 실행합니다.

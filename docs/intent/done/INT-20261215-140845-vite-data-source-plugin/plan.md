# Plan: 개발 서버 빌드 타임 data-source 속성 주입 Vite 플러그인 및 1순위 소스 매핑 연동
- Intent: [INT-20261215-140845](intent.md) | Tier: 3 | 작성일: 2026-12-15
- Intent updated_at: 2026-12-15T14:19:51+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **선정 등급**: **Tier 3 (Strict)**
- **근거**:
  1. 신규 워크스페이스 패키지(`packages/vite-plugin`, `@csspicker/vite-plugin`) 신설 및 외부 AST 변환 의존성(`@babel/parser`, `@babel/traverse`, `@types/babel__traverse`, `magic-string`) 도입, `THIRD_PARTY_NOTICES.md`·`.oxlintrc.json`·`scripts/verify-invariants.mjs` 거버넌스 변경 포함.
  2. 공개 공유 계약 변경: `@csspicker/shared`의 `SourceResolutionSchema`에 `'dataSource'` 추가(`docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.1 선행 갱신 필수, `AGENTS.md §4.2`·`§4.7`).
  3. 다중 패키지 교차 영향(`shared` + `vite-plugin` + `extension` + `daemon`) 및 보안 경계(`relPath` path traversal 다층 방어) 포함.

## 2. 실행 순서 (Steps)
1. **Step 1 — 공유 계약 문서 선행 갱신 및 `@csspicker/shared` 스키마 확장 (FR-05)**
   - 대상: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.1, `packages/shared/src/schemas/source-location.ts:7-26`, `packages/shared/src/schemas/react-target.test.ts:47-52`.
   - 내용: §6.1.1에 `'dataSource'`를 먼저 반영한 뒤 `SourceResolutionSchema`에 `'dataSource'`를 추가하고 테스트를 5종으로 갱신한다(`zod` 외 런타임 의존성 추가 금지).
   - 검증: `pnpm --filter @csspicker/shared test && pnpm --filter @csspicker/shared typecheck`
   - 롤백: `git checkout -- docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md packages/shared/`

2. **Step 2 — `@csspicker/vite-plugin` 패키지 스캐폴딩 및 핵심 변환 구현 (FR-01~FR-04)**
   - 대상: `packages/vite-plugin/package.json`, `packages/vite-plugin/tsconfig.json`, `packages/vite-plugin/src/index.ts`, `packages/vite-plugin/src/transform-jsx.ts`, `packages/vite-plugin/src/index.test.ts`, `packages/vite-plugin/src/transform-jsx.test.ts` (신규).
   - 내용:
     - `pnpm-workspace.yaml:1-3`(`packages/*`) 및 `tsconfig.base.json:1-13`(NodeNext ESM, `strict`, `verbatimModuleSyntax`, `erasableSyntaxOnly`) 규약에 맞춰 패키지를 구성한다.
     - `csspickerDataSourcePlugin(options?)`에 `apply: 'serve'`, `enforce: 'pre'`, `configResolved`(`config.root` 캡처, `process.cwd()` 금지)를 구현한다.
     - `.tsx`/`.jsx` 메모리 변환(`@babel/parser`, `@babel/traverse`, `magic-string`)으로 내장 JSX 여는 태그에 `data-source="<relPath>:<line>:<column>"`을 주입하고, `Fragment`/`React.Fragment`/`<>`·커스텀 컴포넌트·기존 `data-source` 보유 태그를 제외한다.
     - `relPath` POSIX 정규화 및 `isAbsolute`/`..`/`\u0000` 스킵 방어, 파싱 오류 시 `null` 반환을 구현한다.
     - 단위 테스트 + 실제 Vite serve/build 비교 통합 테스트(원본 파일 무수정·`vite build` 미주입 확인)를 작성한다.
   - 검증: `pnpm --filter @csspicker/vite-plugin test && pnpm --filter @csspicker/vite-plugin typecheck && pnpm --filter @csspicker/vite-plugin build`
   - 롤백: `rm -rf packages/vite-plugin` 및 `pnpm-lock.yaml` 원복

3. **Step 3 — `@csspicker/extension` 1순위 `data-source` 해석 및 폴백 연동 (FR-06, FR-07)**
   - 대상: `packages/extension/lib/fiber/resolve-react-target.ts:20-80,174-242`, `packages/extension/lib/pick/run-pick.ts:72-91,106-155`, `packages/extension/lib/main-world/install.ts:223-224` 및 인접 `*.test.ts`.
   - 내용:
     - `resolveReactTarget` 최상단에서 `element.closest('[data-source]')`를 조회하고 `@csspicker/shared`의 `parseSourceLocation`(`packages/shared/src/normalize/source-location-format.ts:13-35`)을 재사용해 파싱한다.
     - `relPath` 안전성 검사(`..`, 절대 경로, `\u0000`, `line < 1`) 통과 시 `location.source = 'dataSource'`를 채택하고, 미존재·부정형 시 기존 `_debugSource` → `_debugStack` → `_debugInfo` → `unresolved` 경로로 폴백한다.
     - Fiber가 함께 존재하면 `componentName`·`ownerChain`·`fiberKey`를 보강하고, 비-Fiber 요소 + `data-source` 단독 성공 시 `run-pick.ts`·`install.ts`의 `ReactTargetSchema` 및 `fiberFound` 계약을 검증한다(Node 내장 모듈 import 금지 준수).
   - 검증: `pnpm --filter @csspicker/extension test && pnpm --filter @csspicker/extension typecheck`
   - 롤백: `git checkout -- packages/extension/`

4. **Step 4 — `@csspicker/daemon` 파이프라인 연동 및 경로 방어 회귀 테스트 (FR-08)**
   - 대상: `packages/daemon/src/pipeline/change-pipeline.ts:46-50,97-98,140,191,228-274,419-423,454-528` 및 인접 테스트, `packages/daemon/src/anchor/code-anchor-verifier.ts:945`, `packages/daemon/src/anchor/definition-location-resolver.ts:169`, `packages/daemon/src/isolation/workspace-isolation-filter.ts:452` 연동 테스트.
   - 내용:
     - `location.source === 'dataSource'` 입력이 `reverseMap`/`remapLocal`을 호출하지 않고 `normalizeBundlerPath`·`hasParentSegment`·`judgeProtection`·`isWithinRoot`·`resolveCandidates`를 거쳐 정상 앵커 검증되는 테스트와, `../`·보호 경로·루트 이탈 경로가 `path-outside-project-root`로 차단되는 보안 회귀 테스트를 추가한다(필요 시 최소 보정).
     - 기존 `sourcemap-resolver.ts:1-60,138-272` 폴백 테스트 회귀 없음을 확인한다.
   - 검증: `pnpm --filter @csspicker/daemon test && pnpm --filter @csspicker/daemon typecheck`
   - 롤백: `git checkout -- packages/daemon/`

5. **Step 5 — 거버넌스·라이선스·불변량 동기화 (FR-09)**
   - 대상: `THIRD_PARTY_NOTICES.md:1-57`, `.oxlintrc.json`, `scripts/verify-invariants.mjs:10-22,63-70`.
   - 내용:
     - `THIRD_PARTY_NOTICES.md`에 `@babel/parser`, `@babel/traverse`, `@types/babel__traverse`, `magic-string` 라이선스 고지를 추가한다.
     - `.oxlintrc.json`에 `packages/vite-plugin/src/**/*.ts` 제한 규칙 override를 추가한다.
     - `scripts/verify-invariants.mjs`의 `CWD_SCAN_DIRS`, `DUP_SCAN_DIRS`, `INNER_HTML_SCAN_DIRS`에 `packages/vite-plugin/src`를 등록한다.
   - 검증: `pnpm lint && pnpm format:check`
   - 롤백: `git checkout -- THIRD_PARTY_NOTICES.md .oxlintrc.json scripts/verify-invariants.mjs`

6. **Step 6 — 전체 모노레포 통합 검증 및 정합성 리뷰**
   - 내용: 전체 타입체크·린트·포맷·단위/통합 테스트·빌드를 실행하고 `zAgent-conformance-reviewer` 2-pass 정합성 검증을 완료한다.
   - 검증: `pnpm lint && pnpm format:check && pnpm typecheck && pnpm test && pnpm build`
   - 롤백: 미통과 단계로 회귀(최대 3회 루프)

## 3. Intent 태스크 매핑
- `intent.md` 현재 상태: `T-01 [P2] (착수 시 분해 예정)` (단일 플레이스홀더 태스크, 착수 시 아래 Step별 원자 태스크로 분해 예정)
| Intent 태스크 | Plan Step | 대응 FR / AC | 비고 |
| :--- | :--- | :--- | :--- |
| `T-01` (착수 시 분해) | Step 1 ~ Step 6 전체 | FR-01~FR-09 / AC-01~AC-09 | `planned → active` 전이 시 Step 1~6을 `T-01`~`T-06`으로 분해 권장 |

## 4. 검증 계획 (DoD)
- **정합성 게이트 (§A 기록 4필드)**:
  `게이트: 필수(하드) / 근거: ① Tier 3 · ② 공개 계약 변경(@csspicker/shared SourceResolutionSchema) · ④ 보안(path traversal relPath 방어) / 방식: 2-pass / 미검증: 해당 없음`
- **자동 검증 명령 (전부 Exit 0 필수, `AGENTS.md §4.7` 준수)**:
  1. 린트·불변량·문서 정합성: `pnpm lint` (`oxlint && pnpm lint:invariants && node scripts/verify-docs.mjs`)
  2. 포맷 검사: `pnpm format:check` (`oxfmt --check packages scripts`)
  3. 전체 타입체크: `pnpm typecheck` (`pnpm -r typecheck`)
  4. 전체 테스트: `pnpm test` (`pnpm -r test`)
  5. 전체 빌드: `pnpm build` (`pnpm -r build`)
- **브라우저 검증 (Tier 3 F-E 해당 시)**:
  - Vite + React dev fixture에 `@csspicker/vite-plugin`을 적용한 상태에서 `ego-browser` → `Aside MCP` → `Playwright` 우선순위로 실제 DOM의 `data-source` 속성 주입 및 인스펙터 1순위 해석(콘솔 에러 0건)을 확인한다. 브라우저 런타임 미가용 시 사유와 단위/Vite 통합 테스트 대체 근거를 보고한다.
- **환경 기준**: `pnpm@10.26.1`, `node >=22.12`, `typescript: "^6.0.3"`, `vitest: "^5.1.2"`, `oxlint: "^1.96.0"`, `oxfmt: "^0.81.0"`, `@types/node: "^22.20.7"`, UTF-8(No BOM)·순수 LF.

## 5. 리스크 · 파급
| 리스크 / 제약 | 영향 범위 | 완화 및 대응 전략 |
| :--- | :--- | :--- |
| `packages/shared` `SourceResolutionSchema` 변경 파급 | `shared`, `extension`, `daemon`, `mcp-server` | `spec.md` §6.1.1 선행 갱신(`AGENTS.md §4.2`) + 전체 `pnpm typecheck`·`pnpm test` 실행(`AGENTS.md §4.7`) |
| `@babel/traverse` Node 22 ESM default export 불일치 | `packages/vite-plugin` | `const traverseFn = typeof traverse === 'function' ? traverse : traverse.default` 방어 래퍼 + Node 22 Vitest 실실행 |
| `process.cwd()` 사용 시 불변량 위반(`scripts/verify-invariants.mjs`) | `packages/vite-plugin/src` | Vite `configResolved`의 `config.root`만 사용하고 `CWD_SCAN_DIRS`에 등록해 자동 차단 |
| `relPath` 경로 탐색(`../`, 절대 경로, `\u0000`) 우회 | `vite-plugin`, `extension`, `daemon` | 3계층 방어(플러그인 주입 스킵 + Extension 파싱 거부·폴백 + Daemon `hasParentSegment`/`judgeProtection`/`isWithinRoot`) |
| 프로덕션 빌드 오염 또는 원본 파일 변조 | 사용자 Vite 프로젝트 | `apply: 'serve'` 고정 + 메모리 `magic-string` 변환 + Vite build 통합 테스트로 `data-source` 0건 검증 |
| 제3자 라이선스 고지 누락(`AGENTS.md §3`) | `THIRD_PARTY_NOTICES.md` | Step 5에서 `@babel/parser`·`@babel/traverse`·`@types/babel__traverse`·`magic-string` 동시 등재 |
| 범위 이탈 위험(`D-01`·`D-02` 및 `범위 밖·전제`) | 그룹 1/3/4 intent | 1차는 Vite + React(`.tsx`/`.jsx`)만 구현하고 `npx` Zero-Config 래핑(`INT-20261215-140847`)·Vue/Svelte·기존 완료 기반 재구현 금지 |

## 6. 실행 흐름
```mermaid
flowchart TD
  S1["Step 1: spec §6.1.1 및 shared SourceResolutionSchema 확장"]
  S2["Step 2: @csspicker/vite-plugin 신설 및 JSX 변환·경로 방어 구현"]
  S3["Step 3: extension 1순위 data-source 조회 및 Fiber 폴백 연동"]
  S4["Step 4: daemon change-pipeline 연동 및 경로 방어 회귀 테스트"]
  S5["Step 5: THIRD_PARTY_NOTICES · .oxlintrc · verify-invariants 동기화"]
  S6["Step 6: 전체 lint/format/typecheck/test/build 검증"]
  REV["zAgent-conformance-reviewer 2-pass 정합성 검증"]
  DONE["완료 보고 및 사용자 확인 대기"]

  S1 --> S2
  S1 --> S3
  S1 --> S4
  S2 --> S5
  S3 --> S6
  S4 --> S6
  S5 --> S6
  S6 --> REV
  REV -->|"PASS / PASS_WITH_NOTES"| DONE
  REV -->|"FAIL (최대 3회 루프)"| S2
```

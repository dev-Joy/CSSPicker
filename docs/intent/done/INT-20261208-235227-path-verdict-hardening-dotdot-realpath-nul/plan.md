# Plan: 경로 판정 하드닝 — `..` 거부·RealPath 브랜딩·NUL 거부

- Intent: [INT-20261208-235227](intent.md) | Tier: 3 | 작성일: 2026-12-09
- Intent updated_at: 2026-12-08T23:55:27+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정

- **Tier 3 (Strict)** — 사전 등급(Tier 3)을 교차 검증해 유지한다.
  - 변경 대상이 데몬 경로 판정의 공용 심볼(`isWithinRoot` — 프로덕션 13행/14호출 + 테스트 51행, `normalizeBundlerPath` — 파이프라인 경로 정규화)이며, 시그니처(브랜드 타입)와 동작(거부 규칙)이 함께 바뀐다.
  - 보안 경계 함수의 판정 강화 + 퍼징 계약 단언 전환이라 회귀 파급이 넓고, 실패 시 경로 탈출 방어 또는 정상 경로 판정이 동시에 깨질 수 있다.
  - `[배포·계약 자산 경로]`(`scripts/`·`config/`·루트 래퍼) 변경은 없다.
- 상향/하향 여지: 하향 없음. 구현 중 `packages/shared` 계약 또는 다른 패키지 계약 변경이 필요해지면 범위 초과로 판단해 `zAgent-code-planner`로 회귀한다.

## 2. 실행 순서 (Steps)

1. 기준선 고정: `isWithinRoot('/root/proj/../../../etc/passwd', '/root/proj')`가 현재 `true`임을 재현하는 단위 테스트를 `path/path-candidates.test.ts`의 `isWithinRoot` 블록(`:148-213`)에 먼저 추가하고 red를 확인한다(AC-1 기준선).
2. 브랜드 정의: `path/path-candidates.ts`에 `declare const realPathBrand: unique symbol`, `type RealPath`, `asRealPath()`, 로컬 `hasParentSegment()`를 추가하고 `isWithinRoot` 두 인자를 `RealPath`로 좁힌다. `normalizeForCompare`는 변경하지 않는다.
3. 거부 로직: `target`/`root` 정규화 결과에 `..` 세그먼트가 있으면 `false`를 반환한다(빈 값 검사 다음, 동일 경로 검사 이전). throw·예외 없이 boolean만 반환한다.
4. 호출처 래핑(프로덕션): `path-candidates.ts:201`, `change-pipeline.ts:417`, `next-eval-sourcemap-resolver.ts:250`·`:498`, `project-root-resolver.ts:124`·`:128`, `workspace-isolation-filter.ts:167`·`:205`·`:225`·`:244`·`:250`·`:265`·`:523`의 인자를 `asRealPath(...)`로 감싼다. 분기 조건·비교 순서는 그대로 둔다.
5. 테스트 래핑(기계적): `path-candidates.test.ts`(31호출)·`path-candidates.fuzz.test.ts`(20호출)의 인자를 `asRealPath(...)`로 감싼다. 기대값(boolean)은 바꾸지 않는다. `pnpm --filter @csspicker/daemon typecheck`로 문자열 직접 전달 0건을 확인한다.
6. NUL 거부 3지점(`bundler-path-normalizer.ts`): `:69` `trim()` 직후 raw 선검사, `classify`(`:37-58`) 진입부 검사, HTTP 분기 project-relative 반환(`:88-89`) 직전 검사. 모두 `null` 반환이다.
7. NUL 회귀 테스트: `bundler-path-normalizer.fuzz.test.ts:100-104`의 조건부 단언을 상시 단언으로 바꾸고, `:131-132`의 `'a\u0000b'` 보존 단언을 `null` 단언으로 전환한다. HTTP·`file://`·`/@fs/` 경로의 `%00` 케이스를 고정 회귀 케이스에 추가한다.
8. 퍼징 보강: `path-candidates.fuzz.test.ts`에 `..` 거부 속성(임의 세그먼트 뒤 `..` 삽입 시 `false`)과 `..` 미포함 입력 불변 속성을 추가한다. `readFuzzConfig()`·시드·`numRuns`는 건드리지 않는다.
9. 전체 검증: `pnpm lint` → `pnpm typecheck` → `pnpm test`를 실행하고, `..`/NUL 회귀 케이스와 기존 `isWithinRoot` 케이스(포함·형제·드라이브·UNC·WSL·빈 값)가 모두 통과하는지 확인한다(AC-2·AC-5).
10. 실패 시 롤백: 단계별로 되돌린다. NUL·`..` 거부는 독립적으로 되돌릴 수 있게 커밋을 분리하고, 브랜드 적용만 되돌릴 때는 `asRealPath()` 래핑을 유지한 채 시그니처만 `string`으로 복원한다. 판정 완화(거부 규칙 삭제)로 문제를 회피하지 않는다.

## 3. Intent 태스크 매핑

- `T-01 [P2] isWithinRoot .. 세그먼트 거부 + 회귀 테스트 추가` → Steps 1–4. Spec FR-1·FR-5, AC-1·AC-2.
- `T-02 [P2] RealPath 브랜드 타입 정의·호출처 적용(타입 강제)` → Steps 2·4·5·10. Spec FR-2, AC-6.
- `T-03 [P2] normalizeBundlerPath 3지점 NUL 검출 시 null 반환` → Step 6. Spec FR-3, AC-3.
- `T-04 [P2] 퍼징 조건부 NUL 단언 → 상시 단언 전환, 전체 테스트 회귀 0건` → Steps 7–9. Spec FR-4, AC-4·AC-5.

## 4. 검증 계획 (DoD)

- 명령: `pnpm lint`, `pnpm typecheck`, `pnpm test`(전 패키지), 필요 시 `pnpm --filter @csspicker/daemon test`.
- 회귀 증거: `..` 거부 신규 케이스, `normalizeBundlerPath('a\u0000b') === null`, `%00` 디코드 케이스, 기존 `isWithinRoot` 케이스(포함·형제·드라이브·UNC·WSL UNC·`/mnt/<drive>`·빈 값) 전부 통과.
- 타입 증거: `isWithinRoot` 인자에 문자열 직접 전달 0건(`asRealPath` 경유), `unique symbol` 브랜드가 `tsc --noEmit` 통과.
- 반증 확인: `..` 거부 도입으로 정상 입력 오탐이 없는지 퍼징 속성(`..` 미포함 → 판정 불변)으로 확인한다.
- 롤백 기준: 기존 `isWithinRoot`/`normalizeBundlerPath` 케이스가 2회 수정 후에도 실패하면 해당 변경(NUL 또는 `..`)을 단독 롤백하고 원인을 보고한다.
- 게이트: 필수(하드) / 근거: ④ 보안 경계 함수(경로 탈출 판정) 강화 + ③ `isWithinRoot` 시그니처·동작 계약 변경(브레이킹) / 방식: 2-pass

## 5. 리스크 · 파급

- `isWithinRoot`는 64행/65호출에서 쓰인다. 판정이 `false`로만 강화되므로 정상 입력(정규화·realpath 완료)에는 영향이 없어야 하며, 퍼징 불변 속성으로 이를 반증한다.
- `RealPath` 브랜드는 테스트 51행의 기계적 수정을 유발한다. 기대값·로직 변경이 없다는 점을 커밋 메시지와 결과에 명시해 리뷰 부담을 낮춘다.
- 브랜드 부여 지점 일부는 실제 realpath 산출이 아니라 계약 전제(`path-candidates.ts:83`)에 의존한다. 브랜드는 "realpath 또는 정규화 완료 경로"로 문서화하고, 실질 방어는 런타임 `..` 거부가 담당한다.
- NUL 조기 거부로 후보 수가 줄어 역매핑 결과가 달라질 수 있다. 호출처는 이미 `null` 분기를 처리하며, NUL 포함 경로는 `fs` 소비에서 어차피 실패하던 입력이다.
- `classify` 내부 검사는 모든 반환 경로(UNC·드라이브·posix·project-relative)에 적용되므로 검사 1곳 추가로 커버리지가 넓다. 대신 HTTP project-relative 분기는 `classify`를 거치지 않으므로 별도 검사가 필요하다(누락 시 AC-3 실패).
- 파급: `POST /changes`의 경로 정규화·후보 수집, projectRoot 확정·격리 필터·sourcemap 해석. Extension·MCP·`packages/shared` 계약은 무영향.

## 6. 실행 흐름

```mermaid
flowchart TD
  A[기준선 재현 테스트 추가: .. 포함 true] --> B[RealPath·asRealPath·로컬 hasParentSegment 정의]
  B --> C[isWithinRoot .. 거부 로직]
  C --> D{기준선 테스트 green}
  D -- 실패 --> E[정규화·세그먼트 검사 수정]
  E --> D
  D -- 통과 --> F[프로덕션 13행 asRealPath 래핑]
  F --> G[테스트 51행 기계 래핑·typecheck]
  G --> H[normalizeBundlerPath NUL 3지점]
  H --> I[퍼징 조건부 단언 → 상시 단언·회귀 케이스]
  I --> J[lint·typecheck·test 전체 실행]
  J -- 회귀 --> K[해당 변경 단독 롤백 후 원인 기록]
  J -- 통과 --> L[결과 문서에 회귀 0건 증거 기록]
```

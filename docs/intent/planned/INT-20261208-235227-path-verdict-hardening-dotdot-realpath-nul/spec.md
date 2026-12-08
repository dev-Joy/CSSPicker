# Spec: 경로 판정 하드닝 — `..` 거부·RealPath 브랜딩·NUL 거부

- Intent: [INT-20261208-235227](intent.md) | Status: planned | 작성일: 2026-12-09
- Intent updated_at: 2026-12-08T23:55:27+09:00

## 1. 개요

- `isWithinRoot`(`packages/daemon/src/path/path-candidates.ts:84-98`)는 두 인자가 이미 realpath 결과라는 계약(`:83` 주석)에 의존해 문자열 접두 비교만 한다. `..` 세그먼트를 해석하지 않으므로 `isWithinRoot('/root/proj/../../../etc/passwd', '/root/proj')`가 `true`로 판정된다(정규화 결과가 `/root/proj/`로 시작하기 때문).
- 현재 프로덕션 호출처는 모두 정규화·realpath 결과를 넘기지만, 신규 호출자가 원문 경로를 넘기면 루트 밖 경로가 `true`가 되어 경로 탈출 방어가 무력화된다. 타입으로는 이를 막지 못한다(문자열 파라미터).
- `normalizeBundlerPath`(`packages/daemon/src/path/bundler-path-normalizer.ts:68`)는 NUL을 보존한다(`'a\u0000b'` → `'a\u0000b'`). 현재 소비처가 `fs`라 `ERR_INVALID_ARG_VALUE`로 후보에서 제외되지만, 비-fs 소비처(로그·캐시 키)가 생기면 위험하다. 퍼징 테스트도 NUL을 조건부로만 단언한다.
- 목표는 ① `..` 세그먼트 포함 입력을 예외 없이 `false`로 거부하고, ② `RealPath` 브랜드 타입으로 정규화된 realpath만 인자로 받도록 시그니처를 좁히며, ③ `normalizeBundlerPath`가 NUL을 `null`로 거부하도록 3지점을 보강하고, ④ 퍼징 조건부 단언을 상시 단언으로 전환하는 것이다. 판정은 거부 방향으로만 강화하며 기존 호출처 분기 로직은 바꾸지 않는다.

## 2. 범위 (In-scope / Out-of-scope)

**포함**

- `isWithinRoot`의 `..` 세그먼트 거부(boolean 반환 유지, throw 금지).
- `RealPath` 브랜드 타입·`asRealPath()` 헬퍼를 `packages/daemon/src/path/path-candidates.ts`에 정의하고 `isWithinRoot` 두 인자 타입을 `RealPath`로 좁힘.
- 프로덕션 호출처 13행/14호출에 `asRealPath()` 적용(realpath·정규화 산출 지점).
- 테스트 호출처 51행의 기계적 `asRealPath()` 래핑(기대값 변경 없음).
- `normalizeBundlerPath`의 NUL 거부 3지점(raw 선검사·`classify` 내부·HTTP project-relative 분기).
- `path-candidates.fuzz.test.ts`·`bundler-path-normalizer.fuzz.test.ts`의 NUL 조건부 단언 → 상시 단언 전환, `..` 거부 회귀 케이스 추가.

**제외**

- 경로 판정 로직의 예외 throw 도입, 호출처 분기·에러 메시지 변경.
- `packages/shared` 계약 변경, 브랜드 타입의 패키지 간 승격.
- `spec §9 R-4`에 남은 그 밖의 계약 밖 입력(유니코드 정규화·대소문자 정책·심볼릭 링크 해석) 하드닝.
- 퍼징 `numRuns`·시드·`readFuzzConfig()` 계약 변경.
- `..` 세그먼트를 실제로 해석(resolve)해 상위 이동 후 판정하는 방식 — 거부가 계약이다.

## 3. 영향 시스템 · 모듈 · 데이터

- `packages/daemon/src/path/path-candidates.ts:24-26`: `IsWithinRootOptions`(`caseInsensitive`).
- `packages/daemon/src/path/path-candidates.ts:34-81`: `normalizeForCompare` — trim → `canonicalizeWslUnc` → `\`→`/` → 중복 구분자 축약 → 후행 구분자 제거 → 대소문자 정책. **`..`을 해석·제거하지 않는다.**
- `packages/daemon/src/path/path-candidates.ts:83`: 계약 주석 "두 값 모두 realpath 결과여야 한다".
- `packages/daemon/src/path/path-candidates.ts:84-98`: `isWithinRoot` — `:89-90` 정규화, `:91-93` 빈 값 false, `:94-96` 동일 경로 true, `:97` `target.startsWith(root + '/')` 접두 비교.
- `packages/daemon/src/path/path-candidates.ts:201`: 내부 호출 `isWithinRoot(real, realRoot)`(`resolveCandidates` 경유, `:223` `await fs.realpath`).
- `packages/daemon/src/path/path-candidates.ts:213-243`: `resolveCandidates` — 후보 수집·realpath 실존 검증.
- **프로덕션 `isWithinRoot` 호출 전수(13행/14호출)**: `path/path-candidates.ts:201`, `pipeline/change-pipeline.ts:417`, `sourcemap/next-eval-sourcemap-resolver.ts:250`·`:498`(1행 2호출), `root/project-root-resolver.ts:124`·`:128`, `isolation/workspace-isolation-filter.ts:167`·`:205`·`:225`·`:244`·`:250`·`:265`·`:523`.
- **테스트 호출(51행/51호출)**: `path/path-candidates.test.ts` 31, `path/path-candidates.fuzz.test.ts` 20. 합계 65행/66호출.
- `packages/daemon/src/path/bundler-path-normalizer.ts:3-4`: `NORMALIZED_PATH_KINDS`(`abs-posix`/`abs-win`/`unc`/`project-relative`), `:6-10` `NormalizedBundlerPath` 타입.
- `packages/daemon/src/path/bundler-path-normalizer.ts:27-33`: `safeDecode` — `decodeURIComponent` 실패 시 원문 유지.
- `packages/daemon/src/path/bundler-path-normalizer.ts:37-58`: `classify` — NUL 검사 없음.
- `packages/daemon/src/path/bundler-path-normalizer.ts:68-141`: `normalizeBundlerPath` — `:69` `trim()`, `:74-90` HTTP 분기(`:81` `safeDecode(pathname)`, `:88-89` project-relative 반환), `:101`·`:118` 추가 디코드, `:140` 최종 `classify`.
- `packages/daemon/src/path/path-candidates.fuzz.test.ts:6-9`: 계약 주석("`..` 해석·NUL 거부 등 계약 밖 입력 하드닝은 후속 과제", spec §9 R-4).
- `packages/daemon/src/path/path-candidates.fuzz.test.ts:22`·`:28`: `HOSTILE_PIECES`에 `'..'`·`'\u0000'` 포함. `:79` `${root}-evil/../${child}` false 단언.
- `packages/daemon/src/path/bundler-path-normalizer.fuzz.test.ts:100-104`: `!/\u0000|%00/i.test(raw)`일 때만 NUL 미포함을 단언(조건부).
- `packages/daemon/src/path/bundler-path-normalizer.fuzz.test.ts:131-132`: `normalizeBundlerPath('a\u0000b')`의 `path.includes('\u0000') === true`를 단언(현 계약 고정).
- `packages/daemon/src/path/path-candidates.test.ts:148-213`: `isWithinRoot` 단위 케이스(포함·형제·드라이브·UNC·빈 값). `:256-261` WSL UNC 동치 케이스.
- `..` 별도 판정 선례: `packages/daemon/src/path/path-relative.ts:17-18` `hasParentSegment`(세그먼트 동등 비교, `\` 허용), `isolation/workspace-isolation-filter.ts:187`·`:217`·`:230`·`:258`·`:281`, `pipeline/change-pipeline.ts:241`·`:493`.
- 브랜드 타입 선례: 저장소 내 `unique symbol`·`__brand`·`string & {` 사용 0건(신규 도입).
- 데이터·스키마·공개 API 변경 없음. 판정 결과는 계속 `boolean`/`null`이다.

## 4. 기능 요구사항 (FR-n)

- **FR-1**: `isWithinRoot`는 `normalizeForCompare` 결과(또는 두 인자)에서 `..` 세그먼트가 하나라도 있으면 `false`를 반환한다. 세그먼트 동등 비교(`'..' === segment`)를 쓰고 부분 문자열(`'a..b'`)은 거부하지 않는다. 두 인자(target·root) 모두 검사하며 throw하지 않는다.
- **FR-2**: `RealPath` 브랜드 타입과 `asRealPath(value: string): RealPath` 헬퍼를 `path/path-candidates.ts`에 정의하고 `isWithinRoot`의 두 인자 타입을 `RealPath`로 좁힌다. 프로덕션 호출처 13행/14호출은 realpath·정규화 산출 지점에서 `asRealPath()`로 부여한다.
- **FR-3**: `normalizeBundlerPath`는 NUL 검출 시 `null`을 반환한다 — ① `trim()` 직후 raw 선검사, ② `classify` 진입부(중첩 디코드·`/@fs/`·webpack·turbopack 경유 포함), ③ HTTP 분기의 project-relative 반환 직전(`:88-89`).
- **FR-4**: 퍼징·단위 테스트를 강화한다 — `bundler-path-normalizer.fuzz.test.ts`의 NUL 조건부 단언을 상시 단언(`result.path.includes('\u0000') === false`)으로 바꾸고 `'a\u0000b'` → `null`로 단언을 전환하며, `path-candidates.test.ts`·`path-candidates.fuzz.test.ts`에 `..` 거부 회귀 케이스를 추가한다.
- **FR-5**: `..`을 포함하지 않는 기존 입력의 판정 결과는 바뀌지 않아야 한다(포함·형제·드라이브·UNC·WSL UNC·`/mnt/<drive>`·빈 값 케이스 회귀 0).

## 5. 비기능 요구사항 (NFR-n)

- **NFR-1 — 계약 보존**: `isWithinRoot` 반환형은 `boolean`, `normalizeBundlerPath`는 실패 시 `null`(예외 던지기 금지). 호출처 분기 로직을 수정하지 않는다.
- **NFR-2 — 거부 방향 강화**: 검증을 완화·우회하는 변경을 금지한다(`INT-20261206-011544` 경로 위조 방어 불변식 유지).
- **NFR-3 — 의존 방향**: 브랜드 타입은 daemon 내부 정의이며 `packages/shared`로 승격하지 않는다. `path-candidates`가 `path-relative`를 역참조하지 않도록(순환 import 회피) `..` 검사는 `path-candidates` 로컬 헬퍼로 둔다.
- **NFR-4 — 타입 안전성**: `enum`·`namespace` 대신 `as const`·유니언·`declare const … unique symbol` 브랜드를 쓰고, 타입 전용 import는 `import type`, Node 대상 상대 import는 `.js` 확장자를 유지한다.
- **NFR-5 — 스타일**: UTF-8 No BOM·순수 LF·EOF 개행·2-space, 테스트는 대상 옆 `*.test.ts` 규칙 유지.

## 6. 인터페이스 · 데이터 스키마

- **확정 시그니처(daemon `path` 모듈 내부)**

```ts
// packages/daemon/src/path/path-candidates.ts
declare const realPathBrand: unique symbol;
/** realpath(또는 정규화 완료) 절대경로. 문자열 리터럴을 그대로 넘기지 못하도록 좁힌다. */
export type RealPath = string & { readonly [realPathBrand]: true };
export const asRealPath = (value: string): RealPath => value as RealPath;

const hasParentSegment = (normalized: string): boolean => normalized.split('/').includes('..');

export const isWithinRoot = (
  realPath: RealPath,
  realRoot: RealPath,
  options?: IsWithinRootOptions,
): boolean => {
  const target = normalizeForCompare(realPath, options?.caseInsensitive);
  const root = normalizeForCompare(realRoot, options?.caseInsensitive);
  if (target === '' || root === '') return false;
  if (hasParentSegment(target) || hasParentSegment(root)) return false; // D-03: 거부
  if (target === root) return true;
  return target.startsWith(root.endsWith('/') ? root : `${root}/`);
};
```

- `normalizeBundlerPath` 계약: NUL(`'\u0000'`) 포함 입력은 `null`. `%00`은 `safeDecode` 후 NUL이 되면 동일하게 `null`, 디코드 실패로 `%00` 리터럴이 남으면 NUL이 아니므로 기존 규칙대로 처리한다.
- 판정 순서: raw 선검사 → 기존 분기 → `classify` 내부 검사 → 최종 반환. 검사는 "거부만 추가"이며 기존 반환값을 바꾸지 않는다.
- 데이터 스키마·HTTP 계약 변경 없음. 테스트 헬퍼 `asRealPath`는 프로덕션 export에 포함되지만 동작은 항등 캐스팅이다.

## 7. 예외 · 엣지 케이스

- `.` 세그먼트는 상위 이동이 아니므로 거부하지 않는다(`/root/./a` → `/root/./a`, 접두 비교 결과 유지).
- `..`이 **root**에 포함된 경우도 `false`다(신뢰 경계가 이미 오염된 상태로 간주).
- `..`이 세그먼트가 아닌 파일명 일부(`a..b`, `...`)는 거부하지 않는다.
- Windows 경로(`C:/proj/..`), UNC(`//server/share/../x`), WSL UNC(`//wsl$/Ubuntu/home/..`)도 `\`→`/` 정규화 후 세그먼트 검사로 동일하게 거부된다.
- 빈 값·공백·`//` 같은 퇴화 입력은 기존처럼 `false`이며 `..` 검사보다 먼저 처리된다(순서 무관하게 결과 동일).
- NUL이 중첩 디코드(RSC 프레임·`file://`·`/@fs/`)에서 처음 나타나는 경우도 `classify` 진입부 검사로 거부된다.
- HTTP 분기에서 `pathname`에 NUL이 있으면 project-relative로 반환하지 않고 `null`이다(`:88-89` 직전 검사).
- `safeDecode`가 예외로 원문을 유지하는 경우(`%00` 리터럴)는 NUL이 아니므로 거부 대상이 아니다 — 동작 변경 없음.
- 기존 퍼징 단언 중 `${root}-evil/../${child}` false는 `..` 거부 도입 후에도 false다(판정 사유만 달라짐).
- 브랜드 적용으로 문자열을 그대로 넘기는 신규 호출은 컴파일 오류가 난다 — 이는 의도된 강제이며, 우회 캐스팅(`as RealPath`)은 코드 리뷰에서 금지한다.

## 8. 수용 기준 (AC-n)

- **AC-1**: `isWithinRoot(asRealPath('/root/proj/../../../etc/passwd'), asRealPath('/root/proj'))`가 `false`이고, `isWithinRoot(asRealPath('/root/proj/../evil'), asRealPath('/root/proj'))`도 `false`다.
- **AC-2**: `..` 미포함 기존 케이스(포함·형제·드라이브·UNC·WSL UNC·`/mnt/<drive>`·빈 값)의 판정이 변경 전과 동일하다(단위 테스트 회귀 0).
- **AC-3**: `normalizeBundlerPath('a\u0000b')`가 `null`이고, `%00`이 디코드되어 NUL이 되는 입력(HTTP·`file://`·`/@fs/` 경로 포함)도 `null`이다.
- **AC-4**: `bundler-path-normalizer.fuzz.test.ts`의 NUL 단언이 조건부가 아닌 상시 단언으로 통과하고, `path-candidates` 퍼징에 `..` 거부 케이스가 추가되어 통과한다.
- **AC-5**: `pnpm lint`·`pnpm typecheck`·`pnpm test`가 Exit 0이며, 기존 전체 테스트(1,399건 기준) 회귀 0건이다.
- **AC-6**: `isWithinRoot`의 프로덕션 호출처 13행/14호출과 테스트 51행이 모두 `RealPath` 타입으로 컴파일된다(문자열 직접 전달 0건).

## 9. 가정과 리스크

- 가정: 현재 호출처는 모두 정규화·realpath 결과를 넘기므로 `..` 거부는 정상 트래픽을 막지 않는다(전제). 본 변경은 신규 호출자·비-fs 소비처 대비 하드닝이다.
- 리스크: `RealPath` 브랜드 적용은 테스트 51행의 기계적 래핑을 유발한다. 기대값 변경은 없으나 diff가 커지므로 리뷰에서 "동작 변경 0"을 명시한다.
- 리스크: 브랜드 부여 지점 중 일부(예: `workspace-isolation-filter.ts`의 `parsed.runtimePath`)는 실제 realpath 산출이 아니라 계약 전제에 의존한다. 브랜드는 "정규화 완료 경로"까지 포함하는 의미로 문서화하고, `..` 런타임 거부가 실질 방어선이다.
- 리스크: `..` 거부는 `..`을 실제로 해석해 상위로 이동한 뒤 판정하는 방식이 아니므로, `..` 포함 경로는 "판정 불가 → 거부"로 처리된다. 호출처가 `..` 포함 경로를 정상 입력으로 쓰기 시작하면 오탐이 된다(현재 0건).
- 리스크: NUL 거부는 `fs` 소비처에서 이미 실패하던 입력을 조기에 차단하는 것으로, 후보 수·에러 코드가 달라질 수 있다. 호출처는 `null` 분기를 이미 처리한다.
- 결정: `..` 검사 헬퍼는 `path-relative.ts`의 `hasParentSegment`를 재사용하지 않고 `path-candidates` 로컬에 둔다 — 근거: `path-relative.ts:1-2`가 `canonicalizeWslUnc`를 역참조해 순환 import가 생긴다 / 폐기 대안: 공용 헬퍼 이동(범위 초과).

| # | 맥락 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| ① | 원 요구·출처 | `## 배경 · 결정 · 참조` 원 요구(BC-1)·원 요구(항목) | §1 | §2·§3 | 기록 |
| ② | 문제·영향 | `## 문제`(재현 예·NUL 보존), 영향 사용자 및 시스템 | §1·§2 | §5 | 기록 |
| ③ | 제안 결과 | `## 제안 결과`(`..` 거부·브랜딩·NUL 3지점·퍼징 전환·AC 초안) | §4·§8 | §3 | 기록 |
| ④ | 영향 시스템·`경로:라인` | 영향 사용자 및 시스템, `- 참조:` 6건 | §3 | §2 | 기록 |
| ⑤ | 제약·금지·불변 | `## 제약`(경로 위조 방어·shared 금지·반환 계약·문법 제약) | §5·§7 | §5 | 기록 |
| ⑥ | 결정 `D-n`·근거·폐기 대안 | `D-01`~`D-04` | §6·§9 | §3·§5 | 기록 |
| ⑦ | 범위 밖·전제 | `- 범위 밖·전제:`(R-4 잔여·shared·퍼징 설정) | §2 | §5 | 기록 |
| ⑧ | 용어·선호·기각 접근 | `D-03`(throw 미도입)·`D-04`(shared 미승격) | §6·§7 | §5 | 기록 |
| ⑨ | 환경·재현 | `- 환경·재현:`(macOS·pnpm·vitest, 공통 검증 명령) | §5·§7 | §2·§4 | 기록 |
| ⑩ | 미확정·가정 | `## 미해결 질문`(없음), 전제(현 호출처 정규화 완료) | §9·§10 | §5 | 기록 |
| ⑪ | 다음 단계·인계 지시 | `- 인계 지시:`(RealPath 확정 → `..` 거부 → NUL → 퍼징 전환) | §1·§9 | §3·§6 | 기록 |

- 인계 재독: 재현 예(`'/root/proj/../../../etc/passwd'` → true), 호출 전수(13행/14호출·51행), `normalizeForCompare`의 `..` 미해석, NUL 조건부 단언 위치를 원문대로 반영했다. 11범주 11/11 대조 완료.
- 재실존: 인용한 `경로:라인`은 작성 시점 실제 파일에서 ±0행 확인했다(`path-candidates.ts` 24-26·34-81·83·84-98·201·213-243, 호출 13행 실측, `bundler-path-normalizer.ts` 3-4·6-10·27-33·37-58·68·69·74-90·81·88-89·101·118·140, `path-candidates.fuzz.test.ts` 6-9·22·28·79, `bundler-path-normalizer.fuzz.test.ts` 100-104·131-132, `path-candidates.test.ts` 148-213·256-261, `path-relative.ts` 17-18).
- 모의 독해: 새 세션이 spec/plan만으로 `RealPath`/`asRealPath` 정의 → `isWithinRoot` `..` 거부·호출처 래핑 → `normalizeBundlerPath` NUL 3지점 → 퍼징 상시 단언 전환 → 전체 테스트 회귀 확인 순서를 추가 조사 없이 실행 가능 — 판정: 통과.

## 10. 미해결 질문 (Open questions)

- 없음 (미확인 질문이 없습니다)
- [x] `..` 포함 입력을 해석(resolve)해 판정하지 않고 거부하는 이유는? → 답변: 기존 boolean 계약·호출처 13행 분기 로직을 보존하고, 계약 밖 입력은 "판정 불가 → 거부"로 처리하는 것이 방어적이다(intent D-03). (2026-12-09)
- [x] `RealPath` 브랜드를 `packages/shared`로 승격하지 않는 이유는? → 답변: shared 계약 무변경 제약(intent D-04)과 의존 방향(`shared` ← daemon) 유지. daemon `path` 모듈 내부 정의로 충분하다. (2026-12-09)
- [x] `path-relative.ts`의 `hasParentSegment`를 재사용하지 않는 이유는? → 답변: `path-relative.ts:1-2`가 `canonicalizeWslUnc`를 `path-candidates`에서 역참조해 순환 import가 생기므로 동일 의미의 로컬 헬퍼를 둔다. (2026-12-09)

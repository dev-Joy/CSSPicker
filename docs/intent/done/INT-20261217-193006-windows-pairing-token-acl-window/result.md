# Result: Windows에서 pairing-token ACL 적용 전 상속 ACE 노출 창 제거
- Intent: [INT-20261217-193006](intent.md) | 완료일: 2026-12-18 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- listen 이전 `ensureRuntimeDir` + `.csspicker` 디렉터리 소유자 전용 ACL → 토큰 로드·addSecret → pairing-token ACL 순으로 기동 순서를 바꾸고, `writePrivateFileAtomic`이 chmod 후·rename 전 tmp 파일에 ACL을 적용해 최종 경로에 상속 ACE 파일이 나타나지 않게 했다(사후 ACL 루프 유지).
- Windows 실기 icacls 재측정: 기동 직후 T0(422ms)부터 `.csspicker`·pairing-token·runtime.json 모두 `<HOST>\<USER>` 단독, 전 시점 `(I)` 0건. AC-1~AC-9 Pass, POSIX 회귀 없음.
- 설계→구현→테스트→정합성 2-pass 완료, 수정 루프 0회. 공개 계약·`packages/shared` 무변경.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/daemon/src/file-permissions.ts` | 수정 | `buildIcaclsDirCommand`·`applyOwnerOnlyDirAcl` 추가, 비공개 `runOwnerOnlyIcacls`로 파일/디렉터리 icacls 실행 공통화 |
| `packages/daemon/src/runtime-file.ts` | 수정 | `writePrivateFileAtomic` 5번째 선택 인자 `aclDeps`, chmod 후·rename 전 tmp 파일 ACL 적용 |
| `packages/daemon/src/server.ts` | 수정 | `DaemonDeps.acl?`, `warnIfAclFailed`, listen 이전 `ensureRuntimeDir`+dir ACL → 토큰 로드·addSecret → pairing-token ACL, 사후 루프 유지 |
| `packages/daemon/src/{file-permissions,runtime-file,server,token}.test.ts` | 수정 | 테스트 4파일: 신규 케이스, mode 0600 단정 win32 가드 3곳, AC-6 `describe.runIf(win32)` 실기 icacls 2건 |

### AC-8 Windows icacls 재측정 (마스킹, 임시 USERPROFILE)
| 시점 | `.csspicker` | pairing-token | runtime.json | project-roots.json |
| :--- | :--- | :--- | :--- | :--- |
| T0 (422ms) | `<HOST>\<USER>:(OI)(CI)(F)` 단독 | `<HOST>\<USER>:(F)` 단독 | `<HOST>\<USER>:(F)` 단독 | absent |
| T0b (529ms) | 동일 | 동일 | 동일 | absent |
| T+2s (2585ms) | 동일 | 동일 | 동일 | absent |

- 모든 시점 상속 ACE `(I)` 0건. 토큰 내용·데몬 로그는 열람하지 않았다.

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 설계·교차 검증(plan.md §1) |
| 정적 분석·린트 | Pass | `zAgent-code-tester`: typecheck exit 0, lint exit 0(verify-invariants 0, verify-docs r1~r5 0) |
| 단위·통합 테스트 | Pass | `zAgent-code-tester`: WSL `@csspicker/daemon` test 694 passed / 2 skipped. Windows clone `D:\e2e\csp-win`(패치 적용→원복) 대상 4파일 60 passed / 0 skipped(AC-6 passed). Windows daemon 전체: 패치 103 failed / 590 passed vs baseline 106 failed / 578 passed — 신규 실패 0, win32 mode 0600 단정 3건 해소, 잔여 실패는 타 원인(win32 경로 등) |
| 브라우저 검증(ego→Aside→Playwright) | 미수행(사유: 비F-E — daemon 백엔드 변경) | 해당 없음 |
| 전역 배포(sync/Status)·인코딩 | 배포 미수행(사유: 배포·계약 자산 경로 변경 없음) | 해당 없음 |
| 정합성 게이트 | 필수(하드) / 근거: ④ 보안(pairing-token ACL) / 방식: 2-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A-3) |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | 1차 순방향 PASS_WITH_NOTES(34/34), 2차 반증 22건 신규 결함 0 PASS_WITH_NOTES. 비차단 NOTE 6건(아래) |

### 비차단 NOTE
1. 코드 주석이 디렉터리 ACL 함수를 FR-5로 표기(정의 요구는 FR-4; FR-5가 FR-4 적용을 명시하므로 허용).
2. POSIX 기동 시 `ensureRuntimeDir` 1회 추가(멱등·Q-5(A) 명시).
3. 경고·수동 명령에 Windows 사용자명 포함(HEAD 동작 동일, 토큰 아님).
4. A-2/E-5 재전파(project-roots.json 존재 시) 미실측 — absent; Q-1(A)로 해당 파일도 tmp ACL 적용되어 재전파 비의존.
5. project-roots.json tmp ACL 실패는 무경고(FR-3 경고 채널 한정, dir ACL 경고가 선행 노출).
6. Windows `server.test` 'moves to the next port' 1회 flaky 후 재실행 통과.

## 잔여 리스크 및 후속
- 후속 intent 후보: Windows에서 루트 바인딩 생성 후 `project-roots.json` icacls 재측정(NOTE 4). 선택적으로 `e2e/cross-os-matrix.md:46` icacls 관측 줄 갱신(plan 권장, 이번 범위에선 미수행).
- 알려진 제약: Windows daemon 전체 테스트의 잔여 실패 103건은 본 변경과 무관한 기존 원인(win32 경로 등, 루트 해석은 INT-20261217-193005 범위). 검증은 커밋 없이 Windows clone에 패치 적용 후 원복. / 롤백: `packages/daemon/src` 7파일 `git checkout`(revert)
- 문서 정리: intent.md 원 요구의 모 intent 링크(`../../active/INT-20261211-214414-...`)가 모 intent `done/` 전이로 깨져 있어 이번 전이 시 `../INT-20261211-214414-windows-wsl-e2e-cross-verify/intent.md`로 경로만 교정(요구 내용 무변경, `updated_at` 불변).

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/` 미존재 프로젝트 — 생성 금지 규약) · 커밋/PR: - (미확정)

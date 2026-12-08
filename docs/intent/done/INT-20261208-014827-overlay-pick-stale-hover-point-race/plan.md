# Plan: overlay Pick 시 stale hover 좌표(cachedPoint) 우선 사용 레이스 수정
- Intent: [INT-20261208-014827](intent.md) | Tier: 2 | 작성일: 2026-12-08
- Intent updated_at: 2026-12-08T12:12:58+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)** — 근거: ① 변경 파일이 제품 코드 `packages/extension/lib/overlay/` 단일 모듈의 `controller.ts`·`controller.test.ts` 2개(≤3파일) ② `packages/shared`·`LayerSelection`·`PickRequestPayload` 계약 무변경, 신규 export·신규 파일 없음 ③ `[배포·계약 자산 경로]`(`src/`·`config/`·`scripts/`·루트 래퍼) 변경 0건, 보안·인증·마이그레이션 무관 ④ 다만 click 판정 로직 변경과 체인 빌드 헬퍼 추출(설계 판단)·층 순환 UX 영향이 있어 Tier 1 Fast-path 부적합.
- 상향 조건: 계약(`LayerSelection`·shared) 변경이 필요해지면 중단 후 AGENTS.md §4-2 순서·사전 승인 및 Tier 3·§A 3호 재산정.

## 2. 실행 순서 (Steps)
1. **S-01 선행 확인**: spec §10 Q1~Q3 확정 여부 확인(미확정이면 착수 금지). `git rev-parse --short HEAD`(기준 `8cf5145`), `git status --short` 기록. 검증: §10 `[ ]` 0건. 롤백: 해당 없음.
2. **S-02 실패 테스트 선행 추가(T-01, FR-6)**: `packages/extension/lib/overlay/controller.test.ts`에 `elementsAt: (x,y)=>...` 좌표별 분기 주입 + `createFrameQueue`(`:40-76`)로 "A hover flush → B로 큰 pointermove(rAF 미실행) → B click" 케이스 추가. 검증: `pnpm --filter @csspicker/extension test`에서 신규 케이스 **실패**(현 `:410` `cachedPoint` 우선 동작 재현) 확인. 롤백: `git checkout -- packages/extension/lib/overlay/controller.test.ts`.
3. **S-03 체인 빌드 헬퍼 추출(T-01, FR-4)**: `controller.ts` `updateHover` `:222-243` 인라인 체인 계산을 하이라이트 표시와 분리된 내부 헬퍼로 추출, `updateHover`는 헬퍼 결과로 기존과 동일하게 상태 설정·`highlight.show`/`hide`. 검증: 기존 테스트 전체 통과(AC-6). 롤백: `git checkout -- packages/extension/lib/overlay/controller.ts`.
4. **S-04 onClick 거리 분기 구현(T-01, FR-1~FR-3)**: `:409-414` 체인 분기에서 `Math.hypot(event.clientX - cachedPoint.x, event.clientY - cachedPoint.y)`를 `POINTER_MOVE_THRESHOLD_PX`와 비교(§10 Q3 확정 연산자) — 이내: 기존 동작(`cachedPoint`·`currentChainIndex`), 초과: 헬퍼로 클릭 좌표 체인 재해석·인덱스 0·클릭 좌표 Pick(selection 형식 §10 Q1, base null 처리 §10 Q2). pending rAF 강제 flush 금지, 비체인·stack·layerMenu 경로 무수정. 검증: S-02 신규 케이스 통과. 롤백: S-03과 동일.
5. **S-05 단위 테스트 보강(T-01, AC-2~AC-5)**: 임계 이내 유지, ArrowUp/Alt+wheel 후 임계 이내 인덱스 보존, 임계 초과 인덱스 0 리셋, 경계값 4px, 재해석 base null 케이스 추가. 검증: `pnpm --filter @csspicker/extension test` exit 0. 롤백: `git checkout -- packages/extension/lib/overlay/controller.test.ts`.
6. **S-06 정적 검증(AC-7)**: `pnpm --filter @csspicker/extension typecheck`(=`wxt prepare && tsc --noEmit`), `pnpm format:check`, 루트 `pnpm lint`(oxlint && verify-invariants && verify-docs; 기존 verify-docs r4 `docs/intent/active/INT-20261207-213140-token-batch-flaky-reclassify/spec.md` (INT-20261207-213140 spec §9 선행 근거 항목) 결함 제외). 롤백: 해당 없음(수정은 S-03~S-05로 회귀).
7. **S-07 E2E 전체 회귀(AC-8)**: `pnpm --filter @csspicker/extension build`(E2E 빌드 최신성 preflight 충족) 후 `pnpm test:e2e`. `layer-cycling.spec.ts`(`:60` 거리 0 층 유지)·`layer-3d-planes.spec.ts:24`·`hover-portal.spec.ts` 포함 신규 실패 0건(기존 `driver.resolution.spec.ts:17`은 INT-20261208-014828 소관 제외). `git diff -- e2e/ packages/shared/` 0줄 확인. 실패 시 S-04로 회귀(규칙 5 합산 3회 상한).

## 3. Intent 태스크 매핑
| Task | 우선순위 | Steps | FR / AC |
| :--- | :--- | :--- | :--- |
| T-01 (착수 시 분해 예정) | P2 | S-01~S-07 | FR-1~FR-6 / AC-1~AC-8 |

- 참고: intent `## 작업`은 `T-01 [P2] (착수 시 분해 예정)` 1건뿐이므로 전 Step을 T-01에 매핑한다(intent.md 무변경).

## 4. 검증 계획 (DoD)
- 게이트: 조건부-실행 / 근거: 저위험 ③ 미충족(FR 6·AC 8, 합계 14 > 3; ① 파일 2개·단일 모듈 충족, ② tester Pass는 실행 후 판정) / 방식: 1-pass
- 명령
  - `pnpm --filter @csspicker/extension test` → exit 0 (AC-1~AC-6, S-02에서는 신규 케이스 선행 실패 확인)
  - `pnpm --filter @csspicker/extension typecheck` → exit 0 (AC-7)
  - `pnpm format:check` → exit 0, `pnpm lint` → 신규 오류 0건 (AC-7)
  - `pnpm --filter @csspicker/extension build` 후 `pnpm test:e2e` → 신규 실패 0건 (AC-8)
  - `git diff -- e2e/ packages/shared/` → 0줄 (AC-8)
- 검증 범위 근거: AGENTS.md §4-7 단일 패키지 수정 → `pnpm --filter <pkg> test`, `packages/shared` 무수정이므로 전체 `pnpm test` 불요. E2E 전체 회귀는 intent 답변 ③.
- 재현 환경(intent `환경·재현`): macOS 26.7.3, headed Chromium, Playwright 1.65.2.
- Tier 2 DoD: 영향 모듈 단위 테스트 + 타겟 typecheck·lint 통과, §A 조건부-실행 `PASS` 또는 비차단 근거 있는 `PASS_WITH_NOTES`.

## 5. 리스크 · 파급
- R-1 층 순환 UX 회귀(순환 후 ≥4px 이동 시 인덱스 0 리셋) — 사용자 결정 ②로 수용, AC-3·layer-cycling E2E `:60`로 정상 경로 보장.
- R-2 헬퍼 추출로 hover 동작 드리프트 — 기존 테스트 무수정 통과(AC-6), 롤백 `git checkout -- packages/extension/lib/overlay/controller.ts`.
- R-3 코얼레싱 성능 저하 — click 경로만 변경, `onPointerMove`·`scheduleHoverFrame`·`flushHover` 무수정(NFR-1, `controller.test.ts:210`·`:924`).
- R-4 E2E는 하네스 대기(`e2e/support/ui.ts:251-279` `hoverPickTarget`)로 레이스를 재현하지 않음 — 효과 입증은 단위 테스트(AC-1) 담당, 하네스 대기 제거는 범위 밖.
- R-5 기존 결함(verify-docs r4, `driver.resolution.spec.ts:17`) 오염 — AC-7·AC-8 제외 명시.
- 결정·기각(intent D-02): (a) 클릭 좌표 단독·(b) click 시 동기 flush·E2E 대기만으로 종결은 비채택.
- 범위 밖·전제(intent): E2E 하네스 변경·`packages/shared` 계약 변경·층 순환 UX 재설계 제외, 실사용 재현율 미측정.
- 미해결 질문: intent 0건(3건 답변 확정), spec §10 3건(Q1 selection 형식·Q2 base null·Q3 경계 연산자) — S-01에서 확정 필요.

## 6. 실행 흐름
```mermaid
flowchart TD
  A[S-01 spec §10 Q1~Q3 확정 확인] -->|미확정| W[착수 보류 / grill_me]
  A -->|확정| B[S-02 pending hover 미반영 click 실패 테스트 선행]
  B --> C[S-03 체인 빌드 헬퍼 추출]
  C --> D[S-04 onClick 거리 분기: 이내 유지 / 초과 재해석·index 0]
  D --> E[S-05 단위 테스트 보강: 이내·초과·보존·리셋·경계·base null]
  E --> F[S-06 typecheck·format:check·lint]
  F --> G[S-07 build 후 pnpm test:e2e 전체 회귀]
  G -- 통과 --> H[§A 조건부-실행 1-pass → 완료 보고]
  G -- 실패 --> K{수정 요청 3회 소진?}
  K -- 아니오 --> D
  K -- 예 --> X[중단·누적 진단 보고]
```

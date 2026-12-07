# Plan: token-batch E2E flaky 재분류(재발 관측 기반)
- Intent: [INT-20261207-213140](intent.md) | Tier: 1 | 작성일: 2026-12-07
- Intent updated_at: 2026-12-07T21:31:40+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 1 (Fast) — T-01 기준**: 변경은 비배포 문서 2건(`e2e/README.md` 관측 섹션 추가, `<intent_dir>/observation-log.md` 신규 — 위치는 spec §10 Q2 답변에 따름)뿐이며 코드·설정·스크립트 diff 0건, 로직 영향 0.
- **T-02 착수 시 재산정(필수)**: 재발 후 FR-7 처리 결정이 `테스트 수정`·`quarantine`(e2e 코드 변경)이면 그 시점에 Tier를 재산정한다(예상: `e2e/` 단일 모듈 국소 변경 Tier 2). `제품 수정`은 사용자 승인 후 별도 intent 또는 범위 확장으로 재산정(`packages/*` 변경 시 Tier 2 이상). `미확정 유지`는 문서 기록만이라 Tier 1 유지.
- `[배포·계약 자산 경로]` 미해당(`e2e/`·`docs/`는 대상 아님). 하드 게이트 후보 신규 경로 없음.

## 2. 실행 순서 (Steps)
- **S1 README 관측 섹션 추가 (T-01)**: 원 요구 ③(선행 `result.md:37` 재개 조건)의 절차 고정. `e2e/README.md` `:69` `## 실행 메모` 섹션 다음에 spec §6 [초안] 골격대로 섹션 추가 — 원칙 1줄(retry·타임아웃 상향 금지, 관측 없는 원인 추정 금지), 수집 항목 ①~⑦(FR-2), 재발 즉시 보존 명령(FR-3), 기록 위치·형식(FR-4), 종료 조건 N(FR-5). 기존 섹션 문구는 수정하지 않는다.
  - 검증: `rg -n "token-batch flaky 재발 관측" e2e/README.md` 1건 이상, ①~⑦ 육안 대조(AC-1·AC-2). 롤백: `git checkout -- e2e/README.md`.
- **S2 관측 기록 문서 생성 (T-01)**: `<intent_dir>/observation-log.md`에 spec FR-4 열 정의 표 작성, 회차 0에 2026-12-07 로그 2건 등재(1차 `:26` `element(s) not found`·31 passed/5 failed·11.7s / 2차 `:27` `Received string:    "기존 토큰 유지 권장: var(--container-3xl) (48rem)"`·34 passed/2 failed·11.6s, 원인 "미분류", 카운트 "사전 기록"), intent:15와의 불일치 사실 1줄 병기(spec §7 E-7). 아티팩트 열은 "1차 유실 / 2차 `e2e/.artifacts/…` 덮어쓰기 대상".
  - 검증: AC-3 대조, 페어링 토큰 문자열 0건(AC-8). 롤백: 파일 삭제.
- **S3 문서 규격 확인 (T-01)**: 두 문서 UTF-8 No BOM·LF·파일 끝 개행 확인(`file`, `rg -c $'\r'` 0건), `pnpm lint` exit 0(회귀 확인용).
  - 롤백: S1·S2 롤백.
- **S4 관측 대기 (트리거 대기)**: 이후 `pnpm test:e2e` 전체 실행마다 FR-2 ②⑤⑥ 기록 → 관측 기록 1행 추가(`카운트 n/N` | `무효(stale)` | `참고(단독)` | `재발`). retry·`--retries`·timeout 상향 사용 금지.
  - 분기: token-batch ✘ → S5 / 연속 N회 ✓ → S7.
- **S5 재발 즉시 보존·분류 (T-02)**: 다음 Playwright 실행 전 spec §6 보존 명령으로 아티팩트·로그 복사(FR-3) → FR-2 ①~⑦ 전부 기록 → FR-6 실패 단계·원인 분류(근거 부족 시 `미확정`). 제품 코드 대조 지점(spec §3)은 증거 대조용으로만 열람.
  - 검증: AC-5(모든 근거가 FR-2 항목 번호·증거 경로 인용). 롤백: 해당 없음(기록).
- **S6 처리 결정 (T-02)**: FR-7 4값 중 선택·근거 기록. `테스트 수정`·`quarantine`이면 Tier·§A 재산정 후 구현 파이프라인 위임(quarantine 방식·재개 조건 결정 포함), `제품 수정`이면 사용자 승인 요청만 수행(승인 전 `packages/*` 0건), `미확정 유지`면 카운트 0 초기화 후 S4 복귀.
  - 검증: AC-6(`rg -n "retries" e2e/` 0건, timeout 값 불변)·AC-7. 롤백: 변경 파일 `git checkout --`.
- **S7 관측 종료 기록**: 재발 없이 연속 N회 통과 시 `result.md`에 "flaky 미재현 종료(N회 연속 통과, 회차 범위·증거)" 기록(AC-4), 또는 S6 처리 완료 후 처리 결과·증거 기록. done 전이는 사용자 확인 후.

## 3. Intent 태스크 매핑
| Intent 태스크 | Steps | FR/AC |
| :--- | :--- | :--- |
| T-01 [P2] 재발 관측 절차·수집 항목 고정 | S1·S2·S3 | FR-1~FR-5 / AC-1~AC-4·AC-8 |
| T-02 [P2] 재발 시 원인 분류 및 수정 또는 quarantine 근거 기록 | S4(트리거)·S5·S6 | FR-6·FR-7 / AC-5~AC-7 |
| (종료) 재발 없을 때 정해진 횟수 통과 근거로 관측 종료 기록 | S4·S7 | FR-5 / AC-4 |

- 제안 결과 매핑: "재발 시점 수집 항목 고정" → T-01(S1~S3), "재발 관측 시 원인 분류·수정 또는 quarantine 근거" → T-02(S5·S6), "재발 없으면 정해진 횟수 통과 근거로 종료" → S7.
- 인계 지시 순서(재발 시점 로그·아티팩트 확보 → 원인 분류 → 수정 또는 quarantine 근거 기록)는 S5 보존 → S5 분류 → S6 결정과 1:1 대응.

## 4. 검증 계획 (DoD)
- T-01: AC-1~AC-3·AC-8 문서 대조, `pnpm lint` exit 0, 인코딩 UTF-8 No BOM·LF. AC-4는 §10 Q1 답변으로 N 확정 기재 확인(종료 기록은 S7).
- T-02(재발 시): AC-5~AC-7. 코드 변경 시 재산정 Tier 기준 검증(Tier 2: `pnpm typecheck:e2e`, `pnpm lint`, 해당 spec 전체 스위트 회차 1회 이상).
- 제약 확인: `rg -n "retries" e2e/` 0건, `e2e/playwright.config.ts:18`·`:19`·`:73` 불변, 본 intent 변경분에 `packages/*` 0건(승인 전).
- 정합성 게이트(§A 기록 4필드):
  `게이트: 생략(Tier1) / 근거: 비배포 문서(e2e/README.md 관측 섹션·intent 디렉터리 observation-log.md) 추가, 코드·설정·스크립트 diff 0건·로직 영향 0 / 방식: 해당 없음`
  — T-02에서 e2e 코드(테스트 수정·quarantine) 또는 제품 코드 변경이 결정되면 착수 전 Tier·§A를 재판정한다(예: Tier 2 → `조건부-생략`/`조건부-실행`). spec §10 Q2 답변이 "둘 다 intent 디렉터리"이면 1호 `생략(문서전용)`으로 재판정.

## 5. 리스크 · 파급
- **파급**: 개발자가 `pnpm test:e2e` 전체 실행 시 관측 기록 1행을 남기는 운영 부담이 생김(문서 안내로 최소화). 제품·테스트 동작 변화 없음(T-01).
- **결정 반영**: D-01(관측 대기형 분리)·D-02(그룹 3/3) 유지, D-S1(원시 로그 저장소 밖)·D-S2(전체 스위트만 카운트)·D-S3(stale 회차 무효)는 번복 시 spec 갱신 후 진행.
- **제약**: retry·타임아웃 상향 금지, 관측 없는 원인 추정 금지, 제품 코드 수정은 승인 필요.
- **범위 밖·전제**: 재발 전 수정·quarantine 결정 확정 금지. hover-portal(INT-20261207-213138)·빌드 preflight(INT-20261207-213139)는 형제 범위 — preflight 도입 후에는 S4의 stale 판정을 globalSetup 결과로 대체 가능.
- **리스크**: R-1 관측 장기화(N으로 상한) / R-2 재발해도 `미확정` 가능 / R-3 intent:15와 로그 불일치(사실 병기) / R-4 기존 로그 임시 디렉터리·20:54 아티팩트 유실 / R-5 다른 active intent 미커밋 변경 공존(spec §9).
- **환경 의존**: macOS headed Chromium(`e2e/fixtures/browser.ts:46`) 실행 필요. 보관 경로 `${TMPDIR}`는 재부팅 시 정리 가능 — 분류 완료 전 유지.

## 6. 실행 흐름
```mermaid
flowchart TD
  Q[spec §10 Q1 N값 · Q2 기록 위치 확정] --> S1[S1 e2e/README.md 관측 섹션]
  S1 --> S2[S2 observation-log.md 회차 0 등재]
  S2 --> S3[S3 인코딩·lint 확인]
  S3 --> S4{S4 pnpm test:e2e 전체 회차 관측}
  S4 -- token-batch 통과 · 연속 N회 미만 --> S4
  S4 -- stale·단독 --> S4
  S4 -- 연속 N회 통과 --> S7[S7 result.md 미재현 종료 기록]
  S4 -- token-batch 실패 --> S5[S5 아티팩트·로그 즉시 보존 + FR-2 기록 + 분류]
  S5 --> S6{S6 처리 결정}
  S6 -- 미확정 유지 --> S4
  S6 -- 테스트 수정·quarantine --> T[Tier·§A 재산정 → 구현 파이프라인]
  S6 -- 제품 수정 --> A[사용자 승인 요청]
  T --> S7
  A --> S7
```

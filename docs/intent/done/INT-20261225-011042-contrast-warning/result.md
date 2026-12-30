# Result: 낮은 대비 경고
- Intent: [INT-20261225-011042](intent.md) | 완료일: 2026-12-30 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 글자색·배경색 변경 시 투명 부모 배경 합성 및 WCAG AA 기준(일반 4.5:1, 큰 글자 3:1) 대비를 로컬(토큰 0)로 계산해 미달 시 변경 전 값과 함께 경고(`확인 불가` 포함, 적용·확정·전송 차단 없음)하는 기능을 구현했다.
- 선택 요소 조회 공용 모듈(`packages/embed/lib/pick/picked-element.ts`)과 대비 계산·화면 읽기·판정·패널 훅(`packages/embed/lib/contrast/`) 및 `ContrastWarning` 컴포넌트를 신설해 `InspectorPanel`·`EditPanel`·미리보기 경로에 연동했다.
- `pnpm lint`·`typecheck`·`build`(`inspector.iife.js` `647,064 bytes < 786,432`), `@csspicker/embed` 143/143(2,052 tests), Playwright `contrast-warning.spec.ts` 6/6 및 `zAgent-conformance-reviewer` 1-pass `PASS`(46/46 요구, 13/13 컨벤션)로 완료했다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/embed/lib/contrast/{contrast,read-contrast,measure-contrast,use-contrast-warning}.ts` (+ tests) | 신규 | WCAG AA 대비 계산·투명 배경 합성·화면 읽기·판정·패널 훅 및 단위 테스트 구현 |
| `packages/embed/components/ContrastWarning.{tsx,test.tsx}` | 신규 | 입력란 묶음 하단 낮은 대비 경고 UI 컴포넌트 및 단위 테스트 구현 |
| `packages/embed/lib/pick/picked-element.{ts,test.ts}` | 신규 | 선택 요소 공용 조회 유틸(후속 `INT-20261225-011038` 재사용) 및 테스트 구현 |
| `packages/embed/lib/testing/canvas-colors.ts` | 신규 | 대비 계산·화면 읽기 테스트용 캔버스 색 유틸 추가 |
| `packages/embed/embed/InspectorPanel.tsx`, `components/EditPanel.tsx`, `lib/preview/inline-style.ts`, `lib/style-request/use-style-request-preview.ts`, `lib/main-world/install.ts` | 수정 | `readSettled`·선택 요소 연동·미리보기 훅 및 `ContrastWarning` 패널 연결 |
| `packages/embed/embed/contrast-warning.test.tsx`, `e2e/tests/ui/contrast-warning.spec.ts` | 신규 | 패널 통합 테스트 및 Playwright 브라우저 E2E 6건 추가 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | `packages/embed` 단일 패키지 읽기 전용 안내 설계, `picked-element` 공용화, `var()` `확인 불가` 기준 및 6단계 구현 계획 수립([spec.md](spec.md), [plan.md](plan.md)) |
| 정적 분석·린트 | Pass | `pnpm lint` (Exit 0), `pnpm typecheck` (Exit 0), `pnpm typecheck:e2e` (Exit 0), `pnpm build` (Exit 0, `inspector.iife.js` `647,064 bytes < 786,432`) |
| 단위·통합 테스트 | Pass | `@csspicker/embed` 143/143 (`2,052 tests`, `layout-confirm.test.tsx` 단독 `181/181`) |
| 브라우저 검증(Playwright) | Pass | Playwright `contrast-warning.spec.ts` 6/6 PASS (콘솔 에러 0건) |
| 전역 배포(sync/Status)·인코딩 | Pass | UTF-8 No BOM · 순수 LF · 파일 끝 개행 (전역 배포 대상 저장소 아님) |
| 정합성 게이트 | 조건부-실행 / 근거: Tier 2 + 신규 UI·preview 동작 / 방식: 1-pass (PASS, 46/46 요구, 13/13 컨벤션) / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 매트릭스) |
| zAgent-conformance-reviewer | `PASS` | 1-pass `PASS` (`04753d62`, 46/46 요구, 13/13 컨벤션, 결함 0건) |

## 잔여 리스크 및 후속
- 후속 intent 후보: 글자 내용 변경과 대비 경고 겹침 제어는 후속 `INT-20261225-011038`에서 인계·처리 완료
- 알려진 제약: 아이콘·테두리 대비, hover/focus/active 상태 대비, 색 자동 보정, 배경 이미지·그라데이션 및 미계산 `var()`(`확인 불가`)는 범위 밖 / 롤백: `git revert`로 복원 가능

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/` 미존재 저장소) · 커밋/PR: `- (미확정)`

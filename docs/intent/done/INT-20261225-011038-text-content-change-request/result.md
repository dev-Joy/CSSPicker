# Result: 글자 내용 변경 요청
- Intent: [INT-20261225-011038](intent.md) | 완료일: 2026-12-30 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 공유 계약 SSOT(`INT-20261204-014556` `spec.md` §6.1.8·§6.1.20·§6.4.4) 선행 갱신 후 `packages/shared`·`daemon`·`mcp-server`·`embed` 전 계층에 별도 변경 종류 `text_change`를 도입해 따옴표 묶인 글자 변경의 로컬 해석(토큰 0·AI 미전송)·텍스트 노드 미리보기/원복·에이전트 전달을 구현했다.
- `INT-20261225-011042`의 `picked-element.ts` 재사용 및 대비 경고 겹침 제어를 연결했고, 사용자 승인을 거쳐 `fiber-tree.ts`의 `canonicalHostRootOf`(React 19 `key` 리마운트 중복 집계 수정)와 `docs/code-asset-index/COMPONENTS.md`(959건)를 함께 반영했다.
- `pnpm lint`·`typecheck` 6/6·`typecheck:e2e`·`build` 6/6(`inspector.iife.js` `673,118 bytes < 786,432`), 패키지별 테스트·Playwright 23/23 및 `zAgent-conformance-reviewer` 2-pass `PASS` + `PASS`(신규 결함 0건)로 완료했다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | 수정 | §6.1.8·§6.1.20·§6.4.4 `text_change` 공유 계약 선행 갱신 |
| `packages/shared/src/schemas/text-change.{ts,test.ts}`, `packages/shared/src/schemas/{codes,http,mcp,pending-change}.ts` | 신규·수정 | `text_change` 스키마·가드·오류 코드·HTTP/MCP/PendingChange 계약 확장 및 단위 테스트 |
| `packages/daemon/src/{routes/changes,runner/prompt-builder,change-store,pipeline/change-pipeline,isolation/workspace-isolation-filter}.ts` | 수정 | 데몬 `text_change` 수신·저장·파이프라인·워크스페이스 격리·프롬프트 데이터 블록 처리 |
| `packages/mcp-server/src/{daemon-client,pending-view,tools}.ts` | 수정 | MCP 클라이언트·뷰·도구 설명에 `text_change` 조회 및 이전/이후 문자열 전달 연동 |
| `packages/embed/lib/text-request/{parse-text-request,use-text-request}.ts`, `lib/preview/text-preview.ts`, `lib/edit-store/resend-item.ts` | 신규·수정 | 따옴표 구절 로컬 파서·AI 차단 훅·텍스트 노드 미리보기/원복·재전송 항목 처리 |
| `packages/embed/lib/main-world/fiber-tree.ts` | 수정 | `canonicalHostRootOf` 도입으로 React 19 `key` 리마운트 중복 집계 수정(사용자 승인) |
| `examples/vite-react19-shadcn-tw4/src/components/TextCases.tsx`, `e2e/tests/ui/text-change.spec.ts` | 신규 | 텍스트 변경 케이스 픽스처 및 Playwright E2E 3건 추가 |
| `docs/code-asset-index/COMPONENTS.md` | 수정 | 신규/수정 자산 반영(959건 동기화) |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | 4패키지(`shared`·`daemon`·`mcp-server`·`embed`) 공유 계약 확장, 하위 호환, 따옴표 전용 로컬 해석·AI 차단 및 8단계 구현 계획 수립([spec.md](spec.md), [plan.md](plan.md)) |
| 정적 분석·린트 | Pass | `pnpm lint` (Exit 0, 0 errors, `verify-invariants` 19/19, `verify-docs` 0), `pnpm typecheck` (6/6, Exit 0), `pnpm typecheck:e2e` (Exit 0), `pnpm build` (6/6, `inspector.iife.js` `673,118 bytes < 786,432`) |
| 단위·통합 테스트 | Pass (환경 제약 예외 포함) | `shared` 485/485 · `mcp-server` 49/49 · `daemon` (`prompt-builder` 15/15, `change-store` 28/28, `changes` `text_change` 2/2, `change-pipeline` `text_change` 1/1) · `embed` 146/146 (`2,125/2,125`, `parse-text-request` 40/40, `text-preview` 11/11, `text-change` 17/17, `fiber-tree` 9/9, `layout-confirm` 단독 `181/181`) · `csspicker` 290/290 · `vite-plugin` 10/10 (환경 제약 예외: Windows NTFS/POSIX 기존 4파일, 사용자 합의 비차단 예외) |
| 브라우저 검증(Playwright) | Pass | Playwright `text-change.spec.ts` 3/3 · `contrast-warning.spec.ts` 6/6 · `style-preview-llm.spec.ts` 14/14 (콘솔·페이지 에러 0건) |
| 전역 배포(sync/Status)·인코딩 | Pass | UTF-8 No BOM · 순수 LF · 파일 끝 개행 (전역 배포 대상 저장소 아님) |
| 정합성 게이트 | 필수(하드) / 근거: ① Tier 3, ② 공개 계약 변경 / 방식: 2-pass (1차 PASS + 2차 PASS, 신규 결함 0건) / 미검증: Windows NTFS/POSIX 기존 4파일 환경 제약(사용자 합의 비차단 예외) | 오케스트레이터 게이트 판정 기록(§A 매트릭스) |
| zAgent-conformance-reviewer | `PASS` | 1차 `PASS` (`579bf352`) + 2차 `PASS` (`cfafe0ac`), 신규 결함 0건 |

## 잔여 리스크 및 후속
- 후속 intent 후보: `INT-20261225-003526` Phase 2(`schemas.ts`·`InspectorPanel.tsx` 책임별 분리)로 인계 완료
- 알려진 제약: ① Windows 호스트 NTFS/POSIX 기존 4파일 테스트 환경 제약(사용자 합의 비차단 예외) ② 따옴표 없는 글자 변경·HTML 삽입·i18n 번역 파일 자동 수정·복수 텍스트 노드 요소는 범위 밖 / 롤백: `git revert`로 복원 가능

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/` 미존재 저장소) · 커밋/PR: `- (미확정)`

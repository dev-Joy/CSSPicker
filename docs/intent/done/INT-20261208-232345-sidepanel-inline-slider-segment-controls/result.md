# Result: SidePanel 인라인 슬라이더·세그먼트 조작 컨트롤 (playground UX 접목)
- Intent: [INT-20261208-232345](intent.md) | 완료일: 2026-12-09 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- `DeclarationRow` 행에 네이티브 `<input type="range">` 인라인 슬라이더(`ValueSlider`)와 키워드 세그먼트(`KeywordSegment`)를 추가하고, 텍스트 입력·UnitSelect와 양방향 동기화를 유지했다(신규 9 + 수정 5 = 14파일).
- 슬라이더 입력은 rAF 1프레임 1회로 합쳐 마지막 값만 PREVIEW_SET으로 보내고, pending은 기존 "Pending 일괄 전송" 시 최종값 1건만 기록된다(드래그 중 데몬 호출 증가 0건).
- 정합성 게이트 1차 FAIL(E-8) → `key={item.changeId + ':' + property}` 재마운트로 rAF 대기 콜백 취소 → 재판정 PASS_WITH_NOTES. extension test 104 files / 719 tests passed, typecheck·lint·build exit 0.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/extension/components/ValueSlider.tsx` | 신규 | 네이티브 `<input type="range">` 인라인 슬라이더 — rAF 1프레임 1회 합치기(마지막 값 보존, 언마운트·단위 변경·changeId 전환 시 `cancelAnimationFrame`) |
| `packages/extension/components/ValueSlider.test.tsx` | 신규 | AC-1~AC-6·AC-10(프레임 합치기·범위 확장·disabled) 회귀 |
| `packages/extension/components/KeywordSegment.tsx` | 신규 | 키워드 세그먼트 컨트롤 — `role="group"`·`aria-label`·`aria-pressed` |
| `packages/extension/components/KeywordSegment.test.tsx` | 신규 | AC-7(선택지 6종·`aria-pressed`·클릭 `onChange` 1회) 회귀 |
| `packages/extension/lib/diff/keyword-options.ts` | 신규 | 키워드 선언(display·flex-direction·align-items·justify-content·text-align)별 선택지 상수 |
| `packages/extension/lib/diff/keyword-options.test.ts` | 신규 | 선택지 목록·목록 밖 값 판정 테스트 |
| `packages/extension/lib/diff/slider-range.ts` | 신규 | 단위별 범위표(px 0–200/1, rem 0–10/0.125, % 0–100/1) + 현재값 포함 확장 + margin 계열만 음수 `min=-max` |
| `packages/extension/lib/diff/slider-range.test.ts` | 신규 | 범위표·범위 밖 값 확장·음수 허용 테스트 |
| `packages/extension/lib/testing/raf.ts` | 신규 | 테스트용 fake rAF 헬퍼 |
| `packages/extension/components/DeclarationRow.tsx` | 수정 (+24/−3) | 행에 슬라이더·세그먼트 인라인 삽입(`DeclarationRowProps` 시그니처 불변) |
| `packages/extension/components/DeclarationRow.test.tsx` | 수정 (+184) | AC-1~AC-8 통합 회귀(텍스트↔슬라이더↔단위 동기화 포함) |
| `packages/extension/components/EditPanel.tsx` | 수정 (+1/−1) | `key={item.changeId + ':' + property}`로 재마운트 유도 — rAF 대기 콜백 취소(E-8 수정) |
| `packages/extension/components/EditPanel.test.tsx` | 수정 (+41/−2) | changeId 전환 시 대기 rAF 취소 회귀 1건 추가(총 22건) |
| `packages/extension/lib/edit-store/effects.test.ts` | 수정 (+40) | AC-9 — 드래그 10회 `postChanges` 0건 → `sendPending` 1회 최종값 1건 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | [plan.md](plan.md) §1 Tier 2 산정 · §2 Steps 1–6 · §4 게이트 `조건부-실행` |
| 정적 분석·린트 | Pass | `pnpm --filter @csspicker/extension typecheck` exit 0 · `pnpm lint` exit 0(`verify-invariants: OK`, 위반 0) · 변경 14파일 `oxfmt --check` 전건 exit 0 (`zAgent-code-tester` 원시 출력) |
| 단위·통합 테스트 | Pass | `pnpm --filter @csspicker/extension test` → 104 files / 719 tests passed, 실패 0 · `pnpm --filter @csspicker/extension build` exit 0(`[verify-manifest] ok`) (`zAgent-code-tester` 원시 출력) |
| 브라우저 검증(ego→Aside→Playwright) | 미수행(사유: NFR-6 SidePanel 드래그 실측은 Tier 2 선택 항목 — 잔여 항목 2 참조) | 해당 없음 |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: `~/.zAgentSet` 배포 자산 변경 0건) / 인코딩: 대상 4파일 + `INDEX.md` CR 0·UTF-8 No BOM·EOF 개행 | 본 회차 `grep -c $'\r'` 결과 |
| 정합성 게이트 | `조건부-실행` / 근거: 저위험 조건 ① 미충족(변경 파일 14개 > 3) / 방식: `1-pass` + 재판정 1회 / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 매트릭스) |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES`(1차 FAIL E-8 → 수정 후 재판정, 신규 결함 0) | 판정 리포트 요약 |

## AC 실측 기록
| AC | 결과 | 증거 |
| :--- | :--- | :--- |
| AC-1~AC-2 (슬라이더 렌더·onChange) | Pass | `DeclarationRow.test.tsx` `input[type="range"][aria-label="padding 슬라이더"]` value `12` → 24 입력 시 `onChange("24px")` 1회 |
| AC-3~AC-4 (단위별 범위·텍스트→슬라이더) | Pass | rem `min 0`/`max 10`/`step 0.125`, px `max 200`/`step 1`, `40px` rerender 시 value 40 |
| AC-5~AC-6 (auto disabled·범위 밖/비숫자) | Pass | auto `disabled`, `350px` → max ≥ 350·value 350, `calc(1px + 2px)` → disabled·`onChange` 미호출 |
| AC-7 (키워드 세그먼트) | Pass | `role="group"`·버튼 6개(block·inline·inline-block·flex·grid·none)·`block` `aria-pressed="true"`·`flex` 클릭 `onChange` 1회 |
| AC-8 (목록 밖 키워드) | Pass | `color` → range·세그먼트 0개(기존 텍스트 입력만) |
| AC-9 (드래그→pending 1건) | Pass | 동일 changeId `draft/update` 10회 → `postChanges` 0건·PREVIEW_SET ≥ 1건, `sendPending` 1회 → `postChanges` 1회·최종값 1건 |
| AC-10 (프레임 합치기) | Pass | 같은 프레임 input 5회 → 1회 전달·마지막 값(fake rAF) |
| AC-11 (계약 불변) | Pass | `git diff --stat -- packages/shared packages/daemon packages/extension/package.json THIRD_PARTY_NOTICES.md` **0행** (`DeclarationRowProps`·`ValueSliderProps`·`DraftPatch`·메시지 스키마 diff 0) |
| AC-12 (회귀) | Pass | 기존 `DeclarationRow` 3건·`EditPanel` 21건·`UnitSelect` 2건 유지 + `typecheck`·`lint` 통과. `pnpm format:check`는 **exit 1**이나 원인이 미수정 파일 `packages/extension/lib/messages/install-content.ts` 1건(HEAD와 바이트 동일, HEAD 사본도 동일 실패 → 사전 결함)이라 NOTE 처리 |

## 수정 루프
- 정합성 게이트 1-pass 1회차 **FAIL**: E-8 — rAF 대기 중 changeId 전환 시 대기 콜백 미취소로 1프레임 내 다른 초안 값 오염 가능.
- 수정: `EditPanel.tsx:169` `key={property}` → `key={item.changeId + ':' + property}` 리마운트 유도로 `ValueSlider` 정리 effect가 `cancelAnimationFrame` 수행. 회귀 테스트 1건 추가(총 EditPanel 22건).
- 재판정 1-pass → **PASS_WITH_NOTES**(동일 결함 재판정, 루프 카운터 미계상). 수정 루프 사용 1/3.

## 잔여 리스크 및 후속
- 후속 intent 후보: `install-content.ts` 사전 포맷 결함 1줄 미정리 → 전역 `pnpm format:check` 상시 exit 1(이번 범위 제외 결정). — **해소**: import 1줄 병합(커밋 `cdaab1e`), `pnpm format:check` 416파일 exit 0.
- 후속 검증: NFR-6 브라우저 실측 미수행 — Chrome 114+ SidePanel에서 드래그 중 미리보기 실시간 반영·큐 미기록, "Pending 일괄 전송" 후 1건 기록 확인 필요(Tier 2 선택 항목). — **이월**: 신규 intent [INT-20261209-162739](../../planned/INT-20261209-162739-sidepanel-slider-browser-e2e/intent.md)(SidePanel 슬라이더·세그먼트 브라우저 실측 E2E 검증)로 분리.
- 후속 의사결정: 프리셋 버튼(D-03) INBOX 아이디어 등록 여부 미확인. — **등록 확인**: `docs/intent/_ideas/INBOX.md:8` `IDEA-20261208-232447`.
- 후속 도구 수정: `z_skill_git_commit`이 `.claude/worktrees/`를 탐색 대상에서 제외하지 않는 문제 → 재발 방지 후속 필요. — **미해결 유지**: zAgentSet 배포 자산 수정은 별도 승인 대상.
- 알려진 제약: `key`가 `changeId:property` 문자열 결합이라 향후 changeId 생성기에 콜론이 포함되면 이론적 키 충돌 가능(현재 2종 생성기 모두 콜론 미포함, 실위험 낮음). — **종결(조치 없음)**: `changeId` 생성기 2종(uuid·`draft-<base36>-<hex>`) 모두 콜론 미포함, CSS property 이름에도 콜론 부재로 충돌 성립 불가.
- 롤백: `git revert 1e12aa9`(또는 `git checkout e8a4bbb -- packages/extension`) — 신규 9파일 삭제 + 수정 5파일 복원.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/WORKS_HISTORY.md` 미기록(사유: 저장소에 `docs/works/` 부재) · 커밋/PR: `1e12aa9`
- 커밋 상세: `main` `1e12aa9` — 22파일(+782/−14), `package.json`·`VERSION` 0.1.108 → 0.1.111, `CHANGELOG.md`·`VERSION_HISTORY.md` 동일 커밋 포함
- 커밋 사고·정정: `z_skill_git_commit` 멀티레포 탐색이 `.claude/worktrees/layer-3d-detached-window` 워크트리까지 침범해 무관 38파일을 같은 메시지로 커밋(`92936e6`) → `git reset --soft e8a4bbb`로 정정, 변경 40건 전량 보존(유실 0건)

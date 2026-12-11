---
id: INT-20261211-140651
title: 3D 삭제 후 문서 잔존 정리
status: done
priority: P2
created: 2026-12-11
updated: 2026-12-11
updated_at: 2026-12-11T15:39:30+09:00
---

# Intent: 3D 삭제 후 문서 잔존 정리

## 문제 (Problem)
- 3D 기능 전면 삭제 후에도 공유 계약 spec, README, COMPONENTS.md에 3D 기능·수집 관련 서술이나 삭제된 파일의 링크가 남아 있어 문서가 현재 상태와 어긋난다.
- 사용자와 유지보수자는 잘못된 기능 안내·계약 설명·자산 목록을 접할 수 있다.

## 제안 결과 (Proposed outcome)
- 명시된 공유 계약 spec과 README의 3D 서술을 정리하고, `docs/code-asset-index/COMPONENTS.md`를 재생성해 삭제된 파일 링크·자산 수·서술을 현재 상태에 맞춘다.
- 완료된 3D 삭제 intent와 기타 역사적 intent 기록은 보존한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: README와 관련 문서를 통해 기능·계약을 확인하는 사용자 및 개발자.
- 시스템: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md`, `README.md`, `docs/code-asset-index/COMPONENTS.md`.
- 관련 잔존 근거: `PlaygroundNumberField.tsx:6` 주석과 `COMPONENTS.md` 헤더 자산 수·`:331-332` 서술.

## 제약 (Constraints)
- `INT-20261210-235655`의 완료 상태와 기존 완료 intent의 이력은 유지한다.
- 요청된 문서 정리 및 자산 인덱스 재생성만 대상으로 한다. 도달 불가 코드 정리는 별도 제외 아이디어다.
- 정확한 `CAPTURE_3D_SNAPSHOT` 서술 삭제 범위와 보존해야 할 역사적 맥락은 명세 단계에서 확인한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: - [IDEA-20261211-110352] 3D 삭제 후 문서 잔존 정리 — 공유 계약 spec(`docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` :27·§6.4.2 :400·:547)의 `CAPTURE_3D_SNAPSHOT`/3D 수집 언급, README.md 3D 기능 설명(:3·:71·:87·:161·:233), `docs/code-asset-index/COMPONENTS.md` 재생성(삭제 파일 죽은 링크) — 출처: INT-20261210-235655(2026-12-11) + Playground 잔존: `PlaygroundNumberField.tsx:6` 주석, COMPONENTS.md 헤더 자산 수·:331-332 서술 (출처 INT-20261211-002004)
- D-01: 사용자 원문에 명시된 spec·README·COMPONENTS.md를 문서 정리 범위로 삼고, 완료 intent의 기록은 보존한다. 근거: 요청은 문서 잔존 정리이며 삭제 완료 intent의 상태·이력은 보존하도록 명시되어 있다. 폐기 대안: 기존 완료 intent를 수정하거나 코드 삭제 작업과 합친다.
- 참조: `README.md:3,87,161,233` — 3D 기능 설명이 잔존한다.
- 참조: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md:27,400,547` — 3D 수집 및 `CAPTURE_3D_SNAPSHOT` 관련 언급이 잔존한다.
- 참조: `docs/code-asset-index/COMPONENTS.md:3-6,49-54` — 자산 수·삭제 경로 참조가 현재 상태와 맞지 않는다.
- 참조: `docs/intent/done/INT-20261210-235655-remove-layer-3d-view/result.md:52-53` — 문서 잔존 정리가 후속 후보이며 spec·README·COMPONENTS.md가 언급되어 있다.
- 참조: `PlaygroundNumberField.tsx:6` — Playground 잔존 주석이며, 추가 근거는 `COMPONENTS.md` 헤더 자산 수·`:331-332` 서술이다.
- 범위 밖·전제: `IDEA-20261211-110353`의 도달 불가 코드 정리, 3D 기능 복원, `INT-20261210-235655`와 다른 완료 intent의 상태·본문 변경. 대상 문서 외 코드 변경은 요청에 포함되지 않았다.
- 환경·재현: 문서 잔존 상태를 확인하는 작업이다. 원 요청에 별도 OS·브라우저·실행 명령·수치 기준은 제공되지 않았다. 자산 인덱스는 현 저장소 자산을 기준으로 재생성한다.
- 인계 지시: `z_skill_intent_to_specplan`에서 각 원문 위치의 현존 여부를 재확인하고, 삭제할 설명과 보존할 역사적 기록을 구분한다. 문서 정리 후 `docs/code-asset-index/COMPONENTS.md`를 재생성하고 삭제 파일 링크·헤더 자산 수·`:331-332` 서술을 검증한다.

## 미해결 질문 (Open questions)
- [x] 명시된 문서 위치 외의 역사적 3D 언급도 함께 제거할지, 지정 위치에 한정할지 명세 단계에서 정해야 한다. → 답변: 역사 기록도 수정 — 완료된 intent 문서·결과의 3D 언급도 찾아 수정하거나 제거 (2026-12-11)

## 작업 (Tasks)
- [x] T-01 [P2] Spec/Plan Gate를 통과하고 3D 문서 잔존의 제거·보존 범위와 인덱스 재생성 검증 기준을 명세한다. (2026-12-11)

## 결과
- README 5곳·공유 계약 spec 5행의 3D 서술을 정리하고 `COMPONENTS.md`를 재생성(633자산·깨진 링크 0)했다. AC-1~AC-6 Pass·정합성 게이트 `조건부-실행` 1-pass PASS.
- 역사 기록은 보존(`docs/intent` 3D 파일 71 불변, done/cancel diff는 FR-2 대상 1파일만), 코드·`packages` 변경 0건.
- 상세: [result.md](result.md)


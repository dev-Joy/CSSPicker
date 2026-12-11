# Spec: 3D 삭제 후 문서 잔존 정리
- Intent: [INT-20261211-140651](intent.md) | Status: planned | 작성일: 2026-12-11
- Intent updated_at: 2026-12-11T15:39:30+09:00

## 1. 개요
- **문제**: 3D 기능 전면 삭제(`INT-20261210-235655-remove-layer-3d-view` 완료) 후에도 `README.md`, 공유 계약 spec, `docs/code-asset-index/COMPONENTS.md`에 3D 기능·수집 서술과 삭제된 파일 링크가 남아 문서가 현행 상태와 불일치한다. 사용자·유지보수자가 잘못된 기능 안내와 자산 목록을 접한다.
- **목표**: 지정 3개 문서를 현행 코드 상태에 일치시킨다 — README의 3D 서술 5곳 제거, 공유 계약 spec의 현행 기능 서술에서 3D·`CAPTURE_3D_SNAPSHOT` 제거(역사적 결정 기록·존치 스키마는 보존), `COMPONENTS.md` 재생성으로 깨진 링크 0건·자산 수 정합.
- **배경 (D-01)**: 사용자 원문에 명시된 spec·README·COMPONENTS.md를 문서 정리 범위로 삼고, 완료 intent의 기록은 보존한다. 근거: 요청은 문서 잔존 정리이며 삭제 완료 intent의 상태·이력은 보존하도록 명시되어 있다. 폐기 대안: 기존 완료 intent를 수정하거나 코드 삭제 작업과 합친다.
- **HITL 확정 범위 (2026-12-11)**: **현행 문서 + 공유 계약 spec만 정리**하고, 3D 기능 완료/취소 intent(`INT-20261210-003123`·`INT-20261209-165952`·`INT-20261209-165953` 등)의 `spec.md`/`plan.md`/`result.md` 본문은 **역사 기록으로 보존**한다. (intent `## 미해결 질문` `[x]` 답변 "역사 기록도 수정"은 본 확정으로 대체 — D-01 및 본 절이 우선)
- **인계 지시**: 각 인용 `경로:라인`의 현존 여부를 재확인하고, 삭제할 현행 기능 서술과 보존할 역사적 기록을 구분한 뒤 `COMPONENTS.md`를 재생성하고 링크·자산 수를 검증한다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
1. **`README.md` 3D 서술 5곳 제거** — `:3`(현재 구현 기능 목록의 "3D 레이어 뷰"), `:71`(구성도 "장수명 WebSocket 호스트·Pick·편집·3D 뷰"), `:87`(SidePanel 설명 "…배치 큐·3D 레이어 뷰를 제공합니다"), `:161`(5.3 사용 흐름 7번 "3D 레이어 뷰(선택)" 항목 전체), `:233`(구현 현황 표 "프리뷰 엔진·Shadow DOM Overlay·`:hover` 고정·3D 레이어 뷰"). 서술 문장·구분자(`·`) 정합만 최소 수정한다.
2. **공유 계약 spec 3D 서술 정리 (6행 판정 = 5행 정리 + 1행 보존)** — `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md`: `:13`("Extension UI·편집·프리뷰·3D"), `:27`("3D 레이어 뷰(스냅샷 수집·렌더·캡처 시퀀스)" 및 "프리뷰/3D 내부 메시지(`PREVIEW_*`, `SET_HOVER_PIN`, `CAPTURE_3D_SNAPSHOT` 등)"), `:161`(스니펫 주석 "(3D 공유)"), `:434`(§6.4.2 `CAPTURE_3D_SNAPSHOT`), `:581`("3D 수집/렌더") 정리. `:639`(D-01 폐기 대안)은 현행 기능 서술이 아니므로 **보존**.
3. **`docs/code-asset-index/COMPONENTS.md` 재생성** — 삭제된 `packages/extension/components/layer-3d`·`packages/extension/lib/layer-3d` 스캔 디렉터리 목록(`:5`)과 "총 인덱싱 자산: 815 건"(`:6`) 및 깨진 링크 183건(고유 경로 35개, 2026-12-11 `--strict-links` 실측)을 현행 자산 기준으로 갱신한다. 재생성 명령으로 파일 전체를 재작성하며 수기 편집하지 않는다.

### Out-of-scope
- 3D 기능 완료/취소 intent(`done/`·`cancel/` 하위)의 `intent.md`·`spec.md`·`plan.md`·`result.md` **본문 일절 수정 금지**(역사 기록 보존 — HITL 2026-12-11).
- 코드 변경 일체(Extension·`packages/shared`·데몬·MCP): `packages/shared/src/schemas/layer-3d.ts`의 `LayerRectSchema`는 **존치**, 코드는 현행 유지.
- 3D 기능 복원·재구현, 도달 불가 코드 정리(`IDEA-20261211-110353` 별도 아이디어), `PlaygroundNumberField.tsx:6` 주석 변경(3D 언급 없음 — 실측).
- `docs/works/` 기록 변경, `docs/intent/INDEX.md` 외 인덱스 임의 수정, `_ideas/` 4대 파일 전이.
- 코드 주석 `packages/shared/src/schemas/react-target.ts:24`의 "(3D 공유)" 문구는 **코드 변경 0건 원칙에 따라 보존**한다. doc-code 드리프트는 후속 후보이며 필요 시 별도 intent로 분리한다.

## 3. 영향 시스템 · 모듈 · 데이터
| 대상 | 실존 위치(실측) | 현행 내용 | 처리 |
| :--- | :--- | :--- | :--- |
| `README.md` | `:3`, `:71`, `:87`, `:161`, `:233` | 3D 레이어 뷰 기능·구성도·SidePanel 설명·사용 흐름·구현 현황 서술 | 5곳 제거 |
| `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | `:13`, `:27`, `:161`, `:434`, `:581` | ② 소유 범위·`CAPTURE_3D_SNAPSHOT`·슬롯 주석·소비 앵커 표의 3D 언급 | 5행 정리 |
| 동일 spec | `:19`, `:63`, `:639` | 초기 도구 스택 "순수 CSS 3D"(역사적 결정), `schemas/layer-3d`(실존 스키마), D-01 폐기 대안 | 보존 |
| 동일 spec | `:70` | "② 모듈(`preview`, `edit-store`, `diff`, `hover-pin`, `layer-3d`, `overlay`)…은 ② 소관" | 보존(소유 경계 기록·기능 서술 아님 — §7 E-6) |
| `docs/code-asset-index/COMPONENTS.md` | `:5`(스캔 디렉터리 목록), `:6`("총 인덱싱 자산: 815 건") | 삭제 디렉터리 2종 포함, 자산 수 드리프트, 깨진 링크 183건(고유 경로 35개) | 파일 전체 재생성 |
| `packages/extension/components/layer-3d/` | 부재(실측) | — | 링크 제거 대상(재생성으로 해소) |
| `packages/extension/lib/layer-3d/` | 부재(실측) | — | 링크 제거 대상(재생성으로 해소) |
| `packages/shared/src/schemas/layer-3d.ts` | 존재 — `LayerRectSchema`(`:4`), `LayerRect` 타입(`:11`) | 계약 스키마 유지 | 무변경 |
| `packages/extension/components/PlaygroundNumberField.tsx:6` | 존재 — 3D 언급 없음(실측) | — | 변경 대상 아님 |

- **데이터·스키마**: DB·마이그레이션·런타임 스키마 변경 0건. 문서(마크다운)만 변경한다.
- **의존 영향**: 코드 경로 무변경이므로 `packages/shared` ← `daemon`·`mcp-server`·`extension` 의존 방향·공유 계약 계약(§4 코드 컨벤션 2) 영향 없음.

## 4. 기능 요구사항 (FR-n)
### FR-1 `README.md`의 3D 서술 제거
- `:3` 문장에서 "·3D 레이어 뷰(`docs/intent/done/INT-20261204-014557-extension-picker-editor-ui/`)" 부분을 제거하고 나머지 기능 열거·문장 구조를 유지한다.
- `:71` 구성도 SidePanel 라벨을 "장수명 WebSocket 호스트·Pick·편집"으로 정리한다(정렬·박스 폭 유지).
- `:87` SidePanel 행 설명에서 "·3D 레이어 뷰"만 삭제하고 "배치 큐"로 문장을 종결한다.
- `:161` 5.3 사용 흐름의 7번 항목("**3D 레이어 뷰(선택)** — …")을 **줄 전체 삭제**한다. 7번이 마지막 항목이므로 **후속 항목 번호 재정렬 불필요**(1~6 유지).
- `:233` 구현 현황 표 셀을 "프리뷰 엔진·Shadow DOM Overlay·`:hover` 고정"으로 정리한다.
- 그 외 README 문장·표 구조·링크는 무변경.

### FR-2 공유 계약 spec의 현행 기능 서술에서 3D·`CAPTURE_3D_SNAPSHOT` 제거
- `:13`: ② intent 설명을 "(Extension UI·편집·프리뷰)"로 정리한다.
- `:27`: ② 소유 항목에서 "3D 레이어 뷰(스냅샷 수집·렌더·캡처 시퀀스)"를 제거하고, 메시지 타입 열거를 "프리뷰 내부 메시지(`PREVIEW_*`, `SET_HOVER_PIN` 등)"로 정리한다(`SET_HOVER_PIN`은 프리뷰 기능이므로 보존).
- `:161`: `slotSelector` 주석에서 "(3D 공유)"를 제거하고 필드 설명만 남긴다.
- `:434`: 메시지 네임스페이스 분리 서술에서 `CAPTURE_3D_SNAPSHOT`을 제거한다(①`PICK_*`·`NONCE_HANDSHAKE` / ②`PREVIEW_*`·`SET_HOVER_PIN` 분리는 유지).
- `:581`: ② 소비자 행에서 "3D 수집/렌더·" 및 3D 관련 항목만 제거하고 나머지 앵커·소유 항목은 보존한다.
- **보존**: `:19`(초기 도구 스택 "순수 CSS 3D" — 역사적 결정 기록), `:63`(`schemas/layer-3d` — `packages/shared/src/schemas/layer-3d.ts` 실존, `LayerRectSchema` 유지), `:639`(D-01 폐기 대안 "3D 우선" — 현행 기능 서술 아님), `:70`(② 모듈 소유 경계 목록).
- 스키마 설명·API 표·결정 기록(`D-n`)·인용 링크는 변경하지 않는다.

### FR-3 `COMPONENTS.md` 재생성 및 깨진 링크 0건
- 다음 명령으로 파일 전체를 재생성한다(수기 편집 금지):
  `bash ~/.zAgentSet/skills/z_skill_code_asset_indexer/scripts/code-asset-indexer.sh -p . -f --strict-links`
- 재생성 후 `:5` 스캔 디렉터리 목록에서 `packages/extension/components/layer-3d`·`packages/extension/lib/layer-3d`가 사라지고, `:6` 자산 수가 재생성 실측값과 문자열 일치(자산 수 633 실측)하며, 깨진 상대 링크가 0건이어야 한다.
- 자산 수 변동(815 → 633, 실측)은 삭제 파일 반영에 따른 정상 결과이며 회귀가 아니다.

### FR-4 완료/취소 intent·코드 무변경
- `docs/intent/done/`·`docs/intent/cancel/` 하위 3D 관련 intent 문서 본문·`status`·폴더 위치를 변경하지 않는다.
- 본 작업 대상 3파일 외 소스 코드·설정·`docs/works/`를 변경하지 않는다(`git diff --stat` 기준).

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 인코딩**: 대상 3파일 모두 **UTF-8 (No BOM)**·**순수 LF**(CR 0건)·파일 끝 개행·2-space 들여쓰기 유지(프로젝트 `.editorconfig`·`.gitattributes` SSOT).
- **NFR-2 백업 금지**: intent 관련 문서를 포함해 `.bak` 사본을 0건 생성한다(이력은 git).
- **NFR-3 최소 변경**: 문서 외 변경 0건, 대상 3파일 외 diff 0건. 표 정렬·열 구성·링크 형식·문장 어미 등 무관 포맷은 건드리지 않는다.
- **NFR-4 재현성**: 재생성 명령 1회로 `COMPONENTS.md`가 결정적으로 재현되고, `--strict-links` 위반 시 exit 2로 실패가 드러난다.

## 6. 인터페이스 · 데이터 스키마
- **[확정] 문서 인터페이스(변경 없음)**: `README.md` 절 번호(1~6)·표 열 구성, 계약 spec의 섹션 번호(`§6.1`~`§6.8`)·앵커 번호 규약, `COMPONENTS.md` 헤더 5행 구조(제목·생성일시·환경·스캔 대상·총 자산)와 상대 경로 링크 형식을 그대로 유지한다.
- **[확정] 코드 계약(변경 없음)**: `packages/shared/src/schemas/layer-3d.ts`의 `LayerRectSchema`(`:4`)·`LayerRect`(`:11`)는 유지한다. 계약 타입 재정의·import 경로 변경 없음.
- **[확정] 메시지 계약(변경 없음)**: `PREVIEW_*`·`SET_HOVER_PIN` 네임스페이스 서술은 유지하고 `CAPTURE_3D_SNAPSHOT` 서술만 제거한다(런타임 코드에 이미 부재).
- **[초안] 없음** — 본 작업은 문서 서술 정리에 한정되며 신규 인터페이스·스키마를 도입하지 않는다.
- **자산 인덱스 산출물 계약**: `COMPONENTS.md`는 생성 스크립트 산출물이며, 수기 편집분은 다음 재생성 시 유실된다. 따라서 변경은 반드시 스크립트 재실행으로만 수행한다.

## 7. 예외 · 엣지 케이스
- **E-1 5.3 목록 삭제 후 번호 공백**: 7번이 마지막 항목이므로 삭제 시 1~6만 남아 재정렬이 필요 없다. 삭제 후 빈 줄 1개만 남지 않도록 인접 블록(`> **팁**`)과의 간격을 유지한다.
- **E-2 `SET_HOVER_PIN` 오삭제**: `SET_HOVER_PIN`은 프리뷰(`:hover` 고정) 기능이므로 3D 문자열 일괄 삭제 시 함께 지우지 않는다. 3D 관련 토큰(`CAPTURE_3D_SNAPSHOT`, "3D 레이어 뷰", "3D 수집/렌더", "(3D 공유)", "·3D 뷰", "·3D")만 개별 판정한다.
- **E-3 계약 spec 보존 행 오삭제**: `:19`·`:63`·`:639`·`:70`은 각각 역사적 결정·실존 스키마·폐기 대안·모듈 소유 경계이므로 삭제 대상이 아니다. `rg -n "3D"`가 0건이 되지 않는 것이 정상이며, 잔존 목록이 §8 AC-2와 정확히 일치해야 한다.
- **E-4 LayerRect 계약 유지로 코드 변경 불필요**: `layer-3d.ts`가 `LayerRectSchema`만 남긴 상태로 `packages/shared`에 존치하므로 `COMPONENTS.md` 재생성 시 `packages/shared/src/schemas` 스캔 결과에서 해당 자산은 유지된다. 링크 삭제 대상이 아니다.
- **E-5 인덱서 재생성 시 자산 수 변동**: 815 → 633(실측) 변동은 삭제된 `layer-3d` 디렉터리 자산(20여 파일)과 그에 딸린 참조가 빠진 정상 결과다. 변동 자체를 회귀로 판정하지 않고, 스캔 대상·깨진 링크 0건을 판정 기준으로 삼는다.
- **E-6 `:70` 잔존(범위 밖 후속 후보)**: ② 모듈 소유 경계 목록의 `layer-3d` 표기는 기능 서술이 아닌 소유 경계 기록이므로 보존한다. 후속 정리가 필요하면 별도 intent로 분리한다(본 spec 범위 확장 금지).
- **E-7 재생성 실패**: `--strict-links`가 exit 2를 반환하면 부분 산출물을 커밋하지 않고 원인 링크를 보고한 뒤 `git checkout -- docs/code-asset-index/COMPONENTS.md`로 롤백한다.
- **E-8 역사 기록 오염 방지**: `done/`·`cancel/` intent를 실수로 수정한 경우 즉시 `git checkout -- <경로>`로 원복하고, 무변경을 `git diff --stat`로 재확인한다.

## 8. 수용 기준 (AC-n)
| # | 수용 기준 | 검증 명령·판정 |
| :--- | :--- | :--- |
| **AC-1** | `README.md`에 3D 서술이 0건이다. | `grep -n "3D\|CAPTURE_3D" README.md` → 출력 0건(exit 1) |
| **AC-2** | 공유 계약 spec의 3D 잔존이 지정 보존 행뿐이다. | `rg -n "3D" docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` → `:19`·`:639` 2건만, `rg -n "CAPTURE_3D_SNAPSHOT" <동일 파일>` → 0건, `rg -n "layer-3d" <동일 파일>` → `:63`·`:70` 2건만 |
| **AC-3** | `COMPONENTS.md` 깨진 링크 0건·자산 수 갱신. | `bash ~/.zAgentSet/skills/z_skill_code_asset_indexer/scripts/code-asset-indexer.sh --verify-only docs/code-asset-index/COMPONENTS.md --strict-links` → **exit 0**(깨진 링크 0 — `--strict-links` 없이는 깨진 링크가 있어도 exit 0이므로 필수 조합), `rg -n "layer-3d" docs/code-asset-index/COMPONENTS.md` → **1건**(LayerRect 행, `packages/shared/src/schemas/layer-3d.ts` 실존 스키마), 삭제된 `components/layer-3d`·`lib/layer-3d` 경로 참조 → **0건**, `rg -n "3D" docs/code-asset-index/COMPONENTS.md` → **0건**, `:6` 자산 수 = 재생성 실측값과 문자열 일치(자산 수 633 실측) |
| **AC-4** | 변경 범위가 대상 3파일로 한정되고 `.bak` 0건이다. | `git diff --stat -- README.md docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md docs/code-asset-index/COMPONENTS.md` → **3파일**, 그 외 경로에 작업 시작 기준선 대비 신규 변경 **0건**(선행 변경 `docs/intent/INDEX.md`·`_ideas/*`와 동시 작업 untracked intent는 기준선으로 제외), `git status --porcelain \| grep -c "\.bak$"` → 0 — Phase 1 수명주기 변경(`intent.md`·`INDEX.md`)은 본 작업 범위와 별도 |
| **AC-5** | `layer-3d` 참조 판정이 문서화된 잔존 집합과 일치한다. | `rg -l "layer-3d" docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` → 파일 1건 반환(정상, `:63`·`:70` 잔존), `rg -n "layer-3d" docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` → `:63`·`:70` 2건만 |
| **AC-6** | 3D 완료/취소 intent 역사 기록이 불변이다. | `git diff --stat -- docs/intent/done docs/intent/cancel` → **FR-2 대상 계약 spec 1파일만**(그 외 done/cancel 문서 0건), `grep -rl "3D" docs/intent \| grep -v "INT-20261211-140651" \| wc -l` → **71** 불변(작업 전 실측 기준값, 2026-12-11) |

## 9. 가정과 리스크
### 가정
- A-1: 3D 기능은 이미 완전히 삭제되었고(`components/layer-3d`·`lib/layer-3d` 부재 실측), 본 작업은 문서 서술만 정리한다.
- A-2: `LayerRectSchema`는 다른 기능에서 계속 사용되므로 `layer-3d.ts`와 계약 spec `:63`은 존치 대상이다(실사용처: `packages/extension/lib/messages/schemas.ts:201` `LayerRectSchema.safeParse(rect)`).
- A-3: `COMPONENTS.md`는 생성 스크립트 산출물이므로 재생성만으로 정합이 회복된다(DryRun 실측: 38디렉터리/159파일/633자산, exit 0).

### 리스크
- R-1 **역사 기록 훼손**: `done/`·`cancel/` 하위 3D intent 70여 파일을 실수로 수정할 위험 → AC-6 기준값(71) 대조·`git diff --stat -- docs/intent/done docs/intent/cancel` 0건으로 차단.
- R-2 **보존 행 오삭제로 계약 설명 손실**: `:19`·`:63`·`:639`·`:70` 삭제 시 역사적 결정·스키마 근거가 사라짐 → AC-2 잔존 집합 고정으로 차단.
- R-3 **인덱서 재생성 범위 확대**: 재생성은 파일 전체를 덮어쓰므로 다른 섹션에 무관 변동이 생길 수 있음 → 변동을 정상으로 인정하되 스캔 대상·깨진 링크 0건·자산 수 3항목만 판정(E-5).
- R-4 **문자열 일괄 치환 부작용**: `3D` 일괄 치환은 `SET_HOVER_PIN`·`layer-3d`·"순수 CSS 3D"를 훼손할 수 있음 → E-2·E-3의 행 단위 개별 판정으로 대체.

### 인계 충실성 11범주 대조표
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:`(IDEA-20261211-110352) | §1 | §2 S-1 | 기록 |
| ② 문제·영향 | `## 문제` | §1·§2 | §5 R-1 | 기록 |
| ③ 제안 결과 | `## 제안 결과` | §4·§8 | §3 | 기록 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` | §3 | §2 S-1~S-3 | 기록 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5·§7 | §5 | 기록 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` | §9 | §5 R-2 | 기록 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 | §5 | 기록 |
| ⑧ 용어·표기·기각 접근 | `- D-01: … 폐기 대안` | §6·§7 E-2 | §5 R-4 | 기록 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5 NFR-4·§9 A-3 | §2·§4 | 기록 |
| ⑩ 미확정·가정 | `## 미해결 질문`·`## 제약` | §9·§10 | §5 | 기록(확정 0건) |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9 모의 독해 | §3·§6 | 기록 |

### 충실성 검증 3종
1. **`경로:라인` 재실존(±0행)**: `README.md:3,71,87,161,233` / 계약 spec `:13,19,27,63,70,161,434,581,639` / `COMPONENTS.md:5,6` / `packages/shared/src/schemas/layer-3d.ts:4,11` / `PlaygroundNumberField.tsx:6`(3D 언급 없음) 전량 재확인 — 불일치 0건.
2. **원문 보존(수치·명령·`경로:라인`·버전)**: `815`·`633`(실측)·`183건(고유 경로 35개)`·`71`·`38디렉터리/159파일/633자산`·`bash ~/.zAgentSet/skills/z_skill_code_asset_indexer/scripts/code-asset-indexer.sh -p . -f --strict-links`·`--verify-only … --strict-links` 원문 유지.
3. **모의 독해**: 새 세션이 본 spec/plan만으로 대상 5+5행 위치, 보존 4행, 재생성·검증 명령, 롤백 절차를 식별해 실행 가능함(추가 질의 불필요).

## 10. 미해결 질문 (Open questions)
- 없음 (미확인 질문이 없습니다)

# Plan: 3D 삭제 후 문서 잔존 정리
- Intent: [INT-20261211-140651](intent.md) | Tier: 2 | 작성일: 2026-12-11
- Intent updated_at: 2026-12-11T15:39:30+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)** — 근거:
  - 변경 파일 3개(`README.md`, `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md`, `docs/code-asset-index/COMPONENTS.md`)로 국소 범위이나, **코드 변경 0건**임에도 공유 계약 SSOT 문서의 현행 기능 서술을 개정하므로 단순 오타·비시맨틱 교정(Tier 1)으로 볼 수 없다(§A 3호 ②의 "실질 규칙·계약·설정 변경"에는 미해당 — 계약 스키마·API·게이트 조건 변경 0건, 문서 서술만 변경).
  - 배포·계약 자산 경로(`src/prompts/`·`src/roles/`·`src/skills/`·`src/mcp/`·`config/`·`scripts/`) 변경 0건 → `필수(하드)` 아님.
  - 다중 모듈 확산·DB 스키마·마이그레이션·브레이킹 체인지 0건 → Tier 3 아님.
- **교차 검증 메모**: 3개 변경 경로가 서로 다른 최상위 디렉터리(`README.md` 루트·`docs/intent`·`docs/code-asset-index`)이므로 §A-4 저위험 조건 ①(단일 모듈)은 미충족. 구현은 `zAgent-code-implementer`, 검증은 `zAgent-code-tester`(문서 diff·명령 exit code 중심)에 위임한다.
- **설계**: 본 plan §2~§5로 범위·검증 기준 확정, `zAgent-code-planner` 교차 검증(읽기 전용) 위임(추가 설계 판단 필요 지점은 발견되지 않음 — 행 단위 위치·보존 집합이 spec §3에 고정).

## 2. 실행 순서 (Steps)
| Step | 원자 작업 | 변경 대상 | 검증 | 롤백 |
| :--- | :--- | :--- | :--- | :--- |
| **S-1** | `README.md` 3D 서술 5곳 제거(FR-1). `:3` 기능 열거, `:71` 구성도 라벨, `:87` SidePanel 행, `:161` 5.3 7번 항목 전체 삭제(마지막 항목 — 재정렬 없음), `:233` 구현 현황 셀. 삭제 후 `·` 구분자·문장 종결 정합 확인 | `README.md` | `grep -n "3D\|CAPTURE_3D" README.md` → 0건 / 절 번호 1~6·표 열 구성 유지 육안 확인 | `git checkout -- README.md` |
| **S-2** | 공유 계약 spec 현행 기능 서술 5행 정리(FR-2). `:13` ② 설명, `:27` 3D 레이어 뷰 + `CAPTURE_3D_SNAPSHOT`, `:161` "(3D 공유)", `:434` 네임스페이스 열거, `:581` 소비자 행. `:19`·`:63`·`:70`·`:639` 및 `SET_HOVER_PIN`은 보존(E-2·E-3) | `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | `rg -n "3D" <파일>` → `:19`·`:639`만 / `rg -n "CAPTURE_3D_SNAPSHOT" <파일>` → 0건 / `rg -n "layer-3d" <파일>` → `:63`·`:70`만 | `git checkout -- <파일>` |
| **S-3** | `COMPONENTS.md` 재생성(FR-3): `bash ~/.zAgentSet/skills/z_skill_code_asset_indexer/scripts/code-asset-indexer.sh -p . -f --strict-links`. 수기 편집 금지 | `docs/code-asset-index/COMPONENTS.md` | `bash ~/.zAgentSet/skills/z_skill_code_asset_indexer/scripts/code-asset-indexer.sh --verify-only docs/code-asset-index/COMPONENTS.md --strict-links` → exit 0(`--strict-links` 없이는 깨진 링크가 있어도 exit 0 — 필수 조합) / `rg -n "layer-3d" <파일>` → 1건(LayerRect 행, 실존 스키마)·삭제 경로 참조 0건 / `3D` 0건 / `:6` 자산 수 = 재생성 실측값과 문자열 일치(633 실측) | `git checkout -- docs/code-asset-index/COMPONENTS.md` |
| **S-4** | 범위·역사 보존·인코딩 검증(FR-4·NFR-1~4). `git diff --stat` 3파일 한정, `.bak` 0건, `docs/intent/done`·`docs/intent/cancel` diff 0건, AC-6 기준값 71 대조 | (검증 전용) | AC-1~AC-6 전량 + `file`/CR 0건 확인 | 해당 없음(검증 실패 시 해당 Step 롤백) |
| **S-5** | 결과 보고: 변경 3파일·행 수·AC 판정·잔존 판정(`:19`·`:63`·`:70`·`:639`) 요약. `docs/works` 기록은 요청 범위 밖이므로 미수행 | (보고) | 보고에 `게이트: 조건부-실행` 4필드 + AC 표 포함 | — |

- **원자성**: S-1·S-2는 파일 단위로 독립 완결되며, S-3은 스크립트 산출물이므로 파일 전체 교체 1회로 완결된다. S-1 실패가 S-2를 오염시키지 않는다.
- **선행 조건**: 없음(코드 변경 0건, 별도 빌드·서버 불필요).

## 3. Intent 태스크 매핑
| Intent 태스크 | Plan Step | 판정 |
| :--- | :--- | :--- |
| `T-01 [P2]` Spec/Plan Gate를 통과하고 3D 문서 잔존의 제거·보존 범위와 인덱스 재생성 검증 기준을 명세한다. | 본 `spec.md`·`plan.md` 산출(§2 S-1~S-4의 범위·검증 기준 정의) | 완료 — 게이트 개방 근거 = 본 문서 쌍 |

- intent.md의 태스크는 `T-01` 1건이며, 본 작업(문서 정리 실행)은 T-01이 정의한 범위로 파생된다. 구현 착수 시 `T-01 [x]`(완료일) 처리 후 실행 항목이 필요하면 `T-02 [P2]`로 분해한다(현재는 미분해 — `(intent.md에 태스크 미분해)` 아님).

## 4. 검증 계획 (DoD)
### 완료 정의 (DoD)
1. **AC-1**: `grep -n "3D\|CAPTURE_3D" README.md` 출력 0건.
2. **AC-2**: 계약 spec `rg -n "3D"` → `:19`·`:639` 2건, `CAPTURE_3D_SNAPSHOT` 0건, `layer-3d` → `:63`·`:70` 2건.
3. **AC-3**: `code-asset-indexer.sh --verify-only docs/code-asset-index/COMPONENTS.md --strict-links` exit 0(깨진 링크 0 — `--strict-links` 없이는 깨진 링크가 있어도 exit 0이므로 필수 조합), `COMPONENTS.md` 내 `layer-3d` **1건**(LayerRect 행, 실존 스키마 `packages/shared/src/schemas/layer-3d.ts`), 삭제된 `components/layer-3d`·`lib/layer-3d` 경로 참조 0건, `3D` 문자열 0건, 자산 수는 재생성 실측값과 문자열 일치(633 실측).
4. **AC-4**: `git diff --stat -- README.md docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md docs/code-asset-index/COMPONENTS.md` → 3파일, 그 외 경로에 작업 시작 기준선 대비 신규 변경 0건(선행 변경 `docs/intent/INDEX.md`·`_ideas/*`·동시 작업 untracked intent는 기준선 제외), `.bak` 0건. Phase 1 수명주기 변경(`intent.md`·`INDEX.md`)은 본 작업 범위와 별도.
5. **AC-5**: `rg -l "layer-3d"` 파일 1건 반환(정상) + `rg -n` 잔존 2건 판정 일치.
6. **AC-6**: `git diff --stat -- docs/intent/done docs/intent/cancel` → FR-2 대상 계약 spec 1파일만(그 외 done/cancel 문서 0건), `grep -rl "3D" docs/intent | grep -v "INT-20261211-140651" | wc -l` = 71 불변.
7. **NFR**: 대상 3파일 UTF-8 No BOM·CR 0건(`file`·`grep -c $'\r'` 확인), 문서 외 변경 0건.
8. **검증 주체**: `zAgent-code-tester`(Tier 2 — 명령 실행·exit code·diff 대조) Pass. 브라우저 검증은 비 F-E 문서 작업이므로 미수행(사유: 정적 문서만 변경).

### 정합성 게이트
- `게이트: 조건부-실행 / 근거: 저위험 조건 ① 미충족(README·docs/intent·docs/code-asset-index 3개 최상위 경로) / 방식: 1-pass`
- 판정 근거 보강: Tier 2 · 배포·계약 자산 경로 변경 0건 · 보안 신호 0건 → §A 4호. 저위험 3조건 중 ①(단일 모듈) 미충족으로 `조건부-실행`이며 `zAgent-code-tester` Pass 후 1-pass 리뷰를 수행한다. `docs/intent/` 연계 작업이므로 Spec/Plan Gate(본 문서 쌍) 선행은 별도로 유지된다.

## 5. 리스크 · 파급
| # | 리스크 | 영향 | 대응 |
| :--- | :--- | :--- | :--- |
| **R-1** | **역사 기록 훼손** — `docs/intent/done`·`cancel` 하위 3D intent(`INT-20261210-003123`·`INT-20261209-165952`·`INT-20261209-165953` 등, `3D` 포함 71파일) 본문을 실수로 수정 | 과거 결정·검증 이력 유실(복구는 git 이력 의존) | HITL 확정 범위 고정(spec §2 Out-of-scope) · AC-6 기준값 71 불변 대조 · `git diff --stat -- docs/intent/done docs/intent/cancel` FR-2 대상 1파일 외 0건 확인 · 사고 시 즉시 `git checkout -- <경로>` |
| **R-2** | 보존 행(`:19`·`:63`·`:639`·`:70`) 오삭제로 계약 설명·결정 근거 손실 | 계약 SSOT 문서 신뢰도 저하 | 삭제는 5행 화이트리스트로만 수행, `rg -n` 잔존 집합을 AC-2로 고정 |
| **R-3** | **인덱서 재생성 범위** — 파일 전체 덮어쓰기로 무관 섹션 변동 | diff 노이즈·리뷰 혼선 | 재생성은 스크립트 1회로만, 판정은 스캔 대상·깨진 링크 0건·자산 수 3항목으로 한정(E-5). `--strict-links`로 부분 실패 차단 |
| **R-4** | 문자열 일괄 치환 부작용 — `SET_HOVER_PIN`·`layer-3d`·"순수 CSS 3D" 훼손 | 프리뷰 기능·계약 설명 손실 | 행 단위 개별 판정(E-2·E-3), 일괄 `sed` 치환 금지 |
| **R-5** | 재생성 실패(exit 2) 후 부분 산출물 커밋 | 인덱스 불일치 | 실패 시 `git checkout -- docs/code-asset-index/COMPONENTS.md` 롤백 후 원인 링크 보고(E-7) |
| **R-6** | 파급 없음 확인 — 코드·스키마·DB·배포 자산 변경 0건 | 런타임 동작 영향 없음 | `git diff --stat -- README.md docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md docs/code-asset-index/COMPONENTS.md` 3파일 + 그 외 경로 신규 변경 0건(작업 시작 기준선 대비)으로 검증(AC-4) |
| **R-7** | 잔존 doc-code 드리프트 — 코드 주석 `packages/shared/src/schemas/react-target.ts:24`의 "(3D 공유)" 문구는 **코드 변경 0건 원칙에 따라 보존** | 문서-코드 불일치 1건 잔존(기능 영향 없음) | 본 작업에서 수정하지 않고 후속 후보로 기록, 필요 시 별도 intent 분리(spec §2 Out-of-scope) |

## 6. 실행 흐름
```mermaid
flowchart TD
  A["Spec/Plan Gate<br/>spec.md + plan.md (updated_at 일치)"] --> B["S-1 README 3D 5곳 제거"]
  B --> B1{"grep 3D = 0건?"}
  B1 -- 아니오 --> B2["잔존 행 재판정·수정"]
  B2 --> B1
  B1 -- 예 --> C["S-2 계약 spec 5행 정리<br/>(:19·:63·:70·:639 보존)"]
  C --> C1{"잔존 = :19·:639 / layer-3d = :63·:70?"}
  C1 -- 아니오 --> C2["화이트리스트 대조 후 재수정"]
  C2 --> C1
  C1 -- 예 --> D["S-3 COMPONENTS.md 재생성<br/>--strict-links"]
  D --> D1{"--verify-only --strict-links exit 0?"}
  D1 -- 아니오 --> D2["git checkout 롤백 후 원인 링크 보고"]
  D1 -- 예 --> E["S-4 범위·역사·인코딩 검증"]
  E --> E1{"AC-1~AC-6 전량 통과?"}
  E1 -- 아니오 --> E2["해당 Step 롤백·재수행"]
  E2 --> E
  E1 -- 예 --> F["S-5 결과 보고<br/>게이트: 조건부-실행 (1-pass)"]
```

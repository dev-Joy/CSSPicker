# Plan: symlink.spec.ts 로컬 Button confidence ambiguous 간헐 실패 원인 규명
- Intent: [INT-20261208-125715](intent.md) | Tier: 2 | 작성일: 2026-12-08
- Intent updated_at: 2026-12-08T12:57:15+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)**: 테스트 코드의 진단 계측과 관측 문서 중심 변경이며 E2E behavior failure를 진단한다. 타깃 테스트와 lint/typecheck 검증이 필요하다.
- 제품 코드(`packages/*`) 변경은 별도 사용자 승인 전 범위에 포함하지 않는다. 제품 변경 또는 구조적 원인/계약 변경이 필요해지면 구현 착수 전에 범위와 Tier·§A 게이트를 재산정한다.
- 이 spec/plan 산출 작업의 범위는 문서 작성뿐이며 코드·설정·스크립트·배포 경로 변경은 0건이다.

## 2. 실행 순서 (Steps)
1. **S1 — 테스트 전용 진단 계측**: `e2e/tests/core/symlink.spec.ts` shared/local confidence 단언에서 실패 시 실제 verification 진단 정보를 출력한다. 기대값·단언 대상·흐름은 유지하고 제품 코드·retry·timeout은 수정하지 않는다. 확인: diff가 계측 범위에 한정됐는지 검토. 롤백: 테스트 파일의 해당 계측 변경만 되돌린다.
2. **S2 — 관측 로그 준비**: intent 디렉터리에 `observation-log.md`를 생성하고 과거 회차 4를 `사전 기록`으로 분리한다. 과거에 reason이 확보되지 않았다는 사실, 로그·artifact 경로 및 artifact 부재 상태를 정확히 기록한다. 확인: 원문 관측 수치·명령·환경·버전 보존. 롤백: 신규 로그 문서만 제거한다.
3. **S3 — 단계 A/B 관측**: 기존 설정을 유지해 monorepo 프로젝트 단독 반복 관측(A, 참고)을 한 뒤 전체 스위트 반복 관측(B)을 수행한다. 매 회차 HEAD·dirty·빌드 최신성·실행 결과·실제 응답 필드·동반 실패를 기록한다. stale/불확실 상태를 유효 결과로 추정하지 않는다. 확인: A/B 별도 기록, retry/timeout 상향 없음.
4. **S4 — 재발 증거 보존·분류**: symlink 재발 시 다음 실행 전에 해당 실패 artifact 디렉터리와 로그를 `${TMPDIR}csspicker-flaky/<ts>/`에 보존한다. 실제 verification/reason, verifier 경로, 후보/fingerprint 입력과 researcher 확인 코드 경로를 대조해 근거를 기록한다. 불충분하면 미확정으로 둔다. 확인: artifact/log 경로와 분류 근거가 기록됨.
5. **S5 — 처리 및 종료 기록**: 증거가 갖춰진 후 테스트 수정 / 제품 수정 / quarantine / 미확정 유지 중 근거 있는 방향을 기록한다. 제품 수정은 별도 사용자 승인 후에만 진행하고 quarantine은 재현 근거·재개 조건이 있을 때만 결정한다. 단계 B 연속 5회 통과 시 관측 종료 근거를 정리한다. done 전이는 사용자 확인 전 수행하지 않는다.

## 3. Intent 태스크 매핑
- `[ ] T-01 [P2] 재발 관측·실패 아티팩트 기반 원인 분류` → S1~S4: 계측 준비, observation-log 기록, 단계 A/B 관측, 재발 artifact/log 보존 및 증거 기반 분류.
- `[ ] T-02 [P2] 분류 결과에 따른 수정 또는 quarantine 근거 기록` → S5: 근거 기반 처리 방향과 종료 근거 기록. 제품 코드 수정은 별도 사용자 승인 필요, quarantine은 관측 근거 후에만 결정.

## 4. 검증 계획 (DoD)
- 계측 diff 및 관측 로그를 검토해 테스트 판정/흐름 불변, 과거·신규 관측 구분, 증거 경로와 실제 reason 기록 여부를 확인한다.
- 구현 변경 검증은 타깃 E2E와 프로젝트의 `pnpm lint`, `pnpm typecheck:e2e`를 사용한다. 명세 작성 조사 중 테스트/린트 명령은 실행하지 않았다.
- retry·timeout 상향 없음, 승인 전 `packages/*` 변경 없음, 관측 전 원인/ quarantine 확정 없음이 완료 기준이다.
- **게이트: 생략(문서전용) / 근거: 코드·설정·스크립트·배포 경로 diff 0건 / 방식: 해당 없음**

## 5. 리스크 · 파급
- **관측 해석**: 실제 E2E 서버가 실제 verifier를 사용한다. stub은 기본 경로가 아니며, 관측에서 stub 경유가 확인되지 않으면 원인 후보로 단정하지 않는다.
- **증거 취약성**: `${TMPDIR}`는 재부팅 시 유실될 수 있어 실패 후 다음 실행 전에 artifact/log 보존이 필요하다. 현재 `e2e/.artifacts`에는 symlink 산출물이 없다.
- **원인 미확정 가능성**: reason 부재 또는 후보/fingerprint 입력 부족 시 미확정으로 기록하며, retry·timeout 상향으로 해결을 가장하지 않는다.
- **과거/현재 환경 혼동**: 과거 package 버전 0.1.65와 현재 `package.json:3`의 0.1.67은 구분한다. 과거 Playwright 버전은 1.65.2이며 별도다.
- **범위 밖**: 제품 코드 수정은 별도 승인 대상이다. quarantine 필요 여부 및 구조적 원인은 현재 미확정이다.

## 6. 실행 흐름
```mermaid
flowchart TD
  A[테스트 전용 진단 계측 및 로그 준비] --> B[단계 A: monorepo 단독 반복 관측]
  B --> C[단계 B: 전체 스위트 반복 관측]
  C --> D{symlink 재발?}
  D -- 아니오 --> E{연속 5회 통과?}
  E -- 예 --> H[관측 종료 근거 기록]
  E -- 아니오 --> C
  D -- 예 --> F[다음 실행 전 artifact/log 보존]
  F --> G[reason·실행 경로·입력·증거 대조 및 분류]
  G --> I{근거 충분?}
  I -- 아니오 --> J[미확정 기록 후 관측 지속]
  J --> C
  I -- 예 --> K[처리 방향 및 근거 기록]
  K --> L{제품 수정 승인 필요?}
  L -- 예 --> M[별도 사용자 승인 대기]
  L -- 아니오 --> N[승인된 테스트 처리 또는 근거 있는 quarantine 검토]
  M --> N
```

import { test, expect } from '../../fixtures/stack';
import { domClickButton, openSidePanel, pickFromSidePanel, setTextValue } from '../../support/ui';

// INT-20261209-152451 — Playground 모드: 프리셋·프롬프트 미리보기·클립보드 복사 폴백.
// 복사는 DOM click(사용자 제스처 아님)이라 성공/폴백 어느 쪽이든 notice 문구에 "클립보드"가 남는다(Q2=A).
test('Playground 모드에서 프리셋·프롬프트 생성·복사가 동작한다', async ({ stack }) => {
  const sidePanel = await openSidePanel(stack);
  await pickFromSidePanel(stack, sidePanel, stack.page.getByRole('button', { name: '구독하기' }));

  await domClickButton(sidePanel, 'Playground');
  const panel = sidePanel.locator('[aria-label="Playground 패널"]');
  await expect(panel).toBeVisible();
  // FR-1 — Playground 모드에서는 편집 패널·배치 큐가 렌더되지 않는다.
  await expect(sidePanel.locator('[aria-label="편집 패널"]')).toHaveCount(0);
  await expect(sidePanel.locator('[aria-label="배치 큐"]')).toHaveCount(0);

  const preview = panel.locator('textarea[aria-label="생성 프롬프트"]');
  await expect(preview).toBeVisible();
  await expect(preview).toHaveValue(/시각 디자인을 다음과 같이 조정해줘/);
  await expect(preview).toHaveValue(/■ 카드/);

  // FR-3 — 프리셋 적용 시 확정 수치표가 반영된다.
  const widthInput = panel.locator('input[type="number"][aria-label="카드 최대 폭"]');
  await domClickButton(sidePanel, 'Compact Admin', '[aria-label="Playground 패널"]');
  await expect(widthInput).toHaveValue('360');
  await expect(preview).toHaveValue(/최대 폭 360px/);
  await expect(
    panel.locator('button[aria-pressed="true"]', { hasText: 'Compact Admin' }),
  ).toBeVisible();

  // FR-7 — 개별 컨트롤 수정 시 미리보기가 즉시 갱신된다.
  await setTextValue(sidePanel, 'input[type="number"][aria-label="카드 최대 폭"]', '500');
  await expect(preview).toHaveValue(/최대 폭 500px/);

  // FR-8 — 복사(성공 또는 텍스트 선택 폴백) 안내가 표시된다.
  // chrome-extension:// origin 은 Playwright grantPermissions 가 거부(Invalid URL)하므로 best-effort 로만 시도한다.
  await stack.context
    .grantPermissions(['clipboard-read', 'clipboard-write'], {
      origin: new URL(sidePanel.url()).origin,
    })
    .catch(() => undefined);
  await domClickButton(sidePanel, '프롬프트 복사', '[aria-label="Playground 패널"]');
  await expect(sidePanel.locator('[role="status"]')).toContainText('클립보드');

  // AC-1 — 편집 모드 복귀 시 기존 편집 트리가 복원된다.
  await domClickButton(sidePanel, '편집');
  await expect(sidePanel.locator('[aria-label="편집 패널"]')).toBeVisible();
  await expect(panel).toHaveCount(0);
});

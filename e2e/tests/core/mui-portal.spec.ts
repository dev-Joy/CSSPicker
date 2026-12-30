import assert from 'node:assert/strict';
import { isDomMovePendingChange, isTextChangePendingChange } from '@csspicker/shared';
import { createRealDraft } from '../../support/driver-flow';
import { test, expect } from '../../fixtures/stack';

// ③ FR-08(MUI) — MUI v5 unlayered 감지·sx 전략, Dialog Portal, OutlinedInput outline.
test('MUI v5 는 mui-sx-or-slotprops 전략과 Dialog Portal·outline 을 사용한다', async ({
  stack,
}) => {
  const { pick, draft } = await createRealDraft(
    stack,
    stack.page.getByRole('button', { name: '장바구니 담기' }),
  );

  expect(['mui-unlayered', 'mui-layered']).toContain(pick.styleContext.detectedSystem);
  expect(pick.styleContext.recommendedEdit).toBe('mui-sx-or-slotprops');
  expect(pick.styleContext.recommendedEdit).not.toBe('css-layer-override');

  const item = (await stack.postDraft(draft)).changes[0];
  assert.ok(item !== undefined);
  assert.ok(!isDomMovePendingChange(item) && !isTextChangePendingChange(item));
  expect(item.styleContext.recommendedEdit).toBe('mui-sx-or-slotprops');
  // INT-20261211-140650 — Paper sx={{ p: 2 }} 를 렌더링한 컴포넌트의 sx 가 저장 항목까지 전달된다(Q1 (a)).
  expect(item.styleProps?.sx).toEqual({ p: 2 });
  expect(typeof item.styleProps?.componentName).toBe('string');
  expect(item.styleProps?.componentName.length).toBeGreaterThan(0);

  // Button variant="outlined" 의 variant 가 저장 항목까지 전달된다.
  const outlinedButton = await createRealDraft(
    stack,
    stack.page.getByRole('button', { name: '주소 입력' }),
  );
  const outlinedItem = (await stack.postDraft(outlinedButton.draft)).changes[0];
  assert.ok(outlinedItem !== undefined);
  assert.ok(!isDomMovePendingChange(outlinedItem) && !isTextChangePendingChange(outlinedItem));
  expect(outlinedItem.styleProps?.variant).toBe('outlined');
  expect(outlinedItem.styleProps?.componentName.length).toBeGreaterThan(0);

  await stack.page.getByRole('button', { name: '주소 입력' }).click();
  const outlined = stack.page.locator('.MuiOutlinedInput-notchedOutline');
  await outlined.waitFor({ state: 'visible' });

  const portaled = await stack.page.evaluate(() => {
    const dialog = document.querySelector('.MuiDialog-root');
    if (dialog === null) {
      return { found: false, underRoot: true, parentIsBody: false };
    }
    return {
      found: true,
      underRoot: dialog.closest('#root') !== null,
      parentIsBody: dialog.parentElement === document.body,
    };
  });
  expect(portaled.found).toBe(true);
  expect(portaled.underRoot).toBe(false);
  expect(portaled.parentIsBody).toBe(true);
});

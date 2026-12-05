import assert from 'node:assert/strict';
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
  expect(item.styleContext.recommendedEdit).toBe('mui-sx-or-slotprops');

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

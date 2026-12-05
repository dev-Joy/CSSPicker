import { test, expect } from '../../fixtures/stack';

// AC-01 — 각 Fixture 가 수화되고 초기 렌더링 콘솔/페이지 오류가 0건이어야 한다.
test('Fixture 가 수화되고 콘솔·페이지 오류가 없다', async ({ stack }, testInfo) => {
  testInfo.annotations.push({ type: 'os', description: stack.os });
  const hydrated = await stack.page.evaluate(
    () => document.documentElement.dataset.fixtureHydrated,
  );
  expect(hydrated).toBe('true');
  expect(stack.consoleErrors).toEqual([]);
});

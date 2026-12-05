import assert from 'node:assert/strict';
import { realpathSync } from 'node:fs';
import { isAbsolute, relative } from 'node:path';
import {
  formatSourceLocation,
  parseSourceLocation,
  type PendingChange,
} from '@csspicker/shared';
import { createRealDraft } from '../../support/driver-flow';
import { test, expect } from '../../fixtures/stack';

const isInsideRoot = (root: string, file: string): boolean =>
  !relative(realpathSync(root), realpathSync(file)).startsWith('..');

// ③ FR-04 소스 해석 계약. next-webpack은 ① F-1(webpack-internal eval map) 미구현으로
// 기대 실패를 명시한다 — 단언 텍스트는 그대로 유지하고 제거 조건은 e2e/README.md 참조.
test('reactTarget 위치·앵커·정의 위치가 Fixture 소스로 해석된다', async ({ stack }, testInfo) => {
  test.fail(
    testInfo.project.name === 'next-webpack',
    'X-14: ① F-1 webpack-internal eval map (① spec §6.6.2)',
  );
  testInfo.annotations.push({
    type: 'x14',
    description:
      'next-webpack: webpack-internal eval source map auto reverse mapping is deferred in ① (F-1, ① spec §6.6.2)',
  });

  const target =
    stack.fixtureName === 'next16-react19-antd5'
      ? stack.page.getByRole('button', { name: '업그레이드' })
      : stack.page.getByRole('button', { name: '구독하기' });

  const { draft } = await createRealDraft(stack, target, { scope: 'component' });
  expect(draft.reactTarget.scope).toBe('component');

  const pending: PendingChange | undefined = (await stack.postDraft(draft)).changes[0];
  assert.ok(pending !== undefined);

  const locationText = formatSourceLocation(pending.reactTarget.location);
  expect(locationText).toMatch(/^.+:\d+:\d+$/);
  assert.notEqual(parseSourceLocation(locationText), null);

  const verification = pending.verification;
  assert.ok(verification !== undefined, 'daemon must attach verification');
  expect(['exact', 'anchored']).toContain(verification.confidence);
  assert.ok(verification.resolvedFile !== undefined, 'resolvedFile must be present');
  expect(pending.reactTarget.location.source).not.toBe('unresolved');
  expect(isAbsolute(pending.reactTarget.location.file)).toBe(false);
  expect(isInsideRoot(stack.workspaceRoot, verification.resolvedFile)).toBe(true);

  expect(pending.styleContext.detectedSystem.length).toBeGreaterThan(0);
  expect(pending.styleContext.recommendedEdit.length).toBeGreaterThan(0);
  expect(pending.styleContext.viewportWidth).toBeGreaterThan(0);

  const userNode = pending.reactTarget.componentChain.find((node) => node.isUserCode);
  assert.ok(userNode !== undefined, 'component scope must carry a user component node');
  const hasDefinition = userNode.definitionLocation !== undefined;
  const warned = (pending.warnings ?? []).some(
    (warning) => warning.code === 'definition-location-unresolved',
  );
  expect(hasDefinition || warned).toBe(true);
});

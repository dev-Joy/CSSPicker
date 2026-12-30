import assert from 'node:assert/strict';
import { realpathSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import {
  formatSourceLocation,
  isDomMovePendingChange,
  isTextChangePendingChange,
  type PendingChange,
} from '@csspicker/shared';
import { createRealDraft } from '../../support/driver-flow';
import { test, expect } from '../../fixtures/stack';
import { isInsideRoot } from '../../support/paths';

const TARGET_SOURCE = 'src/components/SubscribeButton.tsx';

// FR-06/AC-03 — TanStack Start SSR 렌더에서도 reactTarget 이 원본 소스 파일로 복원되는지(파일 단위) 판정한다.
test('TanStack Start 구독하기 버튼이 원본 소스 파일과 파일 단위로 일치한다', async ({
  stack,
}, testInfo) => {
  testInfo.annotations.push({ type: 'os', description: stack.os });

  const target = stack.page.getByRole('button', { name: '구독하기' });
  const { draft } = await createRealDraft(stack, target, { scope: 'component' });
  expect(draft.reactTarget.scope).toBe('component');

  const pending: PendingChange | undefined = (await stack.postDraft(draft)).changes[0];
  assert.ok(pending !== undefined);
  assert.ok(!isDomMovePendingChange(pending) && !isTextChangePendingChange(pending));

  const location = pending.reactTarget.location;
  // line/column 은 판정 대상이 아니며 실측 기록만 남긴다(AC-04).
  testInfo.annotations.push({
    type: 'remap',
    description: `${formatSourceLocation(location)} (${location.source}, ${
      pending.verification?.confidence ?? 'none'
    })`,
  });
  testInfo.annotations.push({
    type: 'warnings',
    description:
      (pending.warnings ?? []).map((warning) => warning.code).join(',') || 'none',
  });

  const normalized = location.file.replace(/\\/g, '/');
  expect(normalized.endsWith(TARGET_SOURCE)).toBe(true);
  // projectRoot 기준 상대/절대 표기와 무관하게 실제 파일 동일성으로 판정한다.
  const resolvedSource = isAbsolute(location.file)
    ? location.file
    : join(stack.workspaceRoot, location.file);
  expect(realpathSync(resolvedSource)).toBe(
    realpathSync(join(stack.workspaceRoot, TARGET_SOURCE)),
  );

  expect(location.source).not.toBe('unresolved');
  expect(isAbsolute(location.file)).toBe(false);

  const verification = pending.verification;
  assert.ok(verification !== undefined, 'daemon must attach verification');
  expect(['exact', 'anchored']).toContain(verification.confidence);
  assert.ok(verification.resolvedFile !== undefined, 'resolvedFile must be present');
  expect(isInsideRoot(stack.workspaceRoot, verification.resolvedFile)).toBe(true);

  // FR-02 — Tailwind v4 유틸리티가 스타일 시스템 감지·추천 편집까지 이어져야 한다.
  expect(pending.styleContext.detectedSystem).toBe('tailwind-v4');
  expect(pending.styleContext.recommendedEdit).toBe('jsx-classname');
});

// AC-01/FR-02 — 초기 응답은 SSR HTML 이어야 하고, 수화 마커는 클라이언트에서만 설정되어야 한다.
test('SSR HTML 에 구독하기가 포함되고 수화 마커는 클라이언트에서만 설정된다', async ({ stack }) => {
  const response = await stack.context.request.get(stack.url);
  expect(response.status()).toBe(200);
  const html = await response.text();
  expect(html).toContain('구독하기');
  expect(html).not.toContain('data-fixture-hydrated');

  const hydrated = await stack.page.evaluate(
    () => document.documentElement.dataset.fixtureHydrated,
  );
  expect(hydrated).toBe('true');
});

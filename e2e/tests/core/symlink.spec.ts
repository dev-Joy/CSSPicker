import assert from 'node:assert/strict';
import { realpathSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from '../../support/paths';
import { createRealDraft } from '../../support/driver-flow';
import { test, expect } from '../../fixtures/stack';
import type { SourceAnchorVerification } from '@csspicker/shared';

const monorepoRoot = realpathSync(join(repoRoot, 'examples/monorepo-pnpm-app'));
const sharedButton = realpathSync(
  join(repoRoot, 'examples/monorepo-pnpm-app/packages/ui/src/components/Button.tsx'),
);
const localButton = realpathSync(
  join(repoRoot, 'examples/monorepo-pnpm-app/apps/web/src/components/Button.tsx'),
);

const verificationDiagnostic = (
  label: 'shared' | 'local',
  verification: SourceAnchorVerification,
): string =>
  [
    `[${label} Button] verification 실패`,
    `confidence=${verification.confidence}`,
    `reason=${verification.reason ?? '미노출'}`,
    `matchCount=${verification.matchCount}`,
    `projectRoot=${verification.projectRoot ?? '미노출'}`,
    `resolvedFile=${verification.resolvedFile ?? '미노출'}`,
    `resolvedRelativeFile=${verification.resolvedRelativeFile ?? '미노출'}`,
    `candidateFiles=${JSON.stringify(verification.candidateFiles ?? [])}`,
    `originalLine=${verification.originalLine}`,
    `originalColumn=${verification.originalColumn}`,
    `rootResolutionSource=${verification.rootResolutionSource}`,
    `raw=${JSON.stringify(verification)}`,
  ].join(' ');

// ③ FR-06 — `node_modules/@scope/ui` symlink 경유 공용 Button 과 동명 로컬 Button 의 앵커 분기.
test('pnpm symlink 공용 Button 과 로컬 Button 이 서로 다른 실제 파일로 해석된다', async ({
  stack,
}) => {
  const shared = await createRealDraft(
    stack,
    stack.page.getByRole('button', { name: '공용 버튼' }),
  );
  const sharedItem = (await stack.postDraft(shared.draft)).changes[0];
  assert.ok(sharedItem !== undefined);

  const sharedVerification = sharedItem.verification;
  assert.ok(sharedVerification !== undefined);
  expect(['exact', 'anchored'], verificationDiagnostic('shared', sharedVerification)).toContain(
    sharedVerification.confidence,
  );
  assert.equal(realpathSync(sharedVerification.resolvedFile ?? ''), sharedButton);
  assert.equal(realpathSync(sharedVerification.projectRoot ?? ''), monorepoRoot);
  expect((sharedItem.warnings ?? []).map((warning) => warning.code)).not.toContain(
    'protected-area',
  );

  const local = await createRealDraft(
    stack,
    stack.page.getByRole('button', { name: '로컬 버튼' }),
  );
  const localItem = (await stack.postDraft(local.draft)).changes[0];
  assert.ok(localItem !== undefined);
  const localVerification = localItem.verification;
  assert.ok(localVerification !== undefined);
  expect(['exact', 'anchored'], verificationDiagnostic('local', localVerification)).toContain(
    localVerification.confidence,
  );
  assert.equal(realpathSync(localVerification.resolvedFile ?? ''), localButton);
  assert.equal(realpathSync(localVerification.projectRoot ?? ''), monorepoRoot);

  expect(sharedButton).not.toBe(localButton);
  assert.notEqual(sharedVerification.resolvedFile, localVerification.resolvedFile);
});

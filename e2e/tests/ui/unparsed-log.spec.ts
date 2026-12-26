// INT-20261225-011036 — 해석 못 한 요청을 사용자가 켰을 때만 로컬 파일에 모으고, 보고, 지운다.
import { access, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { RUNTIME_DIR_NAME, UNPARSED_REQUESTS_FILE_NAME } from '@csspicker/shared';
import { withoutLlmEnv } from '../../fixtures/daemon';
import { FIXTURES } from '../../fixtures/fixture-registry';
import { allocatePort, waitForHttp } from '../../fixtures/ports';
import { spawnManaged } from '../../fixtures/process-group';
import { expect, test, type Stack } from '../../fixtures/stack';
import { assertPrivateMode } from '../../fixtures/temp-home';
import { waitForInspectorReady } from '../../support/inspector';
import { repoRoot } from '../../support/paths';
import {
  domClickButton,
  domClickSelector,
  openAdvancedOptions,
  openSidePanel,
  pickFromSidePanel,
  setTextValue,
} from '../../support/ui';

const INPUT = 'textarea[aria-label="스타일 변경 요청"]';
const APPLY = 'button[data-style-request-preview-action="apply"]';
const SECTION = '[data-unparsed-log]';
const CHECKBOX = `${SECTION} input[type="checkbox"]`;
const ROUTE = '/style-previews/unparsed';
const FAILED = '예쁘게 해줘';

const filePath = (stack: Stack): string =>
  join(stack.home.dir, RUNTIME_DIR_NAME, UNPARSED_REQUESTS_FILE_NAME);

const fileExists = (path: string): Promise<boolean> =>
  access(path).then(
    () => true,
    () => false,
  );

const itemsOf = (page: Page): Locator => page.locator(`${SECTION} li`);

/** 요소를 골라 고급 옵션을 펼친다. 새로고침하면 초안이 사라지므로 다시 고른다. */
const openSection = async (stack: Stack, page: Page): Promise<void> => {
  await pickFromSidePanel({ ...stack, page }, page, page.getByRole('button', { name: '구독하기' }));
  await openAdvancedOptions(page);
  await expect(page.locator(CHECKBOX)).toBeVisible();
};

const recordRequests = (page: Page): string[] => {
  const methods: string[] = [];
  page.on('request', (request) => {
    if (request.url().endsWith(ROUTE) && request.method() !== 'OPTIONS') {
      methods.push(request.method());
    }
  });
  return methods;
};

test('켠 뒤에만 실패한 문장이 모이고, 새로고침해도 남으며, 확인을 거쳐 지워진다', async ({
  stack,
}) => {
  const page = await openSidePanel(stack);
  const methods = recordRequests(page);
  await openSection(stack, page);
  await expect(page.locator(CHECKBOX)).not.toBeChecked();

  // AC-1 — 기본은 꺼짐: 저장 요청도 파일도 없다.
  await setTextValue(page, INPUT, FAILED);
  await domClickSelector(page, APPLY);
  await expect(page.locator('[data-preview-failure]')).toHaveText(FAILED);
  expect(methods).not.toContain('POST');
  expect(await fileExists(filePath(stack))).toBe(false);

  await domClickSelector(page, CHECKBOX);
  await expect(page.locator(CHECKBOX)).toBeChecked();

  // AC-2 — 입력을 멈추고 5초가 지나면 저장한다.
  const saved = page.waitForResponse(
    (response) => response.url().endsWith(ROUTE) && response.request().method() === 'POST',
    { timeout: 15_000 },
  );
  await setTextValue(page, INPUT, '모서리');
  await setTextValue(page, INPUT, FAILED);
  expect(await (await saved).json()).toEqual({ recorded: 1 });
  await domClickButton(page, '모은 문장 보기', SECTION);
  await expect(itemsOf(page)).toHaveText([`${FAILED} — 모호한 표현 · 1회`]);

  // AC-7·AC-12 — 구절·이유·횟수·켜기 상태만 0600 파일에 있고 데몬 출력에는 없다.
  expect(JSON.parse(await readFile(filePath(stack), 'utf8'))).toEqual({
    enabled: true,
    entries: [{ text: FAILED, reason: 'relative-or-ambiguous', count: 1 }],
  });
  await assertPrivateMode(filePath(stack));
  expect(stack.daemon.process.output()).not.toContain(FAILED);

  // 좁은 화면에서도 넘치지 않는다.
  await page.setViewportSize({ width: 320, height: 720 });
  expect(
    await page
      .locator(SECTION)
      .evaluate((section) => section.scrollWidth <= section.clientWidth + 1),
  ).toBe(true);
  await page.setViewportSize({ width: 1280, height: 720 });

  await page.reload({ waitUntil: 'domcontentloaded' });
  await openSidePanel(stack);
  await openSection(stack, page);
  await expect(page.locator(CHECKBOX)).toBeChecked();
  await domClickButton(page, '모은 문장 보기', SECTION);
  await expect(itemsOf(page)).toHaveCount(1);

  // AC-8 — 취소하면 그대로, 확인하면 비우고 켜기 상태는 남긴다.
  await domClickButton(page, '전체 삭제', SECTION);
  await domClickButton(page, '취소', SECTION);
  await expect(itemsOf(page)).toHaveCount(1);
  await domClickButton(page, '전체 삭제', SECTION);
  await domClickButton(page, '지우기', SECTION);
  await expect(page.locator(SECTION)).toContainText('모은 문장이 없어요');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await openSidePanel(stack);
  await openSection(stack, page);
  await expect(page.locator(CHECKBOX)).toBeChecked();
  await domClickButton(page, '모은 문장 보기', SECTION);
  await expect(page.locator(SECTION)).toContainText('모은 문장이 없어요');

  // AC-9 — 모은 뒤 꺼도 목록은 남고 더 저장하지 않는다.
  await setTextValue(page, INPUT, FAILED);
  await domClickSelector(page, APPLY);
  await expect
    .poll(async () => {
      await domClickButton(page, '모은 문장 보기', SECTION);
      return itemsOf(page).count();
    })
    .toBe(1);
  await domClickSelector(page, CHECKBOX);
  await expect(page.locator(CHECKBOX)).not.toBeChecked();
  const posts = methods.filter((method) => method === 'POST').length;
  await setTextValue(page, INPUT, '멋지게 해줘');
  await domClickSelector(page, APPLY);
  await expect(page.locator('[data-preview-failure]')).toHaveText('멋지게 해줘');
  await domClickButton(page, '모은 문장 보기', SECTION);
  await expect(itemsOf(page)).toHaveCount(1);
  expect(methods.filter((method) => method === 'POST')).toHaveLength(posts);
  expect(stack.consoleErrors).toEqual([]);
});

test('csspicker 래퍼의 프록시를 거쳐도 켜고 볼 수 있다', async ({ stack }) => {
  const frontPort = await allocatePort();
  const targetPort = await allocatePort();
  const fixture = FIXTURES['single-html-static'];
  // 같은 임시 홈의 실행 중인 데몬을 재사용한다.
  const wrapper = spawnManaged({
    command: process.execPath,
    args: [
      join(repoRoot, 'packages/cli/dist/bin.js'),
      'dev',
      '--no-open',
      '--no-mcp',
      '--port',
      String(frontPort),
      '--target-port',
      String(targetPort),
      '--',
      process.execPath,
      ...fixture.args(targetPort, 'turbopack'),
    ],
    cwd: fixture.cwd,
    env: { ...withoutLlmEnv(process.env), HOME: stack.home.dir, USERPROFILE: stack.home.dir },
    label: 'csspicker-dev',
  });
  try {
    const url = `http://127.0.0.1:${frontPort}/`;
    await waitForHttp(url, { timeoutMs: 30_000 });
    const page = await stack.context.newPage();
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') {
        errors.push(message.text());
      }
    });
    page.on('pageerror', (error) => errors.push(error.message));
    const loaded = page.waitForResponse((response) =>
      response.url().endsWith(`/__csspicker/api${ROUTE}`),
    );
    await page.goto(url);
    await waitForInspectorReady(page);
    expect((await loaded).status()).toBe(200);

    await openSection(stack, page);
    await domClickSelector(page, CHECKBOX);
    await expect(page.locator(CHECKBOX)).toBeChecked();
    await domClickButton(page, '모은 문장 보기', SECTION);
    await expect(page.locator(SECTION)).toContainText('모은 문장이 없어요');
    expect(errors).toEqual([]);
  } finally {
    await wrapper.stop();
  }
});

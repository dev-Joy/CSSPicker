// INT-20261224-123630 Step 12 — AI 미리보기 E2E. LLM 호출은 모두 루프백 가짜 서버로 간다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Locator, Page } from '@playwright/test';
import {
  isDomMovePendingChange,
  isTextChangePendingChange,
  LLM_PROVIDER_IDS,
  type LlmProviderId,
  type McpListPendingResult,
  type StylePreviewPatch,
} from '@csspicker/shared';
import { startCliWrapper } from '../../fixtures/cli-wrapper';
import { startDaemon, withoutLlmEnv } from '../../fixtures/daemon';
import { startFakeLlmServer, type FakeLlmServer } from '../../fixtures/fake-llm-server';
import { allocatePort } from '../../fixtures/ports';
import { spawnManaged } from '../../fixtures/process-group';
import { expect, startStack, test as base, type Stack } from '../../fixtures/stack';
import { createTempHome, FAKE_LLM_KEYS, writeLlmConfig } from '../../fixtures/temp-home';
import { waitForInspectorReady } from '../../support/inspector';
import { repoRoot } from '../../support/paths';
import {
  domClickSelector,
  openSidePanel,
  panelText,
  pickFromSidePanel,
  sendPending,
  setTextValue,
} from '../../support/ui';

const LAYOUT_REQUEST = '버튼 왼쪽으로 3*3 배열로 해줘';
/** 배경색은 CSS 직입력 최소 파서가, 배치는 LLM 이 처리한다. */
const MIXED_REQUEST = 'background-color: tomato, 보기 좋게 배치해줘';
const LOCAL_REQUEST = 'color: white; background-color: blue; border-radius: 0px';
const TOMATO = 'rgb(255, 99, 71)';

const INPUT = 'textarea[aria-label="스타일 변경 요청"]';
const APPLY = 'button[data-style-request-preview-action="apply"]';
const CANCEL = 'button[data-style-request-preview-action="cancel"]';
const CONFIRM = 'button[data-style-request-preview-action="confirm"]';
const AI = 'button[data-style-request-preview-action="ai"]';

const gridPatch = (columns: number): StylePreviewPatch => ({
  target: 'parent',
  declarations: [
    { property: 'display', value: 'grid' },
    { property: 'grid-template-columns', value: `repeat(${columns}, 1fr)` },
  ],
});

type LlmFixtures = {
  readonly initialProvider: LlmProviderId | null;
  readonly llm: FakeLlmServer;
};

const test = base.extend<LlmFixtures>({
  initialProvider: ['openai', { option: true }],
  // oxlint-disable-next-line no-empty-pattern -- Playwright fixture 는 첫 인자의 구조 분해가 필수다
  llm: async ({}, provide) => {
    const llm = await startFakeLlmServer();
    try {
      await provide(llm);
    } finally {
      await llm.close();
    }
  },
  stack: async ({ fixtureName, nextMode, llm, initialProvider }, provide) => {
    const stack = await startStack({
      fixtureName,
      nextMode,
      daemonEnv: { CSSPICKER_LLM_BASE_URL: llm.baseUrl },
      ...(initialProvider === null ? {} : { llmProvider: initialProvider }),
    });
    try {
      await provide(stack);
      // AC-13 — 어떤 시나리오에서도 데몬 출력에 키가 없고, 가짜 서버가 모르는 경로를 부르지 않는다.
      expect(Object.values(FAKE_LLM_KEYS).some((key) => stack.daemon.process.output().includes(key)))
        .toBe(false);
      expect(llm.unexpected).toEqual([]);
    } finally {
      await stack.stop();
    }
  },
});

const llmStatus = (page: Page, phase: string): Locator =>
  page.locator(`[data-style-preview-llm="${phase}"]`);

/** 로컬 해석이 끝나 AI 안내가 나오면 버튼을 누른다. 호출은 이 클릭으로만 시작된다. */
const requestAi = async (page: Page): Promise<void> => {
  await expect(llmStatus(page, 'available')).toBeVisible();
  await domClickSelector(page, AI);
};

const pickButton = async (stack: Stack): Promise<{ button: Locator; parent: Locator }> => {
  const button = stack.page.getByRole('button', { name: '구독하기' });
  await openSidePanel(stack);
  await pickFromSidePanel(stack, stack.page, button);
  return { button, parent: button.locator('xpath=..') };
};

const gridColumnCount = (parent: Locator): Promise<number> =>
  parent.evaluate((element) => {
    const style = getComputedStyle(element);
    return style.display === 'grid' ? style.gridTemplateColumns.split(' ').length : 0;
  });

const backgroundOf = (element: Locator): Promise<string> =>
  element.evaluate((node) => getComputedStyle(node).backgroundColor);

const appNodeCount = (page: Page): Promise<number> => page.locator('main *').count();

/** 의도한 실패 응답이 Chromium 에 남기는 네트워크 로그만 허용한다. */
const unexpectedConsoleErrors = (stack: Stack, statuses: readonly number[] = []): string[] =>
  stack.consoleErrors.filter(
    (entry) =>
      !(
        entry.startsWith('console: Failed to load resource:') &&
        statuses.some((status) => entry.includes(`status of ${status}`))
      ),
  );

test('대표 요청이 회사 3곳 각각에서 부모에 적용되고 취소하면 원복되며, 화면 텍스트·URL은 전송되지 않는다', async ({
  stack,
  llm,
}) => {
  const MARKER = 'e2e-private-marker';
  const target = stack.page.getByRole('button', { name: '구독하기' });
  await target.evaluate((element, marker) => {
    for (const node of [element, element.parentElement, element.nextElementSibling]) {
      node?.classList.add(`${marker}-class`);
      node?.setAttribute('data-note', `${marker}-data`);
      node?.setAttribute('title', `${marker}-title`);
    }
    element.id = `${marker}-id`;
    const link = document.createElement('a');
    link.href = `https://${marker}.example/path`;
    link.textContent = `${marker}-text`;
    element.append(link);
  }, MARKER);
  const { button, parent } = await pickButton(stack);
  const nodesBefore = await appNodeCount(stack.page);
  const columnsBefore = await gridColumnCount(parent);
  expect(await parent.getAttribute('style')).toBeNull();
  llm.reply({ kind: 'patches', patches: [gridPatch(3)] });

  for (const [index, provider] of LLM_PROVIDER_IDS.entries()) {
    // 데몬 재기동 없이 회사를 바꾼다.
    await writeLlmConfig(stack.home.dir, provider);
    await setTextValue(stack.page, INPUT, LAYOUT_REQUEST);
    await domClickSelector(stack.page, APPLY);
    await requestAi(stack.page);

    await expect(llmStatus(stack.page, 'applied')).toContainText('부모 2개 속성');
    expect(await gridColumnCount(parent)).toBe(3);
    // 부모 변경은 저장되므로 대상만 알리고, 저장되지 않는다는 안내는 자식 변경에만 나온다(INT-20261225-011031 FR-4·FR-17).
    await expect(stack.page.locator('[data-style-request-preview-status="true"]')).toContainText(
      /부모가 바뀝니다 · 함께 있는 요소 \d+개/,
    );
    await expect(stack.page.locator('[data-style-preview-related="true"]')).toHaveCount(0);
    expect(await appNodeCount(stack.page)).toBe(nodesBefore);

    await domClickSelector(stack.page, CANCEL);
    await expect.poll(() => parent.getAttribute('style')).toBeNull();
    expect(await button.getAttribute('style')).toBeNull();
    expect(await gridColumnCount(parent)).toBe(columnsBefore);

    expect(llm.requests.map((request) => request.provider)).toEqual(
      LLM_PROVIDER_IDS.slice(0, index + 1),
    );
  }

  const pageTexts = ['구독하기', '플랜 비교', 'CSSPicker Fixture'];
  for (const request of llm.requests) {
    expect(request.body).toContain(LAYOUT_REQUEST);
    for (const secret of [
      MARKER,
      ...pageTexts,
      stack.webOrigin,
      new URL(stack.url).host,
      stack.workspaceRoot,
      'UpgradeButton',
      stack.daemon.token,
    ]) {
      expect(request.body.includes(secret), `${request.provider} body leaks page data`).toBe(false);
    }
    // 각 회사 요청에는 그 회사의 키만 들어간다.
    const headerText = JSON.stringify(request.headers);
    for (const id of LLM_PROVIDER_IDS) {
      expect(headerText.includes(FAKE_LLM_KEYS[id])).toBe(id === request.provider);
      expect(request.body.includes(FAKE_LLM_KEYS[id])).toBe(false);
    }
  }
  expect(unexpectedConsoleErrors(stack)).toEqual([]);
});

test('로컬 규칙만으로 끝나는 요청은 입력이 멈추면 자동 적용되고 LLM을 호출하지 않는다', async ({
  stack,
  llm,
}) => {
  const { button } = await pickButton(stack);
  await setTextValue(stack.page, INPUT, LOCAL_REQUEST);
  // 버튼·Enter 없이 자동 적용된다.
  await expect.poll(() => button.evaluate((node) => getComputedStyle(node).borderRadius)).toBe('0px');
  expect(await button.evaluate((node) => getComputedStyle(node).color)).toBe('rgb(255, 255, 255)');
  await expect(stack.page.locator('[data-style-request-preview-status]')).toContainText(
    '미리보기 적용됨: 3개 속성',
  );
  await expect(stack.page.locator('[data-style-preview-llm]')).toHaveCount(0);

  await domClickSelector(stack.page, CANCEL);
  await expect.poll(() => button.getAttribute('style')).toBeNull();
  expect(llm.requests).toHaveLength(0);
  expect(unexpectedConsoleErrors(stack)).toEqual([]);
});

test('입력 멈춤·Enter·적용으로는 호출하지 않고 AI 버튼은 키보드로 눌러도 포커스를 유지한다', async ({
  stack,
  llm,
}) => {
  const { parent } = await pickButton(stack);
  const { page } = stack;
  await setTextValue(page, INPUT, LAYOUT_REQUEST);
  await expect(llmStatus(page, 'available')).toContainText('OpenAI에 보내요');
  await page.locator(INPUT).press('Enter');
  await domClickSelector(page, APPLY);
  // 0건은 기다려야만 확인할 수 있다(AC-1).
  await page.waitForTimeout(5_000);
  await expect(llmStatus(page, 'available')).toBeVisible();
  expect(llm.requests).toHaveLength(0);

  // 적용된 로컬 값이 없어 취소·확정이 비활성이므로 다음 Tab 위치가 AI 버튼이다.
  const ai = page.locator(AI);
  await page.locator(APPLY).focus();
  await page.keyboard.press('Tab');
  await expect(ai).toBeFocused();
  llm.reply({ kind: 'status', status: 500, body: '{}' });
  await page.keyboard.press('Enter');
  await expect(llmStatus(page, 'failed')).toBeVisible();
  await expect(ai).toBeFocused();

  llm.reply({ kind: 'patches', patches: [gridPatch(3)] });
  await page.keyboard.press('Space');
  await expect(llmStatus(page, 'applied')).toBeVisible();
  await expect(ai).toBeFocused();
  expect(await gridColumnCount(parent)).toBe(3);
  expect(llm.requests).toHaveLength(2);
  expect(unexpectedConsoleErrors(stack, [502])).toEqual([]);
});

test('화면 폭 320px에서 AI 버튼과 안내가 패널을 가로로 넘치지 않는다', async ({ stack, llm }) => {
  await pickButton(stack);
  const { page } = stack;
  await page.setViewportSize({ width: 320, height: 900 });
  // 띄어쓰기 없는 긴 실패 구절도 줄바꿈되어야 한다(INT-20261225-011029).
  await setTextValue(page, INPUT, `${LAYOUT_REQUEST}, ${'가나다abc'.repeat(20)}`);
  await expect(llmStatus(page, 'available')).toBeVisible();
  await expect(page.locator('[data-preview-failure]')).toHaveCount(2);
  const overflow = await page.locator('[data-cp-embed-panel]').evaluate((panel, selector) => {
    const button = panel.querySelector(selector);
    const row = button?.parentElement;
    if (!button || !row) {
      return ['AI 버튼 없음'];
    }
    return [
      ...[panel, ...panel.querySelectorAll('*')]
        .filter((el) => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1)
        .filter((el) => !el.matches('.truncate, input, textarea, select, option'))
        .map((el) => (el.textContent ?? '').trim().slice(0, 30)),
      ...(button.getBoundingClientRect().right > row.getBoundingClientRect().right + 1
        ? ['AI 버튼이 버튼 줄을 벗어남']
        : []),
    ];
  }, AI);
  expect(overflow).toEqual([]);
  expect(llm.requests).toHaveLength(0);
  expect(unexpectedConsoleErrors(stack)).toEqual([]);
});

test('생성 중에 다시 입력하면 이전 요청이 중단되고 마지막 결과만 적용된다', async ({ stack, llm }) => {
  const { parent } = await pickButton(stack);
  llm.reply({ kind: 'hang' });
  await setTextValue(stack.page, INPUT, LAYOUT_REQUEST);
  await requestAi(stack.page);
  await expect(llmStatus(stack.page, 'generating')).toContainText('OpenAI AI로 미리보기를 만드는 중');
  await expect.poll(() => llm.requests.length).toBe(1);
  expect(llm.requests[0]?.aborted()).toBe(false);

  llm.reply({ kind: 'patches', patches: [gridPatch(2)] });
  await setTextValue(stack.page, INPUT, '버튼 왼쪽으로 2*2 배열로 해줘');
  await expect.poll(() => llm.requests[0]?.aborted()).toBe(true);
  await requestAi(stack.page);
  await expect(llmStatus(stack.page, 'applied')).toBeVisible();
  expect(await gridColumnCount(parent)).toBe(2);
  expect(llm.requests).toHaveLength(2);
  expect(unexpectedConsoleErrors(stack)).toEqual([]);
});

test('llm use로 회사를 바꾸면 다음 안내부터 바뀐 회사를 표시하고 그 회사로 호출한다', async ({
  stack,
  llm,
}) => {
  await pickButton(stack);
  llm.reply({ kind: 'hang' });
  const generating = llmStatus(stack.page, 'generating');
  await setTextValue(stack.page, INPUT, LAYOUT_REQUEST);
  await expect(llmStatus(stack.page, 'available')).toContainText('OpenAI에 보내요');
  await requestAi(stack.page);
  await expect(generating).toContainText('OpenAI AI로');
  await expect.poll(() => llm.requests.length).toBe(1);

  await writeLlmConfig(stack.home.dir, 'google');
  await setTextValue(stack.page, INPUT, '버튼 왼쪽으로 2*2 배열로 해줘');
  await expect(llmStatus(stack.page, 'available')).toContainText('Google에 보내요');
  await requestAi(stack.page);
  await expect(generating).toContainText('Google AI로');
  await expect
    .poll(() => llm.requests.map((request) => request.provider))
    .toEqual(['openai', 'google']);
  expect(unexpectedConsoleErrors(stack)).toEqual([]);
});

test.describe('키 미등록', () => {
  test.use({ initialProvider: null });

  test('로컬 결과를 유지하고 등록 안내를 보여 주며, 키를 등록하면 재기동 없이 동작한다', async ({
    stack,
    llm,
  }) => {
    const { button, parent } = await pickButton(stack);
    await setTextValue(stack.page, INPUT, MIXED_REQUEST);
    await expect(llmStatus(stack.page, 'not-configured')).toContainText(
      'pnpm daemon llm set',
    );
    expect(await backgroundOf(button)).toBe(TOMATO);
    await expect(stack.page.locator(AI)).toHaveCount(0);
    expect(llm.requests).toHaveLength(0);

    await writeLlmConfig(stack.home.dir, 'google');
    llm.reply({ kind: 'patches', patches: [gridPatch(3)] });
    await domClickSelector(stack.page, APPLY);
    await requestAi(stack.page);
    await expect(llmStatus(stack.page, 'applied')).toBeVisible();
    expect(await gridColumnCount(parent)).toBe(3);
    expect(await backgroundOf(button)).toBe(TOMATO);
    expect(unexpectedConsoleErrors(stack)).toEqual([]);
  });
});

test('시간 초과·인증 실패·적용 불가 응답에서 원인을 안내하고 로컬 결과를 유지하며 재요청하지 않는다', async ({
  stack,
  llm,
}) => {
  const { button, parent } = await pickButton(stack);
  const failed = llmStatus(stack.page, 'failed');

  llm.reply({ kind: 'hang' });
  await setTextValue(stack.page, INPUT, MIXED_REQUEST);
  await requestAi(stack.page);
  await expect(llmStatus(stack.page, 'generating')).toBeVisible();
  await expect(failed).toHaveText('AI 응답이 늦어 중단했습니다. 다시 시도하세요', { timeout: 12_000 });
  await expect(failed).toHaveAttribute('data-llm-reason', 'upstream-timeout');
  await expect.poll(() => llm.requests[0]?.aborted()).toBe(true);
  expect(await backgroundOf(button)).toBe(TOMATO);
  expect(llm.requests).toHaveLength(1);

  // 상위 오류 본문에 키가 섞여 있어도 화면에 나오지 않고, 재페어링 화면도 뜨지 않는다.
  llm.reply({ kind: 'status', status: 401, body: JSON.stringify({ error: FAKE_LLM_KEYS.openai }) });
  await domClickSelector(stack.page, AI);
  await expect(failed).toHaveAttribute('data-llm-reason', 'upstream-auth-failed');
  await expect(failed).toContainText('API 키를 거부했습니다');
  await expect(stack.page.locator('[data-connection="connected"]').first()).toBeVisible();
  expect((await panelText(stack.page)).includes(FAKE_LLM_KEYS.openai)).toBe(false);

  llm.reply({
    kind: 'patches',
    patches: [{ target: 'parent', declarations: [{ property: 'position', value: 'fixed' }] }],
  });
  await domClickSelector(stack.page, AI);
  await expect(failed).toHaveAttribute('data-llm-reason', 'no-applicable-declarations');

  expect(await backgroundOf(button)).toBe(TOMATO);
  expect(await parent.getAttribute('style')).toBeNull();
  expect(llm.requests).toHaveLength(3);
  expect(unexpectedConsoleErrors(stack, [422, 502, 504])).toEqual([]);
});

test('확정하면 선택 요소와 부모의 변경을 나눠 저장해 전달한다 (INT-20261225-011031 AC-13)', async ({
  stack,
  llm,
}) => {
  const { button, parent } = await pickButton(stack);
  llm.reply({
    kind: 'patches',
    patches: [
      { target: 'self', declarations: [{ property: 'margin-right', value: '12px' }] },
      gridPatch(3),
    ],
  });
  await setTextValue(stack.page, INPUT, LAYOUT_REQUEST);
  await requestAi(stack.page);
  await expect(llmStatus(stack.page, 'applied')).toContainText('선택 요소 1개 속성, 부모 2개 속성');
  expect(await button.evaluate((node) => getComputedStyle(node).marginRight)).toBe('12px');

  await domClickSelector(stack.page, CONFIRM);
  // 적용 중 style 속성을 읽지 않은 상태의 원복 — Chromium 은 이때 빈 style="" 을 남길 수 있다.
  await expect.poll(() => parent.getAttribute('style')).toBeNull();
  await sendPending(stack.page);
  await expect
    .poll(() => panelText(stack.page), { timeout: 15_000 })
    .toContain('1건을 전송했습니다.');

  const listed = await stack.mcp.callTool<McpListPendingResult>('list_pending_changes', {
    workspaceRoot: stack.workspaceRoot,
    claim: false,
  });
  assert.equal(listed.changes.length, 1);
  const item = listed.changes[0];
  assert.ok(
    item !== undefined && !isDomMovePendingChange(item) && !isTextChangePendingChange(item),
  );
  expect(item.changes.map(({ property, after }) => [property, after])).toEqual([
    ['margin-right', '12px'],
  ]);
  expect(item.parentChange?.changes.map(({ property, after }) => [property, after])).toEqual([
    ['display', 'grid'],
    ['grid-template-columns', 'repeat(3, 1fr)'],
  ]);
  expect(item.rawCss).toBeUndefined();
  expect(item.userDesiredVisualResult?.text).toBe(LAYOUT_REQUEST);
  expect(unexpectedConsoleErrors(stack)).toEqual([]);
});

test('csspicker 래퍼의 프록시를 거쳐도 설정 조회·적용이 되고, 중단하면 LLM 연결이 끊긴다', async ({
  stack,
  llm,
}) => {
  const wrapper = await startCliWrapper(stack);
  try {
    const page = await stack.context.newPage();
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') {
        errors.push(message.text());
      }
    });
    page.on('pageerror', (error) => errors.push(error.message));
    const configResponse = page.waitForResponse((response) =>
      response.url().endsWith('/__csspicker/api/style-previews/config'),
    );
    await page.goto(wrapper.url);
    await waitForInspectorReady(page);

    const button = page.getByRole('button', { name: '구독하기' });
    const parent = button.locator('xpath=..');
    await pickFromSidePanel({ ...stack, page }, page, button);

    llm.reply({ kind: 'hang' });
    await setTextValue(page, INPUT, LAYOUT_REQUEST);
    expect((await configResponse).status()).toBe(200);
    await requestAi(page);
    await expect.poll(() => llm.requests.length).toBe(1);
    expect(llm.requests[0]?.aborted()).toBe(false);
    await domClickSelector(page, CANCEL);
    await expect.poll(() => llm.requests[0]?.aborted()).toBe(true);

    llm.reply({ kind: 'patches', patches: [gridPatch(3)] });
    await domClickSelector(page, APPLY);
    await requestAi(page);
    await expect(llmStatus(page, 'applied')).toBeVisible();
    expect(await gridColumnCount(parent)).toBe(3);
    await domClickSelector(page, CANCEL);
    await expect.poll(() => parent.getAttribute('style')).toBeNull();
    expect(errors).toEqual([]);
  } finally {
    await wrapper.stop();
  }
});

test('개발자 환경의 API 키는 데몬에 전달되지 않고, 외부 LLM 주소로는 데몬이 기동하지 않는다', async () => {
  const names = ['ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'OPENAI_API_KEY'];
  const previous = names.map((name) => process.env[name]);
  for (const name of names) {
    process.env[name] = 'e2e-developer-key';
  }
  const home = await createTempHome();
  try {
    const cleaned = withoutLlmEnv({ ...process.env, CSSPICKER_LLM_BASE_URL: 'http://127.0.0.1:1' });
    expect(Object.keys(cleaned).filter((name) => names.includes(name))).toEqual([]);
    expect('CSSPICKER_LLM_BASE_URL' in cleaned).toBe(false);

    if (process.platform === 'linux') {
      const running = await startDaemon({
        home: home.dir,
        port: await allocatePort(),
        env: { CSSPICKER_LLM_BASE_URL: 'http://127.0.0.1:1' },
      });
      try {
        const environ = await readFile(`/proc/${running.process.pid}/environ`, 'utf8');
        // 실패 메시지에 값이 나오지 않도록 이름만 비교한다.
        const actual = environ.split('\0').map((entry) => entry.split('=')[0] ?? '');
        expect(actual.filter((name) => names.includes(name))).toEqual([]);
        expect(actual.filter((name) => name.startsWith('CSSPICKER_LLM_'))).toEqual([
          'CSSPICKER_LLM_BASE_URL',
        ]);
      } finally {
        await running.stop();
      }
    }

    for (const address of ['https://127.0.0.1:1', 'http://llm.example']) {
      const daemon = spawnManaged({
        command: process.execPath,
        args: [join(repoRoot, 'packages/daemon/dist/bin.js')],
        cwd: repoRoot,
        env: {
          ...cleaned,
          HOME: home.dir,
          USERPROFILE: home.dir,
          CSSPICKER_PORT: String(await allocatePort()),
          CSSPICKER_LLM_BASE_URL: address,
        },
        label: 'daemon:external-llm',
      });
      try {
        await expect.poll(() => daemon.exited(), { timeout: 15_000 }).toBe(true);
        expect(daemon.child.exitCode).toBe(1);
        expect(daemon.output()).toContain('CSSPICKER_LLM_BASE_URL must be');
      } finally {
        await daemon.stop();
      }
    }
  } finally {
    names.forEach((name, index) => {
      const value = previous[index];
      if (value === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = value;
      }
    });
    await home.remove();
  }
});

test('Chrome 내장 AI 상태 칩 온보딩(no-api·복사·숨김)이 정상 동작한다 (INT-20261229-215442 AC-05)', async ({
  stack,
}) => {
  const page = await stack.context.newPage();
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(message.text());
    }
  });
  page.on('pageerror', (error) => errors.push(error.message));

  try {
    await page.addInitScript(() => {
      Object.defineProperty(globalThis, 'LanguageModel', {
        value: undefined,
        configurable: true,
        writable: true,
      });
    });

    await page.goto(stack.url);
    await waitForInspectorReady(page);
    const button = page.getByRole('button', { name: '구독하기' });
    await pickFromSidePanel({ ...stack, page }, page, button);

    const chip = page.locator('[data-chrome-ai-chip="no-api"]');
    await expect(chip).toBeVisible();
    await expect(chip).toHaveAttribute('aria-expanded', 'false');

    await chip.click();
    await expect(chip).toHaveAttribute('aria-expanded', 'true');
    const guide = page.locator('[data-chrome-ai-guide="no-api"]');
    await expect(guide).toBeVisible();
    await expect(guide).toContainText('chrome://flags/#prompt-api-for-gemini-nano');
    await expect(guide).toContainText('chrome://flags/#optimization-guide-on-device-model');

    await stack.context
      .grantPermissions(['clipboard-read', 'clipboard-write'], {
        origin: new URL(stack.url).origin,
      })
      .catch(() => undefined);
    await page.locator('[data-chrome-ai-copy="prompt-flag"]').click();
    await expect(guide).toContainText(/복사됨|클립보드 복사에 실패했습니다/);

    await page.locator('[data-chrome-ai-hide="true"]').click();
    await expect(chip).toHaveCount(0);
    await expect(page.locator('[data-chrome-ai-unhide="true"]')).toBeVisible();

    await page.locator('[data-chrome-ai-unhide="true"]').click();
    await expect(chip).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await page.close();
  }
});

test('Chrome 내장 AI available 모킹 시 데몬 외부 LLM 없이 자동 디바운스 미리보기가 적용된다 (INT-20261229-215442 AC-01·03·04)', async ({
  stack,
  llm,
}) => {
  const page = await stack.context.newPage();
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(message.text());
    }
  });
  page.on('pageerror', (error) => errors.push(error.message));

  await page.addInitScript(() => {
    const createSession = () => ({
      prompt: async () =>
        JSON.stringify({
          patches: [
            {
              target: 'self',
              declarations: [{ property: 'border-radius', value: '12px' }],
            },
          ],
        }),
      clone: async () => createSession(),
      destroy: () => undefined,
    });
    (globalThis as Record<string, unknown>)['LanguageModel'] = {
      availability: async () => 'available',
      create: async () => createSession(),
    };
  });

  await page.goto(stack.url);
  await waitForInspectorReady(page);
  const button = page.getByRole('button', { name: '구독하기' });
  await pickFromSidePanel({ ...stack, page }, page, button);

  await expect(page.locator('[data-chrome-ai-chip="available"]')).toBeVisible();
  await setTextValue(page, INPUT, '모서리 둥글게');
  await expect(page.locator('[data-style-preview-llm="applied"]')).toContainText(
    'Chrome AI 미리보기 적용됨',
  );
  await expect
    .poll(() => button.evaluate((node) => getComputedStyle(node).borderRadius))
    .toBe('12px');
  expect(llm.requests).toHaveLength(0);
  expect(errors).toEqual([]);
});

test('Chrome 내장 AI downloadable 모킹 시 입력만으로 다운로드하지 않고 버튼 클릭으로 준비한다 (INT-20261229-215442 AC-03)', async ({
  stack,
}) => {
  const page = await stack.context.newPage();
  await page.addInitScript(() => {
    let status = 'downloadable';
    let createCount = 0;
    const createSession = () => ({
      prompt: async () =>
        JSON.stringify({
          patches: [
            {
              target: 'self',
              declarations: [{ property: 'opacity', value: '0.5' }],
            },
          ],
        }),
      clone: async () => createSession(),
      destroy: () => undefined,
    });
    (globalThis as Record<string, unknown>)['__chromeAiCreateCount'] = () => createCount;
    (globalThis as Record<string, unknown>)['LanguageModel'] = {
      availability: async () => status,
      create: async (opts?: {
        monitor?: (m: {
          addEventListener: (t: string, cb: (e: { loaded: number }) => void) => void;
        }) => void;
      }) => {
        createCount += 1;
        opts?.monitor?.({
          addEventListener: (_type, cb) => {
            cb({ loaded: 0.5 });
            cb({ loaded: 1 });
          },
        });
        status = 'available';
        return createSession();
      },
    };
  });

  await page.goto(stack.url);
  await waitForInspectorReady(page);
  const button = page.getByRole('button', { name: '구독하기' });
  await pickFromSidePanel({ ...stack, page }, page, button);

  const chip = page.locator('[data-chrome-ai-chip="downloadable"]');
  await expect(chip).toBeVisible();
  await setTextValue(page, INPUT, '반투명하게');
  await page.waitForTimeout(900);
  expect(
    await page.evaluate(
      () => ((globalThis as Record<string, unknown>)['__chromeAiCreateCount'] as () => number)(),
    ),
  ).toBe(0);

  await chip.click();
  await page.locator('[data-chrome-ai-prepare="true"]').click();
  await expect(page.locator('[data-chrome-ai-chip="available"]')).toBeVisible();
  await expect(page.locator('[data-style-preview-llm="applied"]')).toContainText(
    'Chrome AI 미리보기 적용됨',
  );
  await expect.poll(() => button.evaluate((node) => getComputedStyle(node).opacity)).toBe('0.5');
});

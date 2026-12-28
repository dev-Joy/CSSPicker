import assert from 'node:assert/strict';
import { isDomMovePendingChange, type McpListPendingResult } from '@csspicker/shared';
import type { Locator, Page } from '@playwright/test';
import { test, expect, type Stack } from '../../fixtures/stack';
import {
  domClickButton,
  openSidePanel,
  panelText,
  pickFromSidePanel,
  sendPending,
  setTextValue,
} from '../../support/ui';

// INT-20261225-011031 — 배치 컨트롤과 배치 문장.

const INPUT = 'textarea[aria-label="스타일 변경 요청"]';
const STATUS = '[data-style-request-preview-status="true"]';
const LAYOUT_FIRST = '먼저 가로 또는 세로를 고르세요';

const controls = (page: Page): Locator => page.getByRole('group', { name: '배치', exact: true });
const press = (page: Page, name: string): Promise<void> =>
  controls(page).getByRole('button', { name, exact: true }).click();
const choice = (page: Page, name: string): Locator =>
  page.locator('[data-style-request-choice]').getByRole('button', { name, exact: true });
const styleOf = (target: Locator): Promise<string | null> => target.getAttribute('style');
const computed = (target: Locator, property: string): Promise<string> =>
  target.evaluate((element, name) => getComputedStyle(element).getPropertyValue(name), property);

/** Chromium 159 부터 `flex-end` 의 계산값이 `flow-end` 로 온다. */
const FLEX_END = /^fl(?:ex|ow)-end$/;

/**
 * 같은 크기의 상자 count 개가 든 부모. nested 면 첫 상자 안에 자식 2개가 있고, bare 면 부모가 body 다.
 * React 가 그린 요소 안에 넣으면 '이 요소만' 이 그 컴포넌트를 가리키므로 body 에 둔다.
 */
const addBoxes = async (
  stack: Stack,
  count: number,
  { nested = false, bare = false }: { nested?: boolean; bare?: boolean } = {},
): Promise<{ parent: Locator; first: Locator }> => {
  await stack.page.evaluate(
    ([size, isNested, isBare]) => {
      const inner = isNested ? '<i>가</i><i>나</i>' : '상자';
      const boxes = Array.from(
        { length: size },
        (_, index) =>
          `<div id="box-${index}" style="padding: 12px">${index === 0 ? inner : '상자'}</div>`,
      ).join('');
      const html = isBare ? boxes : `<section id="boxes">${boxes}</section>`;
      document.body.insertAdjacentHTML('afterbegin', html);
    },
    [count, nested, bare] as const,
  );
  return { parent: stack.page.locator('#boxes'), first: stack.page.locator('#box-0') };
};

const pick = async (stack: Stack, target: Locator): Promise<void> => {
  // 자식이 있는 상자는 안쪽 여백을 눌러 상자 자신을 고른다.
  await pickFromSidePanel(stack, stack.page, target);
  await stack.page.mouse.move(1, 1);
};

const listOne = async (stack: Stack) => {
  const { changes } = await stack.mcp.callTool<McpListPendingResult>('list_pending_changes', {
    workspaceRoot: stack.workspaceRoot,
    claim: false,
  });
  assert.equal(changes.length, 1);
  const item = changes[0];
  assert.ok(item !== undefined && !isDomMovePendingChange(item));
  return item;
};

test('문장으로 부모를 가로·세로로 바꾸고 대상과 개수를 알린다 (AC-1·4)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  const { parent, first } = await addBoxes(stack, 3);
  await pick(stack, first);

  await setTextValue(page, INPUT, '간격 10px');
  await expect(page.locator(STATUS)).toContainText(LAYOUT_FIRST);
  expect(await styleOf(parent)).toBeNull();

  await setTextValue(page, INPUT, '가로로 나란히 하고 간격 10px');
  await expect(page.locator(STATUS)).toContainText('부모가 바뀝니다 · 함께 있는 요소 3개');
  expect(await computed(parent, 'flex-direction')).toBe('row');
  expect(await computed(parent, 'column-gap')).toBe('10px');

  await setTextValue(page, INPUT, '세로로 쌓아줘');
  await expect.poll(() => computed(parent, 'flex-direction')).toBe('column');
  expect(stack.consoleErrors).toEqual([]);
});

test('가운데로 보내줘는 방향을 고른 뒤에만 적용한다 (AC-7)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  const { parent, first } = await addBoxes(stack, 2);
  await parent.evaluate((element) => {
    (element as HTMLElement).style.display = 'flex';
  });
  const before = await styleOf(parent);
  await pick(stack, first);
  await setTextValue(page, INPUT, '가운데로 보내줘');
  await expect(choice(page, '둘 다')).toBeVisible();
  expect(await styleOf(parent)).toBe(before);
  await choice(page, '둘 다').click();
  await expect.poll(() => computed(parent, 'justify-content')).toBe('center');
  expect(await computed(parent, 'align-items')).toBe('center');
});

test('body 는 바꾸지 않고 이유를 알린다 (AC-10)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  const { first } = await addBoxes(stack, 2, { bare: true });
  const before = await styleOf(page.locator('body'));
  await pick(stack, first);
  await press(page, '가로');
  await expect(page.locator(STATUS)).toContainText('부모는 바꿀 수 없어요');
  expect(await styleOf(page.locator('body'))).toBe(before);
});

test('부모와 안쪽이 모두 가능하면 고르게 하고 안쪽은 선택 요소에 저장한다 (AC-11)', async ({
  stack,
}) => {
  const page = await openSidePanel(stack);
  const { parent, first } = await addBoxes(stack, 2, { nested: true });
  await first.evaluate((element) => {
    // 가운데를 눌러도 상자 자신이 선택되게 한다.
    for (const child of element.children) {
      (child as HTMLElement).style.pointerEvents = 'none';
    }
  });
  const before = [await styleOf(parent), await styleOf(first)];
  await pick(stack, first);
  await press(page, '가로');
  await expect(choice(page, '이 요소 안쪽')).toBeVisible();
  expect([await styleOf(parent), await styleOf(first)]).toEqual(before);
  await choice(page, '이 요소 안쪽').click();
  await expect.poll(() => computed(first, 'display')).toBe('flex');
  expect(await styleOf(parent)).toBe(before[0]);
  await domClickButton(page, '확정');
  await sendPending(page);
  await expect.poll(() => panelText(page)).toContain('1건을 전송했습니다.');
  const item = await listOne(stack);
  expect(item.changes.map(({ property }) => property)).toContain('display');
  expect(item.parentChange).toBeUndefined();
});

test('여러 번 누른 뒤 취소하면 인라인 스타일이 처음과 같다 (AC-12)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  const { parent, first } = await addBoxes(stack, 3);
  const before = [await styleOf(parent), await styleOf(first)];
  await pick(stack, first);
  await press(page, '가로');
  await controls(page).getByLabel('요소 사이 간격', { exact: true }).fill('16');
  await press(page, '오른쪽 아래');
  await expect.poll(() => computed(parent, 'justify-content')).toMatch(FLEX_END);
  expect(await computed(parent, 'column-gap')).toBe('16px');
  await press(page, '세로');
  await expect.poll(() => computed(parent, 'flex-direction')).toBe('column');
  await domClickButton(page, '미리보기 취소');
  await expect.poll(async () => [await styleOf(parent), await styleOf(first)]).toEqual(before);

  await parent.evaluate((element) => element.remove());
  await press(page, '가로');
  await expect(page.locator(STATUS)).toContainText('대상 요소를 찾지 못해');
  expect(stack.consoleErrors).toEqual([]);
});

test('React 부모의 위치와 값을 전달하고 미리보기는 전송 뒤에도 유지된다 (AC-13·14)', async ({
  stack,
}) => {
  const page = await openSidePanel(stack);
  const target = page.getByRole('button', { name: '구독하기', exact: true });
  const parent = target.locator('xpath=..');
  const before = await computed(parent, 'column-gap');
  await pick(stack, target);
  await press(page, '가로');
  await controls(page).getByLabel('요소 사이 간격', { exact: true }).fill('37');
  await domClickButton(page, '확정');
  await expect.poll(() => computed(parent, 'column-gap')).toBe('37px');
  const preview = page.getByLabel('미리보기', { exact: true }).first();
  await preview.click();
  await expect.poll(() => computed(parent, 'column-gap')).toBe(before);
  await preview.click();
  await expect.poll(() => computed(parent, 'column-gap')).toBe('37px');
  await expect(page.locator('[aria-label="변경 대기열"]')).toContainText('부모:');

  await sendPending(page);
  await expect.poll(() => panelText(page)).toContain('1건을 전송했습니다.');
  await expect.poll(() => computed(parent, 'column-gap')).toBe('37px');
  const item = await listOne(stack);
  expect(item.changes).toEqual([]);
  expect(item.parentChange?.changes).toContainEqual(
    expect.objectContaining({ property: 'gap', after: '37px' }),
  );
  expect(item.parentChange?.reactTarget.location.file).toMatch(/\.tsx$/);
  expect(item.parentChange?.verification).toBeDefined();

  await domClickButton(page, '되돌리기', '[aria-label="변경 대기열"]');
  await expect.poll(() => computed(parent, 'column-gap')).toBe(before);
});

test('키보드로 정렬판을 고르고 320px에서 넘치지 않는다 (AC-18)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  const { parent, first } = await addBoxes(stack, 3);
  await pick(stack, first);
  await press(page, '가로');
  await controls(page).getByRole('button', { name: '오른쪽 아래', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => computed(parent, 'align-items')).toMatch(FLEX_END);
});

// INT-20261225-011033 — 줄바꿈과 선택 요소 하나의 배치. 계산값이 아니라 화면 위치로 확인한다.

const LAST_CONTROL = '차지할 칸 수';

/** 200px 를 넘지 않는 작은 상자 3개가 든 부모. index 번째 상자를 고른다. */
const setupItems = async (stack: Stack, style: string, index: number) => {
  const page = await openSidePanel(stack);
  const { parent } = await addBoxes(stack, 3);
  await parent.evaluate((element, css) => element.setAttribute('style', css), style);
  const target = page.locator(`#box-${index}`);
  await pick(stack, target);
  // 컨트롤 상태를 읽은 뒤에도 페이지는 그대로여야 한다.
  await expect(controls(page).getByLabel(LAST_CONTROL, { exact: true })).toBeVisible();
  expect(await styleOf(parent)).toBe(style);
  expect(await styleOf(target)).toMatch(/^padding: 12px;?$/);
  return { page, parent, target };
};
const rectOf = (target: Locator) =>
  target.evaluate((element) => {
    const { left, right, top, bottom, width } = element.getBoundingClientRect();
    return { left, right, top, bottom, width };
  });
/** 부모의 각 변까지 남은 거리. */
const gapsOf = async (parent: Locator, target: Locator) => {
  const [outer, inner] = [await rectOf(parent), await rectOf(target)];
  return {
    left: Math.round(inner.left - outer.left),
    right: Math.round(outer.right - inner.right),
    top: Math.round(inner.top - outer.top),
    bottom: Math.round(outer.bottom - inner.bottom),
  };
};
/** 확정한 미리보기는 React 가 그린 요소에만 다시 걸리므로 앱의 버튼을 고른다. 함께 있는 요소는 숨긴다. */
const setupReact = async (stack: Stack, style = '') => {
  const page = await openSidePanel(stack);
  const target = page.getByRole('button', { name: '구독하기', exact: true });
  const parent = target.locator('xpath=..');
  await target.evaluate((element, css) => {
    const box = element.parentElement as HTMLElement;
    box.style.cssText = 'display: flex; flex-wrap: nowrap; width: 400px; padding: 0; border: 0';
    for (const child of box.children) {
      (child as HTMLElement).style.display = child === element ? '' : 'none';
    }
    if (css !== '') {
      element.setAttribute('style', css);
    }
  }, style);
  await pick(stack, target);
  return { page, parent, target };
};
const ask = (page: Page, text: string): Promise<void> => setTextValue(page, INPUT, text);

test('넘치면 다음 줄로는 부모를 바꾸고 다시 누르면 꺼진다 (011033 AC-1)', async ({ stack }) => {
  const { page, parent } = await setupItems(stack, 'display: flex; width: 120px', 0);
  const last = page.locator('#box-2');
  const before = (await gapsOf(parent, last)).top;
  await ask(page, '넘치면 다음 줄로');
  await expect(page.locator(STATUS)).toContainText('부모가 바뀝니다 · 함께 있는 요소 3개');
  await expect.poll(async () => (await gapsOf(parent, last)).top).toBeGreaterThan(before);
  const toggle = controls(page).getByRole('button', { name: '넘치면 다음 줄로', exact: true });
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await toggle.click();
  await expect.poll(() => computed(parent, 'flex-wrap')).toBe('nowrap');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  expect(stack.consoleErrors).toEqual([]);
});

test('이것만 오른쪽 끝으로는 문장과 버튼이 같은 결과를 내고 취소하면 돌아온다 (011033 AC-3·13)', async ({
  stack,
}) => {
  const { page, parent, target } = await setupItems(stack, 'display: flex; width: 400px', 2);
  await ask(page, '요 버튼만 맨 오른쪽에 붙여줄래?');
  await expect.poll(async () => (await gapsOf(parent, target)).right).toBe(0);
  const spoken = await styleOf(target);
  await expect(page.locator(STATUS)).not.toContainText('바뀝니다');
  await domClickButton(page, '미리보기 취소');
  await expect.poll(() => styleOf(target)).toMatch(/^padding: 12px;?$/);
  await press(page, '이것만 오른쪽');
  await expect.poll(async () => (await gapsOf(parent, target)).right).toBe(0);
  expect(await styleOf(target)).toBe(spoken);

  // 앞에 다른 요소가 있으면 버튼은 막혀 있고 문장은 이유를 알린다.
  await expect(
    controls(page).getByRole('button', { name: '이것만 왼쪽', exact: true }),
  ).toHaveAttribute('aria-disabled', 'true');
  await domClickButton(page, '미리보기 취소');
  await ask(page, '이것만 왼쪽 끝으로');
  await expect(page.locator(STATUS)).toContainText('순서 바꾸기');
  expect(await styleOf(target)).toMatch(/^padding: 12px;?$/);
});

for (const [name, style, index, label, side] of [
  ['row-reverse', 'display: flex; flex-direction: row-reverse; width: 400px', 2, '왼쪽', 'left'],
  ['rtl', 'display: flex; direction: rtl; width: 400px', 2, '왼쪽', 'left'],
  ['column', 'display: flex; flex-direction: column; height: 400px', 2, '아래', 'bottom'],
  [
    'column 가로',
    'display: flex; flex-direction: column; align-items: start; width: 400px',
    1,
    '오른쪽',
    'right',
  ],
  [
    'wrap-reverse',
    'display: flex; flex-wrap: wrap-reverse; align-items: flex-start; height: 200px; width: 400px',
    1,
    '위',
    'top',
  ],
  [
    'grid',
    'display: grid; grid-template-columns: 300px; justify-items: start; width: 300px',
    1,
    '오른쪽',
    'right',
  ],
] as const) {
  test(`${name} 에서도 말한 쪽 끝에 닿는다 (011033 AC-5)`, async ({ stack }) => {
    const { page, parent, target } = await setupItems(stack, style, index);
    expect((await gapsOf(parent, target))[side]).toBeGreaterThan(0);
    await press(page, `이것만 ${label}`);
    await expect.poll(async () => (await gapsOf(parent, target))[side]).toBe(0);
  });
}

test('남는 공간을 채우고, 배치가 없으면 막고 이유를 알린다 (011033 AC-6·14)', async ({ stack }) => {
  const { page, parent, target } = await setupItems(stack, 'display: block; width: 400px', 1);
  const fill = controls(page).getByRole('button', { name: '남는 공간 채우기', exact: true });
  await expect(fill).toHaveAttribute('aria-disabled', 'true');
  await expect(controls(page).locator('[data-layout-reason]').first()).toContainText(LAYOUT_FIRST);
  await fill.focus();
  await page.keyboard.press('Enter');
  await ask(page, '남는 공간 다 채워줘');
  await expect(page.locator(STATUS)).toContainText(LAYOUT_FIRST);
  expect(await styleOf(target)).toMatch(/^padding: 12px;?$/);

  await ask(page, '가로로 나란히 하고 나머지 꽉 채워');
  await expect.poll(async () => (await rectOf(target)).width).toBeGreaterThan(250);
  await expect(page.locator('#box-2')).toBeVisible();
  expect((await gapsOf(parent, page.locator('#box-2'))).right).toBe(0);
  await expect(fill).not.toHaveAttribute('aria-disabled', 'true');
});

test('grid 에서 칸을 합치고 최대 칸 수를 넘으면 적용하지 않는다 (011033 AC-7·8)', async ({
  stack,
}) => {
  const { page, target } = await setupItems(
    stack,
    'display: grid; grid-template-columns: 100px 100px 100px',
    0,
  );
  const width = async () => Math.round((await rectOf(target)).width);
  await ask(page, '두칸');
  await expect.poll(width).toBe(200);
  await ask(page, '한 칸으로 되돌려줘');
  await expect.poll(width).toBe(100);
  await controls(page).getByLabel(LAST_CONTROL, { exact: true }).fill('3');
  await expect.poll(width).toBe(300);
  await domClickButton(page, '미리보기 취소');
  await ask(page, '다섯 칸 차지하게');
  await expect(page.locator(STATUS)).toContainText('최대 3칸');
  expect(await width()).toBe(100);
});

test('부모와 선택 요소를 함께 바꿔 항목 하나로 저장한다 (011033 AC-10)', async ({ stack }) => {
  const { page, parent, target } = await setupReact(stack);
  await ask(page, '넘치면 다음 줄로 하고 이것만 오른쪽 끝으로');
  await expect.poll(async () => (await gapsOf(parent, target)).right).toBe(0);
  await domClickButton(page, '확정');
  await expect.poll(async () => (await gapsOf(parent, target)).right).toBe(0);
  await sendPending(page);
  await expect.poll(() => panelText(page)).toContain('1건을 전송했습니다.');
  const item = await listOne(stack);
  expect(item.changes.map(({ property, after }) => [property, after])).toEqual([
    ['margin-left', 'auto'],
  ]);
  expect(item.parentChange?.changes.map(({ property, after }) => [property, after])).toEqual([
    ['flex-wrap', 'wrap'],
  ]);
  expect(JSON.stringify(item)).not.toContain('isReset');
  expect(stack.consoleErrors).toEqual([]);
});

test('확정한 오른쪽 밀기를 왼쪽으로 바꾸면 왼쪽 끝에 남는다 (011033 FR-3)', async ({ stack }) => {
  const { page, parent, target } = await setupReact(stack);
  await press(page, '이것만 오른쪽');
  await expect.poll(async () => (await gapsOf(parent, target)).left).toBeGreaterThan(0);
  await domClickButton(page, '확정');
  await expect.poll(async () => (await gapsOf(parent, target)).right).toBe(0);
  await press(page, '이것만 왼쪽');
  await expect.poll(async () => (await gapsOf(parent, target)).left).toBe(0);
  await domClickButton(page, '확정');
  await expect.poll(async () => (await gapsOf(parent, target)).left).toBe(0);
  await press(page, '이것만 왼쪽');
  await expect(page.locator(STATUS)).toContainText('이미 그렇게 되어 있습니다');
});

test('미리보기를 끈 채 반대로 밀어도 한쪽 auto 만 저장한다 (011033 §6.1)', async ({ stack }) => {
  const { page, parent, target } = await setupReact(stack);
  const preview = page.getByLabel('미리보기', { exact: true }).first();
  await press(page, '이것만 오른쪽');
  await expect.poll(async () => (await gapsOf(parent, target)).right).toBe(0);
  await domClickButton(page, '확정');
  await expect.poll(async () => (await gapsOf(parent, target)).right).toBe(0);
  await preview.click();
  await expect.poll(async () => (await gapsOf(parent, target)).left).toBe(0);
  await press(page, '이것만 왼쪽');
  await domClickButton(page, '확정');
  await preview.click();
  await expect.poll(() => computed(target, 'margin-right')).not.toBe('0px');
  expect((await gapsOf(parent, target)).left).toBe(0);
  await sendPending(page);
  await expect.poll(() => panelText(page)).toContain('1건을 전송했습니다.');
  const item = await listOne(stack);
  expect(item.changes.map(({ property, after }) => [property, after])).toEqual([
    ['margin-right', 'auto'],
  ]);
});

test('원래 오른쪽 자동 여백이 있어도 저장한 밀기를 지우고 왼쪽에 놓인다 (011033 §6.1)', async ({
  stack,
}) => {
  const { page, parent, target } = await setupReact(stack, 'margin-right: auto');
  const preview = page.getByLabel('미리보기', { exact: true }).first();
  await press(page, '이것만 오른쪽');
  await expect.poll(async () => (await gapsOf(parent, target)).left).toBeGreaterThan(0);
  await domClickButton(page, '확정');
  await expect.poll(() => computed(target, 'margin-left')).not.toBe('0px');
  await preview.click();
  await expect.poll(async () => (await gapsOf(parent, target)).left).toBe(0);
  await press(page, '이것만 왼쪽');
  await expect(page.locator(STATUS)).not.toContainText('이미 그렇게');
  await domClickButton(page, '확정');
  await preview.click();
  await press(page, '이것만 왼쪽');
  await expect(page.locator(STATUS)).toContainText('이미 그렇게 되어 있습니다');
  expect((await gapsOf(parent, target)).left).toBe(0);
});

for (const [label, layout] of [
  ['왼쪽', '세로로 쌓아줘'],
  ['가운데', '세로로 쌓아줘'],
  ['왼쪽', '한 줄에 2개씩'],
] as const) {
  test(`오른쪽으로 민 뒤 '${layout}' 다음에 ${label}에 놓는다 (011033 §6.1)`, async ({ stack }) => {
    const { page, parent, target } = await setupReact(stack);
    const before = await styleOf(target);
    const isPlaced = async () => {
      const { left, right } = await gapsOf(parent, target);
      return label === '왼쪽' ? left === 0 && right > 0 : left > 0 && Math.abs(left - right) <= 1;
    };
    await press(page, '이것만 오른쪽');
    await expect.poll(async () => (await gapsOf(parent, target)).right).toBe(0);
    await domClickButton(page, '확정');
    await expect.poll(async () => (await gapsOf(parent, target)).right).toBe(0);
    await ask(page, layout);
    await expect
      .poll(async () => [
        await computed(parent, 'display'),
        await computed(parent, 'flex-direction'),
      ])
      .toEqual(layout === '세로로 쌓아줘' ? ['flex', 'column'] : ['grid', 'row']);
    await domClickButton(page, '확정');
    await ask(page, `이것만 ${label}${label === '왼쪽' ? '으로' : '로'}`);
    await expect.poll(isPlaced).toBe(true);
    await domClickButton(page, '확정');
    // 확정하면 인라인 미리보기를 걷고 저장한 값을 다시 건다.
    await expect.poll(() => styleOf(target)).toBe(before);
    await expect.poll(isPlaced).toBe(true);
    await sendPending(page);
    await expect.poll(() => panelText(page)).toContain('1건을 전송했습니다.');
    const item = await listOne(stack);
    expect(item.changes.map(({ property }) => property)).not.toContain('margin-left');
    expect(JSON.stringify(item)).not.toContain('placed');
  });
}

for (const isCancelled of [false, true]) {
  test(`다른 요소 스타일을 가져온 뒤${isCancelled ? ' 취소하고' : ''} 반대로 밀면 왼쪽에 놓인다 (011033 §6.1)`, async ({
    stack,
  }) => {
    const { page, parent, target } = await setupReact(stack);
    await page.evaluate(() => {
      document.body.insertAdjacentHTML(
        'afterbegin',
        '<button id="copy-ref" style="margin: 20px; color: rgb(1, 2, 3); padding: 6px 30px">기준</button>',
      );
    });
    await press(page, '이것만 오른쪽');
    await expect.poll(async () => (await gapsOf(parent, target)).right).toBe(0);
    await domClickButton(page, '확정');
    await domClickButton(page, '다른 요소 스타일 가져오기');
    await page.locator('#copy-ref').click();
    await page.mouse.move(1, 1);
    await expect.poll(() => computed(target, 'padding-left')).toBe('30px');
    if (isCancelled) {
      await domClickButton(page, '가져오기 취소');
      await expect.poll(() => computed(target, 'padding-left')).not.toBe('30px');
    }
    expect((await gapsOf(parent, target)).right).toBe(0);
    await press(page, '이것만 왼쪽');
    await expect.poll(async () => (await gapsOf(parent, target)).left).toBe(0);
    await domClickButton(page, '확정');
    await expect.poll(async () => (await gapsOf(parent, target)).left).toBe(0);
    await sendPending(page);
    await expect.poll(() => panelText(page)).toContain('1건을 전송했습니다.');
    const margins = (await listOne(stack)).changes.filter(({ property }) =>
      property.startsWith('margin'),
    );
    expect(margins.map(({ property, after }) => [property, after])).toEqual([
      ['margin-right', 'auto'],
    ]);
  });
}

test('바깥 여백이 밀기를 덮으면 다시 밀어 끝에 놓고 하나만 저장한다 (011033 FR-3)', async ({
  stack,
}) => {
  const { page, parent, target } = await setupReact(stack);
  await press(page, '이것만 오른쪽');
  await expect.poll(async () => (await gapsOf(parent, target)).right).toBe(0);
  await domClickButton(page, '확정');
  await ask(page, '바깥 여백 10px');
  await expect.poll(async () => (await gapsOf(parent, target)).left).toBe(10);
  await domClickButton(page, '확정');
  await expect.poll(async () => (await gapsOf(parent, target)).left).toBe(10);
  await press(page, '이것만 오른쪽');
  await expect.poll(async () => (await gapsOf(parent, target)).right).toBe(10);
  await domClickButton(page, '확정');
  await expect.poll(async () => (await gapsOf(parent, target)).right).toBe(10);
  await press(page, '이것만 오른쪽');
  await expect(page.locator(STATUS)).toContainText('이미 그렇게 되어 있습니다');
  await sendPending(page);
  await expect.poll(() => panelText(page)).toContain('1건을 전송했습니다.');
  const item = await listOne(stack);
  expect(item.changes.map(({ property, after }) => [property, after])).toEqual([
    ['margin', '10px'],
    ['margin-left', 'auto'],
  ]);
});

test('body 는 바꾸지 않고, 새 컨트롤도 320px 에서 넘치지 않는다 (011033 AC-12·14)', async ({
  stack,
}) => {
  const page = await openSidePanel(stack);
  const { first } = await addBoxes(stack, 2, { bare: true });
  const before = await styleOf(page.locator('body'));
  await pick(stack, first);
  await ask(page, '넘치면 다음 줄로');
  await expect(page.locator(STATUS)).toContainText('부모는 바꿀 수 없어요');
  expect(await styleOf(page.locator('body'))).toBe(before);
  await page.setViewportSize({ width: 320, height: 900 });
  await expect(controls(page).locator('[data-layout-reason]').first()).toBeVisible();
  const overflow = await controls(page).evaluate((root) =>
    [root, ...root.querySelectorAll('*')]
      .filter((el) => !el.matches('input') && el.clientWidth > 0)
      .filter((el) => el.scrollWidth > el.clientWidth + 1)
      .map((el) => el.textContent),
  );
  expect(overflow).toEqual([]);
});

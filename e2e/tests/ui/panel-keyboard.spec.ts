import assert from 'node:assert/strict';
import type { Locator, Page } from '@playwright/test';
import { test, expect, type Stack } from '../../fixtures/stack';
import { openAdvancedOptions, openSidePanel, pickFromSidePanel } from '../../support/ui';
import { INSPECTOR_HOST_ID } from '../../support/inspector';

// INT-20261224-130821 — 패널 포커스 이동, Escape 한 단계씩 닫기, 순서 바꾸기 단축키.
// 합성 click()·dispatchEvent 는 포커스와 기본 동작을 재현하지 못하므로 실제 마우스·키보드만 쓴다.

const panelOf = (page: Page) => page.locator('[data-cp-embed-panel]');
const fabOf = (page: Page) => page.locator('[data-cp-embed-fab]');
const pickOn = (page: Page) => page.getByRole('button', { name: '요소 선택 시작' });
const pickOff = (page: Page) => page.getByRole('button', { name: '요소 선택 끄기' });
const undoOf = (page: Page) => page.getByRole('button', { name: '순서 바꾸기 되돌리기' });
const redoOf = (page: Page) => page.getByRole('button', { name: '순서 바꾸기 다시 실행' });
const sendOf = (page: Page) =>
  page.locator('[aria-label="변경 대기열"]').getByRole('button', { name: '초안 모두 전송' });

const isHostFocused = (page: Page): Promise<boolean> =>
  page.evaluate((id) => document.activeElement?.id === id, INSPECTOR_HOST_ID);

/** 패널 제목 줄의 빈 곳(제목 글자)을 실제 마우스로 누른다. */
const clickPanelBlank = async (page: Page): Promise<void> => {
  await panelOf(page).getByRole('heading', { name: 'CSSPicker', exact: true }).click();
  await expect(panelOf(page)).toBeFocused();
};

const headerOrder = (page: Page): Promise<string[]> =>
  page.evaluate(() =>
    Array.from(document.querySelectorAll('main > header > *')).map(
      (element) => `${element.tagName}:${(element.textContent ?? '').trim()}`,
    ),
  );

/** 첫 번째 형제를 세 번째 뒤로 끌어 옮기고 순서 바꾸기를 끈다. */
const moveFirstToLast = async (page: Page): Promise<{ before: string[]; after: string[] }> => {
  const before = await headerOrder(page);
  const after = [...before.slice(1), before[0] ?? ''];
  await page.getByRole('button', { name: '순서 바꾸기', exact: true }).click();
  const first = await page.locator('main > header > *').nth(0).boundingBox();
  const third = await page.locator('main > header > *').nth(2).boundingBox();
  assert.ok(first !== null && third !== null, 'header children must have bounding boxes');
  await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2);
  await page.mouse.down();
  await page.mouse.move(third.x + third.width / 2, third.y + third.height * 0.85, { steps: 10 });
  await page.mouse.up();
  await expect.poll(() => headerOrder(page)).toEqual(after);
  await page.getByRole('button', { name: '순서 바꾸기 끄기' }).click();
  await expect(undoOf(page)).toBeEnabled();
  return { before, after };
};

const pickAndRequest = async (stack: Stack, page: Page): Promise<void> => {
  await pickFromSidePanel(stack, page, page.getByRole('button', { name: '구독하기' }));
  await panelOf(page).getByLabel('스타일 변경 요청').fill('배경색을 진하게');
  await expect(sendOf(page)).toBeEnabled();
};

/** 전송 요청을 붙잡아 두고, 반환한 함수를 부르면 실패로 끝낸다. */
const holdSend = async (page: Page): Promise<() => void> => {
  let release = (): void => undefined;
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/changes', async (route) => {
    if (route.request().method() !== 'POST') {
      await route.continue();
      return;
    }
    await released;
    await route.abort();
  });
  return release;
};

test('로드 직후에는 포커스를 옮기지 않고, 열고 닫을 때만 옮긴다 (K-1·K-2)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  expect(await isHostFocused(page)).toBe(false);

  await panelOf(page).getByRole('button', { name: '패널 접기' }).click();
  await expect(panelOf(page)).toHaveCount(0);
  await expect(fabOf(page)).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(panelOf(page)).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(panelOf(page)).toHaveCount(0);
  await expect(fabOf(page)).toBeFocused();
});

test('요소 선택 중 Escape 는 선택만 취소하고 다음 Escape 가 패널을 닫는다 (K-3)', async ({
  stack,
}) => {
  const page = await openSidePanel(stack);
  await pickOn(page).click();
  await expect(pickOff(page)).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(pickOn(page)).toBeVisible();
  await expect(panelOf(page)).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(panelOf(page)).toHaveCount(0);
});

test('층 메뉴 → 선택 모드 → 패널 순으로 한 단계씩 닫힌다 (K-4)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  await pickOn(page).click();
  await expect(pickOff(page)).toBeVisible();
  const leaf = page.getByTestId('nested-layer-6');
  await leaf.scrollIntoViewIfNeeded();
  await leaf.hover();
  await leaf.click({ button: 'right' });
  const menuItems = page.locator('[data-cp-layer-item]');
  await expect(menuItems.first()).toBeVisible();
  // 패널을 마우스로 누르면 메뉴가 닫히므로 포커스만 옮긴다.
  await pickOff(page).focus();

  await page.keyboard.press('Escape');
  await expect(menuItems).toHaveCount(0);
  await expect(pickOff(page)).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(pickOn(page)).toBeVisible();
  await expect(panelOf(page)).toBeVisible();

  await expect(pickOn(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(panelOf(page)).toHaveCount(0);
});

test('페이지 대화상자의 Escape 에는 패널이 닫히지 않는다 (K-5)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  const trigger = page.getByRole('button', { name: '플랜 비교' });
  const dialog = page.getByRole('dialog', { name: '플랜 비교' });
  await trigger.click();
  await expect(dialog).toBeVisible();
  await expect(trigger).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(panelOf(page)).toBeVisible();

  // 반대로 패널 안의 Escape 는 페이지의 버블 리스너에 닿지 않는다.
  await trigger.click();
  await expect(dialog).toBeVisible();
  await clickPanelBlank(page);
  await page.keyboard.press('Escape');
  await expect(panelOf(page)).toHaveCount(0);
  await expect(dialog).toBeVisible();
});

test('열린 select 목록의 Escape 는 목록만 닫고 다음 Escape 가 패널을 닫는다 (P-2)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  await pickFromSidePanel(stack, page, page.getByRole('button', { name: '구독하기' }));
  await openAdvancedOptions(page);
  const select = panelOf(page).getByLabel('요소 상태', { exact: true });
  await select.click();
  await page.keyboard.press('Escape');
  await expect(select).toBeFocused();
  await expect(panelOf(page)).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(panelOf(page)).toHaveCount(0);
});

test('패널 포커스에서만 순서 바꾸기 단축키가 동작한다 (K-6)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  const { before, after } = await moveFirstToLast(page);
  await expect(panelOf(page).locator('[data-move-shortcuts]')).toBeVisible();

  await clickPanelBlank(page);
  await page.keyboard.press('Control+z');
  await expect.poll(() => headerOrder(page)).toEqual(before);
  await page.keyboard.press('Control+Shift+Z');
  await expect.poll(() => headerOrder(page)).toEqual(after);
  await page.keyboard.press('Control+z');
  await expect.poll(() => headerOrder(page)).toEqual(before);
  await page.keyboard.press('Control+y');
  await expect.poll(() => headerOrder(page)).toEqual(after);

  await pickFromSidePanel(stack, page, page.getByRole('button', { name: '구독하기' }));
  const field = panelOf(page).getByLabel('스타일 변경 요청');
  await field.click();
  await page.keyboard.type('ab');
  await page.keyboard.press('Control+z');
  await expect(field).not.toHaveValue('ab');
  await expect(undoOf(page)).toBeEnabled();
  expect(await headerOrder(page)).toEqual(after);
  expect(stack.consoleErrors).toEqual([]);
});

test('누른 버튼이 비활성이 되면 포커스가 패널로 돌아온다 (K-7)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  const { before } = await moveFirstToLast(page);

  await undoOf(page).click();
  await expect(undoOf(page)).toBeDisabled();
  await expect(panelOf(page)).toBeFocused();
  await redoOf(page).focus();
  await page.keyboard.press('Enter');
  await expect(redoOf(page)).toBeDisabled();
  await expect(panelOf(page)).toBeFocused();
  await page.keyboard.press('Control+z');
  await expect.poll(() => headerOrder(page)).toEqual(before);

  await pickAndRequest(stack, page);
  const release = await holdSend(page);
  await sendOf(page).click();
  await expect(sendOf(page)).toBeDisabled();
  await expect(panelOf(page)).toBeFocused();
  release();
  await expect(panelOf(page).locator('> [role="alert"]')).toBeVisible();
  await expect(panelOf(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(panelOf(page)).toHaveCount(0);
});

for (const place of ['입력란', '빈 곳'] as const) {
  test(`전송 중 페이지 ${place}으로 옮긴 포커스는 되가져오지 않는다 (K-7)`, async ({ stack }) => {
    const page = await openSidePanel(stack);
    await page.evaluate(() => {
      const input = document.createElement('input');
      input.id = 'page-input';
      input.style.cssText = 'position:fixed;left:8px;top:8px;width:120px;height:24px';
      document.body.append(input);
    });
    await pickAndRequest(stack, page);
    const release = await holdSend(page);
    await sendOf(page).click();
    await expect(panelOf(page)).toBeFocused();

    if (place === '입력란') {
      await page.locator('#page-input').click();
    } else {
      await page.mouse.click(8, 60);
    }
    await expect.poll(() => isHostFocused(page)).toBe(false);
    release();
    await expect(panelOf(page).locator('> [role="alert"]')).toBeVisible();
    await expect(sendOf(page)).toBeEnabled();
    expect(await isHostFocused(page)).toBe(false);
    if (place === '입력란') {
      await expect(page.locator('#page-input')).toBeFocused();
    }
  });
}

test('비활성이 된 버튼에서 브라우저가 포커스를 빼기 전에 빈 곳을 눌러도 되가져오지 않는다 (K-7)', async ({
  stack,
}) => {
  const page = await openSidePanel(stack);
  await pickAndRequest(stack, page);
  const release = await holdSend(page);
  // 페이지 click 핸들러가 막는 동안 다음 클릭이 밀려, 포커스가 버튼에 남은 채로 처리된다.
  await page.evaluate(() => {
    document.addEventListener('click', () => {
      const start = performance.now();
      while (performance.now() - start < 200);
    });
  });
  await sendOf(page).scrollIntoViewIfNeeded();
  const box = await sendOf(page).boundingBox();
  assert.ok(box !== null, 'send button must have a bounding box');

  // page.mouse 는 앞 입력의 처리를 기다리므로, 실제 입력을 기다리지 않고 이어 보낸다.
  const cdp = await page.context().newCDPSession(page);
  const click = (x: number, y: number) =>
    (['mousePressed', 'mouseReleased'] as const).map((type) =>
      cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }),
    );
  const sendClick = click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(100);
  await Promise.all([...sendClick, ...click(8, 60)]);

  await expect(sendOf(page)).toBeDisabled();
  await expect.poll(() => isHostFocused(page)).toBe(false);
  release();
  await expect(panelOf(page).locator('> [role="alert"]')).toBeVisible();
  expect(await isHostFocused(page)).toBe(false);
});

type ScrollEdge = 'top' | 'bottom';

/** 대상을 패널 스크롤 경계에 조금 걸치게 두고 바로 옆 탭 정지점에 포커스를 준다. */
const cutAtScrollEdge = (target: Locator, edge: ScrollEdge): Promise<void> =>
  target.evaluate((element, side) => {
    const HIDDEN_PX = 6;
    const panel = element.closest<HTMLElement>('[data-cp-embed-panel]');
    if (panel === null) throw new Error('target must be inside the panel');
    const stops = [
      ...panel.querySelectorAll<HTMLElement>('button, input, select, textarea, summary, a[href]'),
    ].filter((el) => el.tabIndex >= 0 && !el.matches(':disabled') && el.checkVisibility());
    const neighbor = stops[stops.indexOf(element as HTMLElement) + (side === 'bottom' ? -1 : 1)];
    if (neighbor === undefined) throw new Error('target must have a neighboring tab stop');
    neighbor.focus({ preventScroll: true });

    const hidden = (): number => {
      const top = panel.getBoundingClientRect().top + panel.clientTop;
      const rect = element.getBoundingClientRect();
      return side === 'bottom' ? rect.bottom - (top + panel.clientHeight) : top - rect.top;
    };
    const delta = hidden() - HIDDEN_PX;
    panel.scrollTop += side === 'bottom' ? delta : -delta;
    if (Math.abs(hidden() - HIDDEN_PX) > 1) throw new Error(`cannot cut target at ${side} edge`);
  }, edge);

/** 포커스 링이 패널의 보이는 영역 밖으로 나간 방향과 그 길이(px)를 모은다. */
const clippedRing = (target: Locator): Promise<Record<string, number>> =>
  target.evaluate((element) => {
    const panel = element.closest<HTMLElement>('[data-cp-embed-panel]');
    if (panel === null) throw new Error('target must be inside the panel');
    const { outlineStyle, outlineWidth, outlineOffset } = getComputedStyle(element);
    if (outlineStyle === 'none') throw new Error('target must show a focus ring');
    const ring = parseFloat(outlineWidth) + parseFloat(outlineOffset);
    const box = panel.getBoundingClientRect();
    const left = box.left + panel.clientLeft;
    const top = box.top + panel.clientTop;
    const rect = element.getBoundingClientRect();
    const room = {
      top: rect.top - top,
      right: left + panel.clientWidth - rect.right,
      bottom: top + panel.clientHeight - rect.bottom,
      left: rect.left - left,
    };
    return Object.fromEntries(
      Object.entries(room)
        .filter(([, value]) => value < ring - 0.5)
        .map(([side, value]) => [side, Math.round((ring - value) * 10) / 10]),
    );
  });

/** 실제 Tab 으로 대상에 들어가 포커스 링이 잘린 방향을 반환한다. */
const tabIntoEdge = async (
  page: Page,
  target: Locator,
  edge: ScrollEdge,
): Promise<Record<string, number>> => {
  await cutAtScrollEdge(target, edge);
  await page.keyboard.press(edge === 'bottom' ? 'Tab' : 'Shift+Tab');
  await expect(target).toBeFocused();
  return clippedRing(target);
};

// INT-20261225-003529 — 패널이 스크롤될 때 포커스 링이 스크롤 경계에 잘리지 않는다.
test('Tab 으로 스크롤된 컨트롤의 포커스 링이 패널 경계에 잘리지 않는다 (K-8)', async ({
  stack,
}) => {
  const page = await openSidePanel(stack);
  await pickFromSidePanel(stack, page, page.getByRole('button', { name: '구독하기' }));
  await openAdvancedOptions(page);
  await page.setViewportSize({ width: 1280, height: 400 });

  const targets = {
    // 편집 패널도 section 이라, 가장 안쪽 section 으로 좁힌다.
    'hover 토글': panelOf(page).locator(
      'section:has([data-hover-pin-mode]):not(:has(section)) button[aria-pressed]',
    ),
    입력란: panelOf(page).getByLabel('요소 상태', { exact: true }),
  };
  const clipped: Record<string, unknown> = {};
  const check = async (name: string, target: Locator, edge: ScrollEdge): Promise<void> => {
    const sides = await tabIntoEdge(page, target, edge);
    if (Object.keys(sides).length > 0) clipped[`${name} ${edge}`] = sides;
  };
  for (const dock of ['floating', 'right', 'bottom']) {
    await panelOf(page).locator(`[data-cp-embed-dock="${dock}"]`).click();
    await expect(panelOf(page)).toHaveAttribute('data-dock', dock);
    for (const [name, target] of Object.entries(targets)) {
      await check(`${dock} ${name}`, target, 'bottom');
      await check(`${dock} ${name}`, target, 'top');
    }
  }

  // 켜진 선택 버튼은 링이 6px 로 더 크다. 패널 위쪽에 있어 위 경계만 만들 수 있다.
  await pickOn(page).click();
  await check('선택 버튼', pickOff(page), 'top');
  expect(clipped).toEqual({});
  expect(stack.consoleErrors).toEqual([]);
});

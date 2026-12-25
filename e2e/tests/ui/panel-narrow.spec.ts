import assert from 'node:assert/strict';
import type {
  AppliedResponse,
  McpListPendingResult,
  PostPreviewResponse,
  PostPreviewsClearResponse,
} from '@csspicker/shared';
import type { Locator, Page } from '@playwright/test';
import { test, expect, type Stack } from '../../fixtures/stack';
import {
  domClickButton,
  domClickSelector,
  openAdvancedOptions,
  openSidePanel,
  pickFromSidePanel,
  sendPending,
  setTextValue,
} from '../../support/ui';

// INT-20261224-130822 — 좁은 패널에서 버튼 글자가 접히거나 내용이 넘치지 않는다.
// 글꼴에 따라 결함이 드러나는 폭이 달라 한 번 띄운 페이지에서 뷰포트 폭을 훑는다.

const SWEEP_WIDTHS = Array.from({ length: 11 }, (_, index) => 240 + index * 20);
const GUARANTEED_WIDTHS = [320, 360, 420];
const LONG_TEXT = 'VeryLongUnbreakableName'.repeat(3).slice(0, 60);

type Dock = 'floating' | 'right' | 'bottom';

const panelOf = (page: Page): Locator => page.locator('[data-cp-embed-panel]');

const layoutIssues = (page: Page) =>
  panelOf(page).evaluate((panel) => {
    const lineTops = (el: Element): number => {
      const tops: number[] = [];
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const range = document.createRange();
        range.selectNodeContents(walker.currentNode);
        for (const rect of range.getClientRects()) {
          if (!tops.some((top) => Math.abs(top - rect.top) < 6)) tops.push(rect.top);
        }
      }
      return tops.length;
    };
    const contentWidth = (el: Element): number => {
      const style = getComputedStyle(el);
      return el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    };
    const name = (el: Element) => (el.textContent ?? '').trim().slice(0, 30);
    const all = [panel, ...panel.querySelectorAll('*')];
    return {
      overflow: all
        .filter((el) => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1)
        .filter((el) => !el.matches('.truncate, input, textarea, select, option'))
        .map(name),
      // 버튼이 줄 전체를 차지하고도 모자랄 때만 글자 접힘을 허용한다.
      folded: [...panel.querySelectorAll('button')]
        .filter((el) => el.clientWidth > 0 && lineTops(el) > 1)
        .filter((el) => el.getBoundingClientRect().width < contentWidth(el.parentElement!) - 1)
        .map(name),
    };
  });

const lineCount = (target: Locator): Promise<number> =>
  target.evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    return new Set(Array.from(range.getClientRects(), (rect) => Math.round(rect.top))).size;
  });

/** 위치마다 폭을 훑어 문제가 있는 조합만 모은다. extra 는 폭마다 더 볼 조건이다. */
const sweep = async (
  page: Page,
  plan: Partial<Record<Dock, readonly number[]>>,
  extra?: () => Promise<string[]>,
): Promise<Record<string, unknown>> => {
  const issues: Record<string, unknown> = {};
  for (const [dock, widths] of Object.entries(plan)) {
    await domClickSelector(page, `[data-cp-embed-dock="${dock}"]`);
    await expect(panelOf(page)).toHaveAttribute('data-dock', dock);
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      const { overflow, folded } = await layoutIssues(page);
      const others = (await extra?.()) ?? [];
      if (overflow.length + folded.length + others.length > 0) {
        issues[`${dock} ${width}`] = { overflow, folded, others };
      }
    }
  }
  return issues;
};

const ALL_DOCKS = {
  floating: SWEEP_WIDTHS,
  right: SWEEP_WIDTHS,
  bottom: GUARANTEED_WIDTHS,
} as const;

const pickSubscribe = (stack: Stack, page: Page): Promise<void> =>
  pickFromSidePanel(stack, page, page.getByRole('button', { name: '구독하기' }));

test('초기 화면이 좁은 폭에서 접히거나 넘치지 않는다 (N-1)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  const undo = page.getByRole('button', { name: '순서 바꾸기 되돌리기' });
  const redo = page.getByRole('button', { name: '순서 바꾸기 다시 실행' });
  const issues = await sweep(page, ALL_DOCKS, async () => {
    const [undoBox, redoBox] = [await undo.boundingBox(), await redo.boundingBox()];
    return undoBox !== null && undoBox.y === redoBox?.y ? [] : ['되돌리기·다시 실행이 다른 줄'];
  });
  expect(issues).toEqual({});
  expect(stack.consoleErrors).toEqual([]);
});

test('편집 화면과 초안 배지가 좁은 폭에서 접히거나 넘치지 않는다 (N-2)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  await pickSubscribe(stack, page);
  await openAdvancedOptions(page);
  await domClickSelector(page, 'button[aria-label="마우스 올림 상태 고정 토글"]');
  const pinState = page.locator('[data-hover-pin-mode]');
  await expect(pinState).toHaveText('고정 중');
  const badge = page.locator('[data-change-id]').getByText('초안', { exact: true });
  // 240px 에서는 맑은 고딕일 때 보장 범위 밖의 편집 행(요소 상태·전송)이 걸려 260px 부터 훑는다.
  const widths = SWEEP_WIDTHS.filter((width) => width >= 260);
  const issues = await sweep(page, { ...ALL_DOCKS, floating: widths, right: widths }, async () => {
    const others: string[] = [];
    if ((await lineCount(badge)) !== 1) others.push('초안 배지가 여러 줄');
    if ((await lineCount(pinState)) !== 1) others.push('고정 상태 글자가 여러 줄');
    return others;
  });
  expect(issues).toEqual({});
  expect(stack.consoleErrors).toEqual([]);
});

test('선점·건너뜀 큐 행이 좁은 폭에서 접히거나 넘치지 않는다 (N-3·N-4)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  await pickSubscribe(stack, page);
  await openAdvancedOptions(page);
  await setTextValue(page, '#raw-css', 'border-radius: 4px;');
  await sendPending(page);
  const row = page.locator('[data-change-id]');
  await expect(row).toContainText('대기');

  const claimed = await stack.mcp.callTool<McpListPendingResult>('list_pending_changes', {
    workspaceRoot: stack.workspaceRoot,
    claim: true,
  });
  const [item] = claimed.changes;
  const { claimToken } = claimed;
  assert.ok(item !== undefined && claimToken !== undefined);
  await row.getByRole('button', { name: '강제 해제' }).click();
  await expect(row.getByRole('button', { name: '해제 확인' })).toBeVisible();
  expect.soft(await sweep(page, ALL_DOCKS), 'N-3').toEqual({});

  await stack.mcp.callTool<AppliedResponse>('mark_changes_applied', {
    ids: [],
    skipped: [{ id: item.id, reason: LONG_TEXT }],
    claimToken,
  });
  await expect(page.locator('[data-skip-reason]')).toContainText(LONG_TEXT);
  expect(await sweep(page, { floating: [320], bottom: [320] }), 'N-4').toEqual({});
  expect(stack.consoleErrors).toEqual([]);
});

test('끊기지 않는 긴 이름이 패널 안에서 줄바꿈된다 (N-5)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  await pickSubscribe(stack, page);
  await page.setViewportSize({ width: 320, height: 900 });
  const targets = {
    경로: page.getByRole('navigation', { name: '컴포넌트 경로' }).getByRole('button').first(),
    요약: page.locator('[data-selection-summary]'),
  };
  for (const [label, target] of Object.entries(targets)) {
    await target.evaluate((element, text) => {
      const node = element.firstChild;
      if (node !== null) node.textContent = text;
    }, LONG_TEXT);
    await expect(target).toContainText(LONG_TEXT);
    expect.soft((await layoutIssues(page)).overflow, label).toEqual([]);
  }
  expect(stack.consoleErrors).toEqual([]);
});

// INT-20261225-003530 — 제목이 길어도 상태 배지는 한 줄이고 제목만 말줄임된다.
test('긴 미리보기 제목 옆 상태 배지가 접히지 않는다 (N-6)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  const { preview } = await stack.mcp.callTool<PostPreviewResponse>('preview_styles', {
    title: '구독 카드 그림자와 여백을 함께 조정한 시안 '.repeat(4).trim(),
    workspaceRoot: stack.workspaceRoot,
    tabId: stack.fixtureTabId,
    variants: [
      {
        variantId: 'v1',
        label: '안 1',
        patches: [
          {
            target: { kind: 'selector', cssSelector: '[data-testid="nested-layer-1"]' },
            declarations: [{ property: 'background-color', value: 'rgb(240, 249, 255)' }],
          },
        ],
      },
    ],
  });
  const card = page.locator(`[data-preview-id="${preview.previewId}"]`);
  await card.waitFor({ timeout: 15_000 });
  const title = card.locator('h2');
  const badge = card.locator('h2 + *');
  const docks = {
    floating: GUARANTEED_WIDTHS,
    right: GUARANTEED_WIDTHS,
    bottom: GUARANTEED_WIDTHS,
  };
  const headerIssues = async (): Promise<string[]> => {
    const others: string[] = [];
    if ((await lineCount(badge)) !== 1) others.push('상태 배지가 여러 줄');
    if (!(await title.evaluate((el) => el.scrollWidth > el.clientWidth))) {
      others.push('제목이 말줄임되지 않음');
    }
    return others;
  };

  await expect(badge).toHaveText('미리보기 중');
  expect.soft(await sweep(page, docks, headerIssues), '미리보기 중').toEqual({});

  await domClickButton(page, '마음에 듦 → 소스 반영', '[aria-label="에이전트 미리보기"]');
  await expect(badge).toHaveText('확정됨');
  expect(await sweep(page, docks, headerIssues), '확정됨').toEqual({});

  await stack.mcp.callTool<PostPreviewsClearResponse>('clear_preview', {
    previewIds: [preview.previewId],
  });
  await expect(card).toHaveCount(0);
  expect(stack.consoleErrors).toEqual([]);
});

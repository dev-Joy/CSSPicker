import assert from 'node:assert/strict';
import type { Locator, Page, Worker } from '@playwright/test';
import type { AppliedResponse, McpListPendingResult } from '@csspicker/shared';
import { test, expect } from '../../fixtures/stack';
import {
  domClickButton,
  domClickSelector,
  openAdvancedOptions,
  openSidePanel,
  pickFromSidePanel,
  sendPending,
  setTextValue,
} from '../../support/ui';

// ③ FR-1~FR-10 / AC-1~AC-13 — 실 Chromium + MV3 확장 + 실 데몬에서 인라인 슬라이더·키워드 세그먼트를 실측한다.
// 슬라이더 연속 조작은 미리보기(computed style)만 갱신하고 데몬 쓰기 0건이며,
// 전송 1회 시 rAF 1프레임 1회 합치기 결과인 최종값 1건만 기록됨을 확인한다.

const QUEUE_ROWS = '[aria-label="배치 큐"] [data-change-id]';
const SLIDER = 'input[type="range"]';
const ORIG_FETCH_KEY = '__csspickerOrigFetch';
const CHANGE_POST_COUNT_KEY = '__csspickerChangePosts';

type SliderCandidate = {
  readonly property: string;
  readonly unit: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly current: number;
  readonly placeholder: number | null;
  readonly usable: boolean;
};

const previewText = (page: Page): Promise<string> =>
  page.evaluate(() => document.querySelector('#__csspicker_preview__')?.textContent ?? '');

const rootFontSizePx = (page: Page): Promise<number> =>
  page.evaluate(() => Number.parseFloat(getComputedStyle(document.documentElement).fontSize));

const computedText = (target: Locator, property: string): Promise<string> =>
  target.evaluate(
    (element, name) => getComputedStyle(element).getPropertyValue(name).trim(),
    property,
  );

const computedNumber = (target: Locator, property: string): Promise<number> =>
  target.evaluate(
    (element, name) => Number.parseFloat(getComputedStyle(element).getPropertyValue(name)),
    property,
  );

const queueRowCount = (sidePanel: Page): Promise<number> => sidePanel.locator(QUEUE_ROWS).count();

/** SW fetch 를 카운트 전용으로 감싼다(응답은 그대로 통과, 429 치환 금지). 중복 설치는 즉시 실패한다. */
const installChangePostCounter = async (sw: Worker): Promise<void> => {
  await sw.evaluate(
    ({ origKey, countKey }) => {
      const target = self as unknown as Record<string, unknown> & { fetch: typeof fetch };
      if (target[origKey] !== undefined) {
        throw new Error('SW fetch counter is already installed');
      }
      const original = target.fetch;
      target[origKey] = original;
      target[countKey] = 0;
      target.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
        if (method === 'POST' && new URL(url).pathname.endsWith('/changes')) {
          const counted = target[countKey];
          target[countKey] = (typeof counted === 'number' ? counted : 0) + 1;
        }
        return original(input, init);
      }) as typeof fetch;
    },
    { origKey: ORIG_FETCH_KEY, countKey: CHANGE_POST_COUNT_KEY },
  );
};

const changePostCount = (sw: Worker): Promise<number> =>
  sw.evaluate((key) => {
    const counted = (self as unknown as Record<string, unknown>)[key];
    return typeof counted === 'number' ? counted : -1;
  }, CHANGE_POST_COUNT_KEY);

const restoreSwFetch = async (sw: Worker): Promise<void> => {
  await sw.evaluate(
    ({ origKey, countKey }) => {
      const target = self as unknown as Record<string, unknown> & { fetch: typeof fetch };
      const original = target[origKey];
      if (typeof original === 'function') {
        target.fetch = original as typeof fetch;
      }
      delete target[origKey];
      delete target[countKey];
    },
    { origKey: ORIG_FETCH_KEY, countKey: CHANGE_POST_COUNT_KEY },
  );
};

const swCounterDetached = (sw: Worker): Promise<boolean> =>
  sw.evaluate(
    ({ origKey, countKey }) => {
      const target = self as unknown as Record<string, unknown>;
      return target[origKey] === undefined && target[countKey] === undefined;
    },
    { origKey: ORIG_FETCH_KEY, countKey: CHANGE_POST_COUNT_KEY },
  );

/** E-5 — 전역 프리뷰 체크박스가 꺼져 있으면 켠다(행 토글 `<changeId> 프리뷰` 와 구분, 기본값은 판정 근거로 쓰지 않는다). */
const ensurePreviewEnabled = async (sidePanel: Page): Promise<void> => {
  const checkbox = sidePanel.locator('input[aria-label="프리뷰"]');
  if (!(await checkbox.isChecked())) {
    await domClickSelector(sidePanel, 'input[aria-label="프리뷰"]');
  }
};

/**
 * FR-4·E-1·E-11 — enabled 슬라이더를 가진 행을 동적으로 수집한다(property 하드코딩 금지).
 * usable = 단위(px·rem·%) + 유한한 min/max/step(step>0, max>min) + CSS.supports(중간값).
 */
const collectSliderTargets = (sidePanel: Page): Promise<SliderCandidate[]> =>
  sidePanel.evaluate(() => {
    const panel = document.querySelector('[aria-label="편집 패널"]');
    if (panel === null) {
      return [];
    }
    const rows = Array.from(
      panel.querySelectorAll('[data-property]:has(input[type="range"]:not([disabled]))'),
    );
    const collected: SliderCandidate[] = [];
    for (const row of rows) {
      const property = row.getAttribute('data-property');
      const slider = row.querySelector('input[type="range"]');
      if (property === null || !(slider instanceof HTMLInputElement) || slider.disabled) {
        continue;
      }
      const unitSelect = row.querySelector('select');
      const valueInput = row.querySelector('input[aria-label$=" 값"]');
      const unit = unitSelect instanceof HTMLSelectElement ? unitSelect.value : '';
      const placeholder =
        valueInput instanceof HTMLInputElement ? Number.parseFloat(valueInput.placeholder) : NaN;
      const min = Number(slider.min);
      const max = Number(slider.max);
      const step = Number(slider.step);
      const current = Number(slider.value);
      const probe = Number((min + step * Math.floor((max - min) / step / 2)).toFixed(4));
      const usable =
        (unit === 'px' || unit === 'rem' || unit === '%') &&
        Number.isFinite(min) &&
        Number.isFinite(max) &&
        Number.isFinite(step) &&
        step > 0 &&
        max > min &&
        CSS.supports(property, `${probe}${unit}`);
      collected.push({
        property,
        unit,
        min,
        max,
        step,
        current,
        placeholder: Number.isFinite(placeholder) ? placeholder : null,
        usable,
      });
    }
    return collected;
  });

const round4 = (value: number): number => {
  const rounded = Number(value.toFixed(4));
  return Object.is(rounded, -0) ? 0 : rounded;
};

/** step 배수·오름차순·현재값/placeholder 제외 8개(앞 3개 순차, 뒤 5개 동기 burst). */
const sliderValues = (candidate: SliderCandidate, excluded: readonly number[]): number[] => {
  const banned = new Set(excluded.map((value) => round4(value)));
  const values: number[] = [];
  for (let index = 1; values.length < 8; index += 1) {
    const value = round4(candidate.min + candidate.step * index);
    if (value > candidate.max) {
      throw new Error(
        `range slider ${candidate.property} cannot yield 8 distinct values (min=${candidate.min} max=${candidate.max} step=${candidate.step})`,
      );
    }
    if (banned.has(value)) {
      continue;
    }
    values.push(value);
    banned.add(value);
  }
  return values;
};

const selectSlider = async (
  sidePanel: Page,
  property: string,
  value: number,
): Promise<void> => {
  await setTextValue(sidePanel, `[data-property="${property}"] ${SLIDER}`, String(value));
};

test('슬라이더 조작은 미리보기만 갱신하고 전송 시 최종값 1건을 기록한다', async ({ stack }) => {
  const target = stack.page.getByRole('button', { name: '구독하기' });
  const sidePanel = await openSidePanel(stack);

  await pickFromSidePanel(stack, sidePanel, target);
  await expect(sidePanel.getByLabel('편집 패널')).toBeVisible();

  // E-3 — pick 직후 draft 1건이 큐에 적재되므로 "0건"이 아니라 조작 전 카운트 불변을 기준선으로 쓴다.
  await expect(sidePanel.locator(QUEUE_ROWS)).toHaveCount(1);
  const draftChangeId = await sidePanel.locator(QUEUE_ROWS).first().getAttribute('data-change-id');
  assert.ok(draftChangeId !== null && draftChangeId.length > 0);
  const initialRows = await queueRowCount(sidePanel);

  await openAdvancedOptions(sidePanel);
  await expect(sidePanel.locator('[data-advanced-content="true"]')).toBeVisible();

  await ensurePreviewEnabled(sidePanel);
  await expect(sidePanel.locator('input[aria-label="프리뷰"]')).toBeChecked();

  const candidates = await collectSliderTargets(sidePanel);
  const usable = candidates.filter((candidate) => candidate.usable);
  const ordered = [
    ...usable.filter((candidate) => candidate.unit !== '%'),
    ...usable.filter((candidate) => candidate.unit === '%'),
  ];
  const candidate = ordered[0];
  if (candidate === undefined) {
    // E-1 — 실패 원인 분류용 pick 요소 요약(정상 경로에서는 읽지 않는다).
    const selectionSummary = await sidePanel
      .locator('[data-selection-summary]')
      .first()
      .textContent()
      .catch(() => null);
    const rows = candidates.map((entry) => `${entry.property}(${entry.unit})`).join(', ');
    throw new Error(
      `no usable range slider row (candidates=${candidates.length}); rows: ${rows}; selection=${selectionSummary?.trim() ?? '(none)'}`,
    );
  }

  const property = candidate.property;
  const unit = candidate.unit;
  const excluded =
    candidate.placeholder === null
      ? [candidate.current]
      : [candidate.current, candidate.placeholder];
  const values = sliderValues(candidate, excluded);
  const sequential = values.slice(0, 3);
  const burst = values.slice(3);
  const finalValue = burst.at(-1);
  assert.ok(finalValue !== undefined);
  const rootFont = await rootFontSizePx(stack.page);
  let previousComputed = await computedNumber(target, property);

  try {
    await installChangePostCounter(stack.sw);

    // FR-5·FR-6 — 순차 3회 주입: 회차별 computed style 변화 + 프리뷰 CSS + 큐 행 수 불변.
    for (const value of sequential) {
      await selectSlider(sidePanel, property, value);
      if (unit === '%') {
        await expect.poll(() => computedNumber(target, property)).toBeGreaterThan(previousComputed);
        previousComputed = await computedNumber(target, property);
      } else {
        const expectedPx = unit === 'rem' ? round4(value * rootFont) : value;
        await expect.poll(() => computedNumber(target, property)).toBeCloseTo(expectedPx, 1);
      }
      await expect
        .poll(() => previewText(stack.page))
        .toContain(`${property}: ${value}${unit}`);
      await expect(sidePanel.locator(QUEUE_ROWS)).toHaveCount(initialRows);
    }

    // FR-5 — 동일 JS 태스크에서 5회 연속 input(ValueSlider 의 rAF 1프레임 1회 합치기 경로).
    await sidePanel.evaluate(
      ({ name, next }) => {
        const row = Array.from(document.querySelectorAll('[data-property]')).find(
          (element) => element.getAttribute('data-property') === name,
        );
        const slider = row?.querySelector('input[type="range"]');
        if (!(slider instanceof HTMLInputElement)) {
          throw new Error(`range slider not found: ${name}`);
        }
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
        for (const value of next) {
          setter?.call(slider, String(value));
          slider.dispatchEvent(new Event('input', { bubbles: true }));
        }
      },
      { name: property, next: burst },
    );

    if (unit === '%') {
      await expect.poll(() => computedNumber(target, property)).toBeGreaterThan(previousComputed);
    } else {
      const expectedPx = unit === 'rem' ? round4(finalValue * rootFont) : finalValue;
      await expect.poll(() => computedNumber(target, property)).toBeCloseTo(expectedPx, 1);
    }
    await expect.poll(() => previewText(stack.page)).toContain(`${property}: ${finalValue}${unit}`);
    const settledPreview = await previewText(stack.page);
    for (const intermediate of [...sequential, ...burst.slice(0, -1)]) {
      expect(settledPreview).not.toContain(`${property}: ${intermediate}${unit}`);
    }
    await expect(sidePanel.locator(QUEUE_ROWS)).toHaveCount(initialRows);

    // FR-6 — 프리뷰 규칙이 pick 대상에 부착되고, 조작 구간 데몬 쓰기는 0건이다(FR-8).
    expect(await stack.page.locator(`[data-cp-preview~="${draftChangeId}"]`).count()).toBeGreaterThan(
      0,
    );
    expect(await changePostCount(stack.sw)).toBe(0);

    // FR-9 보조 — 전송 전에는 데몬 대기 큐가 비어 있다(claim 미지정 = 읽기 전용).
    const pending = await stack.mcp.callTool<McpListPendingResult>('list_pending_changes', {
      workspaceRoot: stack.workspaceRoot,
    });
    expect(pending.changes).toEqual([]);
  } finally {
    await restoreSwFetch(stack.sw);
  }

  // NFR-4 — 원복 후 래핑 키가 남지 않는다(이후 테스트 오염 방지).
  expect(await swCounterDetached(stack.sw)).toBe(true);

  await sendPending(sidePanel);
  await expect
    .poll(() => sidePanel.evaluate(() => document.body.textContent ?? ''))
    .toMatch(/\d+건을 전송했습니다\./);

  // FR-9 — 전송 시 최종값 1건만 기록되고 clientChangeId 가 로컬 draft 와 짝지어진다.
  const claimed = await stack.mcp.callTool<McpListPendingResult>('list_pending_changes', {
    workspaceRoot: stack.workspaceRoot,
    claim: true,
  });
  expect(claimed.changes).toHaveLength(1);
  const [item] = claimed.changes;
  assert.ok(item !== undefined);
  expect(item.clientChangeId).toBe(draftChangeId);
  expect(item.changes).toHaveLength(1);
  const [sentChange] = item.changes;
  assert.ok(sentChange !== undefined);
  expect(sentChange).toMatchObject({ property, after: `${finalValue}${unit}` });

  const { claimToken } = claimed;
  assert.ok(claimToken !== undefined);
  const applied = await stack.mcp.callTool<AppliedResponse>('mark_changes_applied', {
    ids: [item.id],
    claimToken,
  });
  expect(applied.appliedIds).toContain(item.id);
});

test('키워드 세그먼트가 있으면 선택 전환이 미리보기에 반영된다', async ({ stack }) => {
  const target = stack.page.getByRole('button', { name: '구독하기' });
  const sidePanel = await openSidePanel(stack);

  await pickFromSidePanel(stack, sidePanel, target);
  await expect(sidePanel.getByLabel('편집 패널')).toBeVisible();
  await openAdvancedOptions(sidePanel);
  await expect(sidePanel.locator('[data-advanced-content="true"]')).toBeVisible();

  const groups = sidePanel.locator('[role="group"][aria-label$=" 선택지"]');
  if ((await groups.count()) === 0) {
    // E-12·AC-9 — pick 요소에 authored 키워드 선언이 없으면 실패가 아니라 기록으로 남긴다.
    test.info().annotations.push({
      type: 'segment-absent',
      description: '세그먼트 대상 부재(pick 요소에 authored 키워드 선언 없음)',
    });
    return;
  }

  const group = groups.first();
  const label = await group.getAttribute('aria-label');
  assert.ok(label !== null && label.endsWith(' 선택지'));
  const property = label.slice(0, label.length - ' 선택지'.length);
  const scope = `[role="group"][aria-label="${label}"]`;

  const current = await computedText(target, property);
  const optionTexts = await group.locator('button').allTextContents();
  const option = optionTexts
    .map((text) => text.trim())
    .find((text) => text.length > 0 && text !== current);
  assert.ok(option !== undefined, `no segment option differs from ${property}: ${current}`);

  await domClickButton(sidePanel, option, scope);
  await expect(sidePanel.locator(`${scope} button[aria-pressed="true"]`)).toHaveText(option);
  await expect.poll(() => computedText(target, property)).toBe(option);
  await expect.poll(() => previewText(stack.page)).toContain(`${property}: ${option}`);
});

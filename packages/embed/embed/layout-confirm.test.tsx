import { act } from 'react';
import type { ReactTarget, StylePreviewPatch } from '@csspicker/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RUNTIME_MESSAGE_TYPES } from '../lib/constants';
import { EditStoreProvider } from '../lib/edit-store/provider';
import { layoutEntriesOf } from '../lib/layout/resolve-layout';
import { FEATURE_MESSAGE_TYPES } from '../lib/messages/types';
import { PREVIEW_STYLE_SELECTOR } from '../lib/preview/engine';
import { withoutPreview } from '../lib/preview/inline-style';
import { testReactTarget, testStyleContext } from '../lib/testing/edit-item';
import { UI_TERMS } from '../lib/ui-terms';
import { cleanupDom, render, type RenderResult } from '../lib/testing/render';
import type { EmbedDaemonClient } from './auth-client';
import { EmbedAuthMode } from './config';
import { InspectorPanel } from './InspectorPanel';
import { createEmbedSession, type EmbedSession } from './session';

// INT-20261225-011031 — 패널에서 화면까지 실제 모듈로 돌려, 미리보기에 보이던 배치가 확정 뒤 말없이 사라지지 않는지 본다.

type Box = 'parent' | 'self';
type Values = Readonly<Record<string, string>>;
type Operation =
  | { readonly kind: 'press'; readonly label: string }
  | { readonly kind: 'number'; readonly label: string; readonly value: string }
  | { readonly kind: 'text'; readonly value: string }
  | { readonly kind: 'ai'; readonly declarations: Values };

const VISIBLE = [
  'display',
  'flex-direction',
  'grid-template-columns',
  'justify-content',
  'align-items',
  'justify-items',
  'row-gap',
  'column-gap',
  'flex-wrap',
];
const BLOCK: Values = { display: 'block' };
const FLEX: Values = { display: 'flex', 'flex-direction': 'row', 'column-gap': '8px' };
const FLEX_GAP: Values = { display: 'flex', 'row-gap': '10px', 'column-gap': '10px' };
const FIXED_GRID: Values = { display: 'grid', 'grid-template-columns': '100px 100px' };
const FLUID_GRID: Values = {
  display: 'grid',
  'grid-template-columns': 'repeat(2, minmax(0, 1fr))',
};
/** 지금 화면에 걸리지 않은 @media 에 적힌 값. */
const INACTIVE: Values = {
  display: 'flex',
  'flex-direction': 'column',
  'justify-content': 'space-between',
  'align-items': 'center',
  'column-gap': '12px',
};
const press = (label: string): Operation => ({ kind: 'press', label });
const number = (label: string, value: string): Operation => ({ kind: 'number', label, value });
const text = (value: string): Operation => ({ kind: 'text', value });
const ai = (declarations: Values): Operation => ({ kind: 'ai', declarations });

const OPERATIONS: readonly Operation[] = [
  press('가로'),
  press('세로'),
  press('가운데'),
  number('한 줄 개수', '2'),
  number('요소 사이 간격', '12'),
  number('가로 간격', '12'),
  text('가로로 나란히'),
  text('간격 12px'),
  text('한 줄에 2개씩'),
  press('넘치면 다음 줄로'),
  text('넘치면 다음 줄로 하고 간격 12px'),
  ai({ 'grid-template-columns': '200px 200px' }),
  ai({ display: 'grid', 'grid-template-columns': 'repeat(2, minmax(0, 1fr))' }),
  ai({ display: 'flex', 'flex-direction': 'row', 'justify-content': 'space-between' }),
  ai({ 'flex-direction': 'column', gap: '12px' }),
];

let mounted: RenderResult | null = null;
let session: EmbedSession | null = null;

const unmount = (): void => {
  mounted?.unmount();
  mounted = null;
  session?.destroy();
  session = null;
  cleanupDom();
  document.head.replaceChildren();
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
};
afterEach(unmount);

const settle = (action: () => void): Promise<void> =>
  act(async () => {
    action();
  });

const targetOf = (slotSelector: string): ReactTarget => ({ ...testReactTarget, slotSelector });

/** happy-dom 은 계산값에서 `gap` 을 두 방향으로 펼치지 않고 빈 처음 값을 돌려주므로 브라우저처럼 채운다. */
const stubComputed = (box: Element, values: Values): void => {
  const native = window.getComputedStyle.bind(window);
  const initial: Values = {
    'flex-direction': 'row',
    'flex-wrap': 'nowrap',
    'grid-template-columns': 'none',
    'writing-mode': 'horizontal-tb',
  };
  const gapsOf = (): Values => {
    const gaps: Record<string, string> = { ...values };
    const tokens = (box.getAttribute('data-cp-preview') ?? '').split(' ');
    const rules = document.querySelector(PREVIEW_STYLE_SELECTOR)?.textContent ?? '';
    const blocks = Array.from(rules.matchAll(/\[data-cp-preview~="([^"]+)"\][^{]*\{([^}]*)\}/g))
      .filter(([, token = '']) => tokens.includes(token))
      .map(([, , block = '']) => block);
    for (const block of [...blocks, box.getAttribute('style') ?? '']) {
      for (const [, name = '', value = ''] of block.matchAll(/([\w-]+):\s*([^;!]+)/g)) {
        for (const property of name === 'gap' ? ['row-gap', 'column-gap'] : [name]) {
          gaps[property] = value.trim();
        }
      }
    }
    return gaps;
  };
  vi.spyOn(window, 'getComputedStyle').mockImplementation((target, pseudo) => {
    const style = native(target, pseudo);
    if (target !== box) {
      return style;
    }
    return new Proxy(style, {
      get: (_target, key) => {
        if (key === 'getPropertyValue') {
          return (name: string): string =>
            /^(?:row|column)-gap$/.test(name)
              ? (gapsOf()[name] ?? 'normal')
              : style.getPropertyValue(name) || (initial[name] ?? 'normal');
        }
        const value: unknown = Reflect.get(style, key);
        return typeof value === 'function' ? value.bind(style) : value;
      },
    });
  });
};

const setup = async (values: Values) => {
  let box: Box = 'parent';
  const style = document.createElement('style');
  const rule = Object.entries(values).map(([property, value]) => `${property}: ${value}`);
  style.textContent = `#box { ${rule.join('; ')} }`;
  document.head.append(style);
  const page = document.createElement('main');
  // 배치가 바뀌는 상자는 #box 하나다. 자식을 고르면 부모로, 상자를 고르면 안쪽으로 고친다.
  page.innerHTML = `<section id="box" data-cp-mount="i-box"><div data-cp-mount="i-one"></div><div
    data-cp-mount="i-two"></div></section>`;
  document.body.append(page);
  const element = page.querySelector('#box') as HTMLElement;
  stubComputed(element, values);
  const computed = (): Values => {
    const read = getComputedStyle(element);
    return Object.fromEntries(VISIBLE.map((name) => [name, read.getPropertyValue(name)]));
  };
  let patch: StylePreviewPatch | null = null;
  const client: EmbedDaemonClient = {
    handleDaemonRequest: async (message) => ({
      kind: 'ok',
      status: 200,
      data:
        message['path'] === '/style-previews/config'
          ? { configured: true, provider: 'anthropic', model: 'm' }
          : message['path'] === '/style-previews/generate'
            ? { patches: [patch], droppedCount: 0 }
            : {},
    }),
    requestJson: () => new Promise(() => undefined),
    wsConnectInfo: () => new Promise(() => undefined),
    refreshBootstrapToken: async () => true,
  };
  session = createEmbedSession({ win: window, doc: document, client });
  const { runtime } = session;
  const view = render(
    <EditStoreProvider runtime={runtime}>
      <InspectorPanel
        config={{
          authMode: EmbedAuthMode.PROXY,
          apiBase: '/api',
          wsUrl: 'ws://localhost:5173/ws',
          defaultDock: 'floating',
        }}
        runtime={runtime}
        client={client}
        pageUrl="http://localhost:5173/"
      />
    </EditStoreProvider>,
  );
  mounted = view;
  const { container } = view;
  let picks = 0;
  const pick = async (target: Box, child = 'one'): Promise<void> => {
    box = target;
    picks += 1;
    const pickId = `pick-${picks}`;
    const name = target === 'self' ? 'box' : child;
    // 수집기처럼 작성 값에는 지금 화면의 계산값을 붙인다.
    const now = computed();
    const authored = VISIBLE.filter(
      (entry) => (values[entry] ?? INACTIVE[entry]) !== undefined,
    ).map((property) => ({
      property,
      before: INACTIVE[property] ?? values[property] ?? null,
      beforeComputed: now[property] ?? '',
    }));
    const boxContext = {
      authored,
      computed: withoutPreview(element, () => layoutEntriesOf(element)),
    };
    await settle(() =>
      runtime.emitToPanel({
        type: RUNTIME_MESSAGE_TYPES.PICK_RESULT,
        payload: {
          requestId: pickId,
          ok: true,
          reactTarget: targetOf(name),
          styleContext: testStyleContext,
          warnings: [],
        },
      }),
    );
    await settle(() =>
      runtime.emitToPanel({
        type: FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT,
        payload: {
          pickId,
          viewportWidth: 1280,
          colorScheme: 'light',
          rootFontSizePx: 16,
          cssVariables: [],
          instanceCount: null,
          instanceCountTruncated: false,
          ...(target === 'self'
            ? boxContext
            : { authored: [], parent: { reactTarget: targetOf('box'), ...boxContext } }),
          portalBoundaryIndexes: [],
          targetKeySet: [`i-${name}`],
        },
      }),
    );
  };

  const find = (name: string): HTMLButtonElement | undefined =>
    Array.from(container.querySelectorAll('button')).find(
      (button) => (button.getAttribute('aria-label') ?? button.textContent)?.trim() === name,
    );
  const click = (name: string): Promise<void> => settle(() => find(name)?.click());
  const fill = (field: HTMLInputElement | HTMLTextAreaElement, value: string): Promise<void> =>
    settle(() => {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value')?.set?.call(
        field,
        value,
      );
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
  const textarea = (): HTMLTextAreaElement =>
    container.querySelector('#edit-style-request') as HTMLTextAreaElement;
  const status = (): string =>
    container.querySelector('[data-style-request-preview-status]')?.textContent ?? '';
  const run = async (operation: Operation): Promise<void> => {
    if (operation.kind === 'press') {
      await click(operation.label);
    } else if (operation.kind === 'number') {
      const field = container.querySelector(`input[aria-label="${operation.label}"]`);
      await fill(field as HTMLInputElement, '');
      await fill(field as HTMLInputElement, operation.value);
    } else {
      if (operation.kind === 'ai') {
        patch = {
          target: box,
          declarations: Object.entries(operation.declarations).map(([property, value]) => ({
            property,
            value,
          })),
        };
      }
      // 같은 문장도 새로 요청하게 매번 다르게 적는다.
      await fill(
        textarea(),
        operation.kind === 'ai' ? `보기 좋게 ${Math.random()}` : operation.value,
      );
      await click('미리보기 적용');
      if (operation.kind === 'ai') {
        await click('AI로 미리보기');
      }
    }
    // 부모와 안쪽 중 물으면 시험하는 쪽을 고른다.
    await click(box === 'parent' ? '함께 있는 요소들(부모)' : '이 요소 안쪽');
  };
  const raw = (name: string): string => getComputedStyle(element).getPropertyValue(name);
  /** 먼저 확정한 항목을 끄거나 삭제한다. */
  const dropFirst = (mode: 'off' | 'remove'): Promise<void> =>
    settle(() => {
      const row = Array.from(container.querySelectorAll('[data-change-id]')).find(
        (entry) => entry.getAttribute('aria-current') !== 'true',
      );
      const control =
        mode === 'off'
          ? row?.querySelector<HTMLElement>('input[type="checkbox"]')
          : Array.from(row?.querySelectorAll('button') ?? []).find(
              (button) => button.textContent === UI_TERMS.undo,
            );
      if (!control) {
        throw new Error(`${mode} control not found`);
      }
      control.click();
    });
  /** 선택한 항목의 미리보기를 켜고 끈다. */
  const togglePreview = (): Promise<void> =>
    settle(() => {
      const row = container.querySelector('[data-change-id][aria-current="true"]');
      const control = row?.querySelector<HTMLElement>('input[type="checkbox"]');
      if (!control) {
        throw new Error('preview toggle not found');
      }
      control.click();
    });
  return { computed, raw, click, run, status, pick, dropFirst, togglePreview };
};

/** 화면에 같은 결과를 내는 값은 하나로 본다. */
const shown = (values: Values): string => {
  const isFlex = values['display'] === 'flex';
  const isGrid = values['display'] === 'grid';
  const normal = (name: string): string =>
    (values[name] || 'normal') === 'normal' ? '0px' : (values[name] ?? '');
  return JSON.stringify([
    values['display'],
    isFlex ? values['flex-direction'] || 'row' : '',
    isFlex && values['flex-wrap'] === 'wrap',
    isGrid ? values['grid-template-columns'] : '',
    ...(isFlex || isGrid ? ['justify-content', 'align-items', 'row-gap', 'column-gap'] : []).map(
      (name) =>
        name === 'justify-content' && values[name] === 'flex-start' ? '0px' : normal(name),
    ),
  ]);
};

const violationsOf = async (
  box: Box,
  values: Values,
  steps: readonly (Operation | 'confirm' | 'reset')[],
): Promise<readonly string[]> => {
  const panel = await setup(values);
  await panel.pick(box);
  const found: string[] = [];
  for (const step of [...steps, 'confirm'] as const) {
    if (step === 'reset') {
      await panel.click('처음 값으로');
    } else if (step === 'confirm') {
      const before = shown(panel.computed());
      const guide = panel.status();
      await panel.click('확정');
      const after = shown(panel.computed());
      if (after !== before) {
        found.push(JSON.stringify([box, values, steps, before, after, guide]));
      }
    } else {
      await panel.run(step);
    }
  }
  // 배치를 쓰지 않는 요소에는 간격·정렬만 저장되면 안 된다. AI 는 화면에 없던 값도 줄 수 있어 뺀다.
  const last = panel.computed();
  if (
    last['display'] === 'block' &&
    !steps.some((step) => typeof step === 'object' && step.kind === 'ai') &&
    ['gap', 'justify-content', 'align-items'].some(
      (name) => (panel.raw(name) || 'normal') !== 'normal',
    )
  ) {
    found.push(JSON.stringify([box, values, steps, '쓰이지 않는 배치', last]));
  }
  unmount();
  return found;
};

/** 두 항목을 차례로 확정한다. 뒤 항목을 고른 다음 앞 항목을 두거나 끄거나 지운다. */
const pairViolationsOf = async (
  values: Values,
  [first, a]: readonly [Box, Operation],
  [second, b, child]: readonly [Box, Operation, string],
  mode: 'keep' | 'off' | 'remove',
): Promise<readonly string[]> => {
  const panel = await setup(values);
  await panel.pick(first);
  await panel.run(a);
  await panel.click('확정');
  await panel.pick(second, child);
  if (mode !== 'keep') {
    await panel.dropFirst(mode);
    if (shown(panel.computed()) !== shown(values)) {
      throw new Error('앞 항목의 미리보기가 남았다');
    }
  }
  await panel.run(b);
  const before = shown(panel.computed());
  await panel.click('확정');
  const after = shown(panel.computed());
  unmount();
  return before === after
    ? []
    : [JSON.stringify([first, second, mode, values, a, b, before, after])];
};

const BOXES = [
  ['block', BLOCK],
  ['flex', FLEX],
  ['고정 폭 grid', FIXED_GRID],
  ['1fr grid', FLUID_GRID],
] as const;
/** 앞 조작 A 와 시험하는 조작 B 를 확정·처음 값으로와 섞는 순서. */
const ORDERS = [
  ['parent', ['A', 'confirm', 'B']],
  ['parent', ['A', 'confirm', 'reset', 'B']],
  ['parent', ['A', 'confirm', 'B', 'reset']],
  ['self', ['A', 'confirm', 'B']],
] as const;
const labelOf = (operation: Operation): string => JSON.stringify(Object.values(operation).slice(1));

describe('미리보기에 보이던 배치는 확정 뒤에도 그대로다 (INT-20261225-011031)', () => {
  it.each(
    (['parent', 'self'] as const).flatMap((box) =>
      BOXES.flatMap(([name, values]) =>
        OPERATIONS.map((operation) => [box, name, labelOf(operation), values, operation] as const),
      ),
    ),
  )('%s %s: %s 확정', async (box, _name, _label, values, operation) => {
    expect(await violationsOf(box, values, [operation])).toEqual([]);
  });

  it.each(
    ORDERS.flatMap(([box, order]) =>
      OPERATIONS.map(
        (operation) => [box, order.join(' → '), labelOf(operation), order, operation] as const,
      ),
    ),
  )('%s %s: B = %s', async (box, _name, _label, order, operation) => {
    for (const [values, first] of [
      [BLOCK, press('세로')],
      [FIXED_GRID, number('한 줄 개수', '3')],
    ] as const) {
      const steps = order.map((step) => (step === 'A' ? first : step === 'B' ? operation : step));
      expect(await violationsOf(box, values, steps)).toEqual([]);
    }
  });

  it('처음 값으로 되돌리면 적어 둔 문장을 다시 해석해 안내한다 (FR-7)', async () => {
    const panel = await setup(BLOCK);
    await panel.pick('parent');
    await panel.run(press('세로'));
    await panel.click('확정');
    await panel.run(text('간격 12px'));
    expect(panel.status()).toContain('미리보기 적용됨');
    await panel.click('처음 값으로');
    expect(panel.status()).toContain('먼저 가로 또는 세로를 고르세요');
    await panel.click('확정');
    expect(panel.raw('gap')).not.toContain('12px');
  });

  /** [앞 항목을 고른 쪽, 뒤 항목을 고른 쪽] */
  const PAIRS = [
    ['같은 요소 두 번', 'self', 'self', 'one'],
    ['자식 → 부모', 'parent', 'self', 'one'],
    ['부모 → 자식', 'self', 'parent', 'one'],
    ['형제', 'parent', 'parent', 'two'],
  ] as const;
  it.each(
    PAIRS.flatMap((pair) =>
      (['keep', 'off', 'remove'] as const).flatMap((mode) =>
        ['세로', '같은 조작', '처음 값'].map((kind) => [...pair, mode, kind] as const),
      ),
    ),
  )('%s(%s → %s, %s) 앞 항목 %s, %s', async (_name, first, second, child, mode, kind) => {
    const found: string[] = [];
    const cases: readonly (readonly [Values, Operation, Operation])[] = [
      [FLEX_GAP, number('요소 사이 간격', '20'), number('요소 사이 간격', '10')],
      [BLOCK, press('가로'), number('한 줄 개수', '2')],
      [FIXED_GRID, ai({ 'grid-template-columns': '200px 200px' }), ai(FIXED_GRID)],
      [FLUID_GRID, number('한 줄 개수', '3'), number('한 줄 개수', '2')],
      [FLEX_GAP, press('가운데'), press('왼쪽 위')],
      [BLOCK, ai({ display: 'flex' }), ai({ display: 'block' })],
    ];
    for (const [values, a, restore] of cases) {
      const b = kind === '세로' ? press('세로') : kind === '같은 조작' ? a : restore;
      found.push(...(await pairViolationsOf(values, [first, a], [second, b, child], mode)));
    }
    expect(found).toEqual([]);
  });

  describe('선택 요소 하나만 (INT-20261225-011033)', () => {
    const child = () => getComputedStyle(document.querySelector('[data-cp-mount="i-one"]')!);
    const read = () =>
      ['margin-left', 'margin-right', 'align-self', 'flex-grow', 'grid-column'].map(
        // happy-dom 은 처음 여백을 빈 값으로 돌려준다.
        (name) => child().getPropertyValue(name) || (name.startsWith('margin') ? '0px' : ''),
      );
    const GRID: Values = { display: 'grid', 'grid-template-columns': '100px 100px' };

    it.each<[string, Values, Operation]>([
      ['오른쪽', FLEX, press('이것만 오른쪽')],
      ['왼쪽', FLEX, press('이것만 왼쪽')],
      ['위', FLEX, press('이것만 위')],
      ['가운데', FLEX, text('이것만 가운데로')],
      ['채우기', FLEX, text('남는 공간 다 채워줘')],
      ['칸', GRID, number('차지할 칸 수', '2')],
      ['부모와 함께', BLOCK, text('가로로 나란히 하고 이것만 오른쪽 끝으로')],
    ])('%s: 미리보기에 보인 값이 확정 뒤에도 남는다', async (_name, values, operation) => {
      const panel = await setup(values);
      await panel.pick('parent');
      const first = read();
      await panel.run(operation);
      const shownValues = read();
      expect(shownValues).not.toEqual(first);
      await panel.click('확정');
      expect(read()).toEqual(shownValues);
    });

    it('확정한 오른쪽 밀기를 왼쪽으로 바꾸면 반대쪽 자동 여백이 남지 않는다', async () => {
      const panel = await setup(FLEX);
      await panel.pick('parent');
      await panel.run(press('이것만 오른쪽'));
      await panel.click('확정');
      await panel.run(press('이것만 왼쪽'));
      const shownValues = read();
      expect(shownValues[0]).not.toBe('auto');
      expect(shownValues[1]).toBe('auto');
      await panel.click('확정');
      expect(read()).toEqual(shownValues);
    });

    it.each<[string, Values, string, string, string]>([
      ['가로', FLEX, '이것만 오른쪽', '이것만 왼쪽', 'margin-left'],
      [
        '세로',
        { display: 'flex', 'flex-direction': 'column' },
        '이것만 아래',
        '이것만 위',
        'margin-top',
      ],
    ])(
      '%s: 확정한 항목의 미리보기를 끄고 반대로 밀어도 두 여백이 함께 auto 가 되지 않는다',
      async (_name, values, first, second, margin) => {
        const isAuto = () => child().getPropertyValue(margin) === 'auto';
        const opposite = margin === 'margin-left' ? 'margin-right' : 'margin-bottom';
        const panel = await setup(values);
        await panel.pick('parent');
        await panel.run(press(first));
        await panel.click('확정');
        expect(isAuto()).toBe(true);
        await panel.togglePreview();
        expect(isAuto()).toBe(false);
        await panel.run(press(second));
        await panel.click('확정');
        await panel.togglePreview();
        expect(child().getPropertyValue(opposite)).toBe('auto');
        expect(isAuto()).toBe(false);
      },
    );

    it('양쪽 여백을 직접 auto 로 적으면 둘 다 남는다', async () => {
      const panel = await setup(FLEX);
      await panel.pick('parent');
      await panel.run(text('margin-left: auto'));
      await panel.click('확정');
      await panel.run(text('margin-right: auto'));
      await panel.click('확정');
      expect(read().slice(0, 2)).toEqual(['auto', 'auto']);
    });

    it('이미 민 쪽으로 다시 밀면 이미 그렇다고 알린다', async () => {
      const panel = await setup(FLEX);
      await panel.pick('parent');
      await panel.run(press('이것만 오른쪽'));
      await panel.click('확정');
      await panel.run(press('이것만 오른쪽'));
      expect(panel.status()).toContain('이미 그렇게 되어 있습니다');
    });

    it('요소를 고르기만 하면 페이지가 바뀌지 않는다', async () => {
      const panel = await setup(FLEX);
      const before = document.querySelector('main')?.innerHTML;
      await panel.pick('parent');
      expect(document.querySelector('main')?.innerHTML).toBe(before);
    });

    it('쓸 수 없는 컨트롤만 막고 배치를 바꾸면 다시 판정한다', async () => {
      const panel = await setup(BLOCK);
      const blocked = () =>
        Array.from(document.querySelectorAll('[aria-label="배치"] [aria-disabled="true"]')).map(
          (entry) => entry.getAttribute('aria-label') ?? entry.textContent,
        );
      await panel.pick('parent');
      expect(blocked()).toContain('남는 공간 채우기');
      expect(blocked()).toContain('차지할 칸 수');
      await panel.run(press('가로'));
      expect(blocked()).toEqual(['차지할 칸 수']);
      await panel.run(number('한 줄 개수', '2'));
      expect(blocked()).toEqual(['넘치면 다음 줄로', '남는 공간 채우기']);
    });

    it('줄바꿈 안 되게는 고른 쪽만 바꾼다 (AC-2)', async () => {
      const panel = await setup({ ...FLEX, 'flex-wrap': 'wrap' });
      await panel.pick('parent');
      await panel.run(text('줄바꿈 안 되게'));
      expect(panel.raw('flex-wrap')).toBe('wrap');
      await panel.click('요소 배치');
      expect(panel.raw('flex-wrap')).toBe('nowrap');
      await panel.click('글자');
      expect(panel.raw('flex-wrap')).toBe('wrap');
      expect(child().getPropertyValue('white-space')).toBe('nowrap');
      await panel.click('요소 배치');
      await panel.click('확정');
      expect(panel.raw('flex-wrap')).toBe('nowrap');
    });
  });
});

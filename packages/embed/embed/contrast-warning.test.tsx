import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactTarget } from '@csspicker/shared';
import { RUNTIME_MESSAGE_TYPES } from '../lib/constants';
import { measureContrast } from '../lib/contrast/measure-contrast';
import type { DraftPatch } from '../lib/edit-store/types';
import { FEATURE_MESSAGE_TYPES } from '../lib/messages/types';
import { rememberPickedElement } from '../lib/pick/picked-element';
import { stubCanvasColors } from '../lib/testing/canvas-colors';
import { testReactTarget, testStyleContext } from '../lib/testing/edit-item';
import { cleanupPanel, settle, setup } from './testing/state-panel';

// INT-20261225-011042 — 색을 바꾸는 모든 길에서 지금 화면의 경고만 보이는지 패널에서 확인한다.
// 기대 비율은 손으로 계산한 상수다. 구현으로 계산하면 결함을 찾지 못한다.

vi.mock('../lib/contrast/measure-contrast', async (load) => {
  const actual = await load<typeof import('../lib/contrast/measure-contrast')>();
  return { ...actual, measureContrast: vi.fn(actual.measureContrast) };
});

type Panel = Awaited<ReturnType<typeof setup>>;

beforeEach(stubCanvasColors);
afterEach(() => {
  cleanupPanel();
  document.documentElement.removeAttribute('class');
  document.body.removeAttribute('style');
  document.body.removeAttribute('data-cp-mount');
});

const elementOf = (panel: Panel, name: 'one' | 'two'): HTMLElement =>
  panel.page.querySelector(`[data-cp-mount="i-${name}"]`) as HTMLElement;

const start = async (
  { color = 'black', background = 'white' } = {},
  options: Parameters<typeof setup>[0] = {},
): Promise<Panel> => {
  const panel = await setup(options);
  for (const name of ['one', 'two'] as const) {
    const { style } = elementOf(panel, name);
    style.setProperty('color', color);
    style.setProperty('background-color', background);
    style.setProperty('font-size', '16px');
  }
  return panel;
};
const shown = (): string | null =>
  document.querySelector('[data-contrast-warning]')?.textContent ?? null;
const update = (panel: Panel, patch: DraftPatch, index = 0): Promise<void> =>
  settle(() => panel.store().updateDraft(panel.items()[index]?.changeId ?? '', patch));
const lastPatch = (panel: Panel, patch: DraftPatch): Promise<void> =>
  update(panel, patch, panel.items().length - 1);
const low = (after: string, before = '21.0'): string =>
  `대비가 낮아 읽기 어려울 수 있습니다: 변경 전 ${before}:1 → 변경 후 ${after}:1 (기준 4.5:1)`;
const WAS_LOW = '. 변경 전부터 대비가 낮았습니다';
const UNKNOWN = '대비 확인 불가: 실제로 보이는 색을 알 수 없습니다';
const YELLOW = 'color: yellow';
const GRAY = 'color: #777777';
const DARK = 'background-color: black';

/** 글자색/배경색마다 보여야 하는 문구. 없으면 표시하지 않는다. */
const EXPECTED: Readonly<Record<string, string | null>> = {
  'black/white': null, // 21.0
  'yellow/white': low('1.0'), // 1.07
  'gray/white': low('4.4'), // 4.48
  'black/black': low('1.0'), // 1.0
  'yellow/black': null, // 19.6
  'gray/black': null, // 4.69
};

type Colors = { readonly color?: string; readonly background?: string };
type Model = {
  readonly preview: Colors;
  readonly saved: Colors;
  readonly raw?: string | undefined;
  readonly enabled: boolean;
  readonly isDefault: boolean;
};
const START: Model = { preview: {}, saved: {}, enabled: true, isDefault: true };

const expectedOf = ({ preview, saved, raw, enabled, isDefault }: Model): string | null => {
  const color = preview.color ?? (enabled ? (raw ?? saved.color) : undefined) ?? 'black';
  const background = preview.background ?? (enabled ? saved.background : undefined) ?? 'white';
  return isDefault ? (EXPECTED[`${color}/${background}`] ?? null) : null;
};

type Operation = {
  readonly run: (panel: Panel, model: Model) => Promise<void>;
  readonly next: (model: Model) => Model;
};
const OPERATIONS: Readonly<Record<string, Operation>> = {
  '노란 글자 미리보기': {
    run: (panel) => panel.preview(YELLOW),
    next: (model) => ({ ...model, preview: { color: 'yellow' } }),
  },
  '회색 글자 미리보기': {
    run: (panel) => panel.preview(GRAY),
    next: (model) => ({ ...model, preview: { color: 'gray' } }),
  },
  '검은 배경 미리보기': {
    run: (panel) => panel.preview(DARK),
    next: (model) => ({ ...model, preview: { background: 'black' } }),
  },
  확정: {
    run: (panel) => panel.click('확정'),
    next: (model) => ({ ...model, preview: {}, saved: { ...model.saved, ...model.preview } }),
  },
  '미리보기 취소': {
    run: (panel) => panel.click('미리보기 취소'),
    next: (model) => ({ ...model, preview: {} }),
  },
  '컨트롤로 노란 글자': {
    run: (panel) => lastPatch(panel, { edits: { color: 'yellow' } }),
    next: (model) => ({ ...model, saved: { ...model.saved, color: 'yellow' } }),
  },
  '컨트롤 비우기': {
    run: (panel) => lastPatch(panel, { edits: { color: '' } }),
    next: ({ saved: { color: _color, ...saved }, ...model }) => ({ ...model, saved }),
  },
  '직접 CSS': {
    run: (panel) => lastPatch(panel, { rawCss: 'color: yellow' }),
    next: (model) => ({ ...model, raw: 'yellow' }),
  },
  '직접 CSS 비우기': {
    run: (panel) => lastPatch(panel, { rawCss: '' }),
    next: (model) => ({ ...model, raw: undefined }),
  },
  '미리보기 끄기·켜기': {
    run: () =>
      settle(() =>
        document
          .querySelector<HTMLInputElement>('[aria-label="편집 패널"] input[aria-label="미리보기"]')
          ?.click(),
      ),
    next: (model) => ({ ...model, enabled: !model.enabled }),
  },
  '상태 바꾸기': {
    run: (panel, { isDefault }) =>
      lastPatch(panel, { pseudoState: isDefault ? 'hover' : 'default' }),
    next: (model) => ({ ...model, isDefault: !model.isDefault }),
  },
  '다른 요소 선택': {
    run: (panel) => panel.pick('two'),
    next: () => START,
  },
};
const NAMES = Object.keys(OPERATIONS);

/** 조작마다 화면의 문구를 모델과 비교한다. */
const play = async (names: readonly string[]): Promise<Panel> => {
  const panel = await start();
  let model = START;
  for (const name of names) {
    const operation = OPERATIONS[name] as Operation;
    await operation.run(panel, model);
    model = operation.next(model);
    expect(shown(), name).toBe(expectedOf(model));
  }
  return panel;
};

const flushMicrotasks = async (turns = 10): Promise<void> => {
  for (let index = 0; index < turns; index += 1) {
    await settle(() => undefined);
  }
};

const stubChromeAi = (declarations: readonly { property: string; value: string }[]): void => {
  const createSession = () => ({
    prompt: async () =>
      JSON.stringify({
        patches: [{ target: 'self', declarations }],
      }),
    clone: async () => createSession(),
    destroy: () => undefined,
  });
  vi.stubGlobal('LanguageModel', {
    availability: async () => 'available',
    create: async () => createSession(),
  });
};

describe('대비 경고: 옛 경고가 남지 않는다 (AC-11·AC-12·AC-14·AC-18)', () => {
  it.each(NAMES.flatMap((first) => NAMES.map((second) => [first, second] as const)))(
    '%s → %s',
    async (first, second) => {
      await play([first, second]);
    },
  );

  it.each([
    ['노란 글자 미리보기', '확정', '미리보기 취소'],
    ['노란 글자 미리보기', '확정', '미리보기 끄기·켜기'],
    ['컨트롤로 노란 글자', '상태 바꾸기', '상태 바꾸기'],
    ['직접 CSS', '직접 CSS 비우기', '노란 글자 미리보기'],
    ['노란 글자 미리보기', '다른 요소 선택', '노란 글자 미리보기'],
  ])('%s → %s → %s', async (...names) => {
    await play(names);
  });

  it('전송하면 사라진다', async () => {
    const panel = await play(['노란 글자 미리보기', '확정']);
    expect(shown()).not.toBeNull();
    await panel.sendAll();
    expect(panel.sent).toHaveLength(1);
    expect(shown()).toBeNull();
  });
});

describe('대비 경고 (INT-20261225-011042)', () => {
  it('글자와 배경을 함께 바꾸면 최종 색으로 한 번만 알린다 (AC-4)', async () => {
    const panel = await start();
    await panel.preview('color: white; background-color: white');
    expect(document.querySelectorAll('[data-contrast-warning]')).toHaveLength(1);
    expect(shown()).toBe(low('1.0'));
  });

  it('두 색을 맞바꾸면 알리고 되돌리면 사라진다 (AC-9·AC-21)', async () => {
    const panel = await start({ color: 'yellow' });
    await panel.preview('color: white; background-color: yellow');
    expect(shown()).toBe(`${low('1.0', '1.0')}${WAS_LOW}`);
    await panel.preview('color: yellow; background-color: white');
    expect(shown()).toBeNull();
  });

  it('그라데이션 위면 확인 불가다 (AC-7)', async () => {
    const panel = await start();
    panel.one.style.backgroundImage = 'linear-gradient(red, blue)';
    await panel.preview(YELLOW);
    expect(shown()).toBe(UNKNOWN);
  });

  it('글자 없는 요소와 hover 상태 항목에는 표시하지 않는다 (AC-8)', async () => {
    const panel = await start();
    await panel.setState('hover');
    await panel.preview(YELLOW);
    expect(shown()).toBeNull();
    await panel.setState('default');
    expect(shown()).toBe(low('1.0'));
    panel.one.textContent = '';
    await panel.preview(GRAY);
    expect(shown()).toBeNull();
  });

  it('경고가 있어도 버튼과 전송 내용이 같다 (AC-10)', async () => {
    const run = async (background: string) => {
      const panel = await start({ background });
      await panel.preview(YELLOW);
      const warning = shown();
      const buttons = Array.from(document.querySelectorAll('button'), (button) => [
        button.textContent,
        button.disabled,
      ]);
      await panel.click('확정');
      await panel.sendAll();
      const sent = JSON.stringify(panel.sent).replace(/"clientChangeId":"[^"]*"/g, '');
      cleanupPanel();
      stubCanvasColors();
      return { warning, buttons, sent };
    };
    const [withWarning, without] = [await run('white'), await run('black')];
    expect(withWarning.warning).toBe(low('1.0'));
    expect(without.warning).toBeNull();
    expect(withWarning.buttons).toEqual(without.buttons);
    expect(withWarning.sent).toBe(without.sent);
    expect(withWarning.sent).toContain('yellow');
    expect(withWarning.sent).not.toContain('대비');
  });

  it('직접 CSS·Chrome 내장 AI·데몬 외부 AI·컨트롤 편집에서 같은 색이면 같은 경고다 (AC-14)', async () => {
    // 1. Chrome 내장 AI 모킹
    stubChromeAi([{ property: 'color', value: 'yellow' }]);
    const chromePanel = await start();
    await flushMicrotasks();
    await chromePanel.preview('글자 노란색으로');
    await flushMicrotasks();
    expect(chromePanel.one.style.color).toBe('yellow');
    expect(shown()).toBe(low('1.0'));
    cleanupPanel();
    stubCanvasColors();

    // 2. 데몬 외부 AI 모킹
    const daemonPanel = await start(
      {},
      { aiPatches: [{ target: 'self', declarations: [{ property: 'color', value: 'yellow' }] }] },
    );
    await daemonPanel.preview('글자 노란색으로');
    await flushMicrotasks();
    await daemonPanel.click('AI로 미리보기');
    await flushMicrotasks();
    expect(daemonPanel.one.style.color).toBe('yellow');
    expect(shown()).toBe(low('1.0'));
    cleanupPanel();
    stubCanvasColors();

    // 3. 직접 CSS + 컨트롤 편집
    const localPanel = await start();
    await localPanel.preview(YELLOW);
    expect(shown()).toBe(low('1.0'));
    await localPanel.click('미리보기 취소');
    await update(localPanel, { edits: { color: 'yellow' } });
    expect(shown()).toBe(low('1.0'));
  });

  it('투명도를 낮춘 외부 AI 결과는 확인 불가다', async () => {
    const panel = await start();
    await panel.preview('멋지게');
    await flushMicrotasks();
    await panel.click('AI로 미리보기');
    await flushMicrotasks();
    expect(panel.one.style.opacity).toBe('0.5');
    expect(shown()).toBe(UNKNOWN);
  });

  it('직접 CSS 입력의 var()는 확인 불가이고 afterTokenValue가 있으면 화면 색으로 잰다 (AC-15)', async () => {
    const panel = await start(
      {},
      { cssVariables: [{ name: '--primary', value: 'yellow', scope: 'root' }] },
    );
    // 직접 CSS 입력(rawCss)의 var(--primary) → afterTokenValue 없으므로 확인 불가
    await update(panel, { rawCss: 'background-color: var(--primary)' });
    expect(shown()).toBe(UNKNOWN);

    // 규칙 탈출 문자가 있는 잘못된 rawCss는 미리보기에 걸리지 않아 경고 없음
    await update(panel, { rawCss: 'background-color: yellow {' });
    expect(shown()).toBeNull();
    await update(panel, { rawCss: '' });

    // afterTokenValue가 없는 var() 변경 → 확인 불가
    await update(panel, { edits: { color: 'var(--other)' } });
    expect(shown()).toBe(UNKNOWN);

    // afterTokenValue가 있는 var() 변경 → 화면에 보이는 색(yellow)으로 계산
    await update(panel, {
      edits: { color: 'var(--primary)' },
      tokenValues: { 'var(--primary)': 'yellow' },
    });
    expect(shown()).toBe(low('1.0'));
  });

  it('페이지 테마가 바뀌면 전·후를 모두 새로 재고, 인라인 스타일만 바뀌면 재지 않는다 (AC-16)', async () => {
    const panel = await start();
    panel.one.style.removeProperty('background-color');
    const theme = document.createElement('style');
    theme.textContent = 'main { background-color: white } .dark main { background-color: yellow }';
    document.head.append(theme);
    await panel.preview(GRAY);
    expect(shown()).toBe(low('4.4'));
    vi.mocked(measureContrast).mockClear();
    await settle(() => document.body.style.setProperty('top', '1px'));
    expect(measureContrast).not.toHaveBeenCalled();
    await settle(() => document.documentElement.classList.add('dark'));
    // 노란색 위: 검정 19.5, 회색 4.17
    expect(shown()).toBe(low('4.1', '19.5'));
    expect(measureContrast).toHaveBeenCalledTimes(1);
  });

  it('시스템 화면 모드가 바뀌면 다시 재고, 끝나면 듣지 않는다', async () => {
    const listeners = new Set<() => void>();
    const matchMedia = window.matchMedia.bind(window);
    vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
      query !== '(prefers-color-scheme: dark)'
        ? matchMedia(query)
        : ({
            matches: false,
            addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
            removeEventListener: (_type: string, listener: () => void) =>
              listeners.delete(listener),
          } as unknown as MediaQueryList),
    );
    const panel = await start();
    await panel.preview(YELLOW);
    expect(listeners.size).toBe(1);
    panel.one.style.setProperty('background-color', 'black');
    await settle(() => listeners.forEach((listener) => listener()));
    expect(shown()).toBeNull();
    await panel.click('미리보기 취소');
    expect(listeners.size).toBe(0);
  });

  it('적용 범위를 바꾸면 새 대상으로 다시 잰다 (AC-16)', async () => {
    const panel = await start();
    await update(panel, { edits: { color: 'yellow' } });
    expect(shown()).toBe(low('1.0'));
    // 이 화면에는 같은 컴포넌트로 표시된 요소가 없다.
    await update(panel, { scope: 'component' });
    expect(shown()).toBeNull();
    await update(panel, { scope: 'instance' });
    expect(shown()).toBe(low('1.0'));
  });

  it('여러 요소에 걸리면 고른 요소를 재고, 층 선택 위치가 다르면 첫 번째 요소로 폴백한다 (AC-22)', async () => {
    const panel = await start();
    const first = document.createElement('button');
    first.setAttribute('data-cp-mount', 'i-one');
    first.textContent = '앞';
    first.style.cssText = 'color: black; background-color: black; font-size: 16px';
    panel.page.prepend(first);

    // 일반 선택: picked-element 가 두 번째 요소(panel.one, 흰 배경)를 기억
    await update(panel, { edits: { color: 'yellow' } });
    expect(shown()).toBe(low('1.0'));

    // 층 선택(위치 일치 vs 위치 불일치) 검증
    const layerLoc = { file: '/repo/src/Page.tsx', line: 30, column: 3, source: 'debugSource' as const };
    const otherLoc = { file: '/repo/src/Other.tsx', line: 9, column: 1, source: 'debugSource' as const };
    const chainTarget: ReactTarget = {
      ...testReactTarget,
      slotSelector: 'one',
      componentChain: [
        { name: 'Inner', isUserCode: true, location: testReactTarget.location },
        { name: 'Outer', isUserCode: true, location: layerLoc },
      ],
    };
    const emitLayerPick = async (recordedLocation: typeof layerLoc) => {
      const pickId = `layer-${recordedLocation.file}`;
      rememberPickedElement(document, { pickId, element: panel.one });
      await settle(() =>
        panel.runtime.emitToPanel({
          type: RUNTIME_MESSAGE_TYPES.PICK_RESULT,
          payload: {
            requestId: pickId,
            ok: true,
            reactTarget: chainTarget,
            styleContext: testStyleContext,
            warnings: [],
          },
        }),
      );
      await settle(() =>
        panel.runtime.emitToPanel({
          type: FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT,
          payload: {
            pickId,
            viewportWidth: 1280,
            colorScheme: 'light',
            rootFontSizePx: 16,
            cssVariables: [],
            instanceCount: null,
            instanceCountTruncated: false,
            authored: [],
            computed: [],
            portalBoundaryIndexes: [],
            targetKeySet: ['i-one'],
          },
        }),
      );
      // Breadcrumb 두 번째 층 버튼 클릭 → layerRequestRef = 1 설정 (PICK_EXPIRED 역응답 방지)
      const originalSend = panel.runtime.sendMessage.bind(panel.runtime);
      const sendSpy = vi.spyOn(panel.runtime, 'sendMessage').mockImplementation((message) => {
        if (
          typeof message === 'object' &&
          message !== null &&
          (message as { type?: unknown }).type === FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_REQUEST
        ) {
          return Promise.resolve(undefined);
        }
        return originalSend(message);
      });
      try {
        await panel.click('Outer');
      } finally {
        sendSpy.mockRestore();
      }
      rememberPickedElement(document, {
        pickId,
        element: panel.one,
        location: recordedLocation,
      });
      await settle(() =>
        panel.runtime.emitToPanel({
          type: FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT,
          payload: {
            pickId,
            viewportWidth: 1280,
            colorScheme: 'light',
            rootFontSizePx: 16,
            cssVariables: [],
            instanceCount: null,
            instanceCountTruncated: false,
            authored: [],
            computed: [],
            portalBoundaryIndexes: [],
            targetKeySet: ['i-one'],
            reactTarget: { ...chainTarget, location: layerLoc },
          },
        }),
      );
    };

    // 위치 일치 → 고른 두 번째 요소(panel.one, 흰 배경) 기준 yellow = low('1.0')
    await emitLayerPick(layerLoc);
    await lastPatch(panel, { edits: { color: 'yellow' } });
    expect(shown()).toBe(low('1.0'));

    // 위치 불일치 → 첫 번째 요소(first, 검은 배경) 폴백 기준 yellow = 통과(null)
    await emitLayerPick(otherLoc);
    await lastPatch(panel, { edits: { color: 'yellow' } });
    expect(shown()).toBeNull();
  });

  it('마우스가 요소 위에 있으면 미루고 벗어나면 잰다 (AC-17)', async () => {
    const panel = await start();
    let isOver = true;
    const matches = panel.one.matches.bind(panel.one);
    vi.spyOn(panel.one, 'matches').mockImplementation((selector) =>
      selector.includes(':hover') ? isOver : matches(selector),
    );
    await panel.preview(YELLOW);
    expect(shown()).toBeNull();
    await settle(() => panel.one.dispatchEvent(new Event('pointerover', { bubbles: true })));
    expect(shown()).toBeNull();
    isOver = false;
    await settle(() => document.body.dispatchEvent(new Event('pointerover', { bubbles: true })));
    expect(shown()).toBe(low('1.0'));
  });

  it('패널을 접으면 사라지고 열면 다시 나타난다 (AC-18)', async () => {
    const panel = await start();
    await panel.preview(YELLOW);
    await panel.click('패널 접기');
    vi.mocked(measureContrast).mockClear();
    await settle(() => document.documentElement.classList.add('dark'));
    expect(shown()).toBeNull();
    expect(measureContrast).not.toHaveBeenCalled();
    await panel.click('CSSPicker 패널 열기');
    expect(shown()).toBe(low('1.0'));
  });

  it('메모를 입력하면 다시 재지 않고 값을 바꾸면 한 번 잰다 (AC-19)', async () => {
    const panel = await start();
    await update(panel, { edits: { color: 'yellow' } });
    vi.mocked(measureContrast).mockClear();
    for (const note of ['메', '메모', '메모 ', '메모 1', '메모 12']) {
      await update(panel, { note });
    }
    await panel.type('배');
    expect(measureContrast).not.toHaveBeenCalled();
    expect(shown()).toBe(low('1.0'));
    await update(panel, { edits: { color: '#777777' } });
    expect(measureContrast).toHaveBeenCalledTimes(1);
    expect(shown()).toBe(low('4.4'));
  });

  it('body 를 골라도 자기 표식 때문에 되풀이해 재지 않는다', async () => {
    const panel = await start();
    panel.one.removeAttribute('data-cp-mount');
    document.body.setAttribute('data-cp-mount', 'i-one');
    document.body.style.cssText = 'color: black; background-color: white';
    document.body.append('글자');
    vi.mocked(measureContrast).mockClear();
    await update(panel, { edits: { color: 'yellow' } });
    await settle(() => undefined);
    expect(shown()).toBe(low('1.0'));
    expect(measureContrast).toHaveBeenCalledTimes(1);
  });

  it('재기 전후의 화면이 같다 (AC-20)', async () => {
    const panel = await start();
    const before = panel.page.outerHTML;
    await panel.preview(YELLOW);
    expect(panel.one.style.getPropertyValue('color')).toBe('yellow');
    await panel.click('미리보기 취소');
    expect(panel.page.outerHTML).toBe(before);
  });
});

import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_VALUES } from '../lib/playground/catalog';
import type { PlaygroundSelection } from '../lib/playground/types';
import { cleanupDom, render, type RenderResult } from '../lib/testing/render';
import { PlaygroundPanel } from './PlaygroundPanel';

// INT-20261209-152451 — AC-2·AC-3·AC-4·AC-8·AC-9 Playground 패널.

const selection: PlaygroundSelection = {
  reactTarget: {
    fiberKey: 'unknown',
    location: { file: 'src/pages/user/Login.tsx', line: 10, column: 3, source: 'debugSource' },
    componentChain: [
      {
        name: 'Login',
        isUserCode: true,
        location: { file: 'src/pages/user/Login.tsx', line: 21, column: 5, source: 'debugSource' },
        definitionLocation: {
          file: 'src/pages/user/Login.tsx',
          line: 4,
          column: 1,
          source: 'debugSource',
        },
      },
      { name: 'App', isUserCode: true },
    ],
  },
  styleContext: { cssVariables: [{ name: '--primary-bg', value: '#4F46E5', scope: 'root' }] },
};

let mounted: RenderResult | null = null;
const originalFetch = globalThis.fetch;

const otherSelection: PlaygroundSelection = {
  ...selection,
  reactTarget: { ...selection.reactTarget, fiberKey: '__reactFiber$' },
};

afterEach(() => {
  mounted?.unmount();
  mounted = null;
  cleanupDom();
  vi.restoreAllMocks();
  (globalThis as { fetch?: unknown }).fetch = originalFetch;
  delete (navigator as { clipboard?: unknown }).clipboard;
});

const mountPanel = (
  options: {
    readonly selection?: PlaygroundSelection | null;
    readonly catalogComputed?: Readonly<Record<string, string>> | null;
  } = {},
): { readonly container: HTMLElement; readonly onNotice: ReturnType<typeof vi.fn> } => {
  const onNotice = vi.fn();
  const result = render(
    <PlaygroundPanel
      selection={options.selection === undefined ? selection : options.selection}
      activeChainIndex={0}
      catalogComputed={options.catalogComputed ?? null}
      onNotice={onNotice}
    />,
  );
  mounted = result;
  return { container: result.container, onNotice };
};

const labeled = (container: HTMLElement, label: string): HTMLElement | null =>
  container.querySelector<HTMLElement>(`[aria-label="${label}"]`);

const inputByLabel = (container: HTMLElement, label: string): HTMLInputElement => {
  const element = labeled(container, label);
  if (!(element instanceof HTMLInputElement)) {
    throw new Error(`input not found: ${label}`);
  }
  return element;
};

const textarea = (container: HTMLElement): HTMLTextAreaElement => {
  const element = labeled(container, '생성 프롬프트');
  if (!(element instanceof HTMLTextAreaElement)) {
    throw new Error('prompt textarea not found');
  }
  return element;
};

const buttonByText = (container: HTMLElement, text: string): HTMLButtonElement => {
  const button = Array.from(container.querySelectorAll('button')).find(
    (candidate) => candidate.textContent === text,
  );
  if (!(button instanceof HTMLButtonElement)) {
    throw new Error(`button not found: ${text}`);
  }
  return button;
};

const setNumber = (element: HTMLInputElement, value: string): void => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  act(() => {
    setter?.call(element, value);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

const pressedLabels = (container: HTMLElement): string[] =>
  Array.from(
    container.querySelectorAll('[role="group"][aria-label="프리셋"] button[aria-pressed="true"]'),
  ).map((button) => button.textContent ?? '');

describe('PlaygroundPanel', () => {
  it('exposes the four groups and every control by accessible name (AC-2)', () => {
    const { container } = mountPanel();

    expect(container.querySelector('[aria-label="Playground 패널"]')).not.toBeNull();
    for (const group of ['카드', '입력 필드', '버튼·링크', '미리보기 상태']) {
      expect(container.querySelector(`section[aria-label="${group}"]`)).not.toBeNull();
    }
    const presetGroup = container.querySelector('[role="group"][aria-label="프리셋"]');
    expect(presetGroup).not.toBeNull();
    expect(presetGroup?.querySelectorAll('button')).toHaveLength(5);

    for (const label of [
      '카드 최대 폭',
      '카드 패딩',
      '카드 모서리 반경',
      '필드 간격',
      '입력 높이',
      '입력 모서리 반경',
      '버튼 모서리 반경',
      '강조색 Hue',
      '링크 상단 여백',
    ]) {
      expect(inputByLabel(container, label).type).toBe('number');
      expect(labeled(container, `${label} 슬라이더`)?.tagName).toBe('INPUT');
    }
    for (const label of ['그림자', '라벨 방식', '링크 배치']) {
      expect(
        container.querySelector(`[role="group"][aria-label="${label} 선택지"]`),
      ).not.toBeNull();
    }
    for (const label of [
      '카드 테두리',
      '브랜드 헤더 표시',
      '버튼 전체 폭',
      'pwChanged=1 안내',
      '로그인 실패 메시지',
      '제출 중',
    ]) {
      expect(inputByLabel(container, label).type).toBe('checkbox');
    }
    expect(inputByLabel(container, '브랜드 헤더 제목').type).toBe('text');
    expect(inputByLabel(container, '브랜드 헤더 안내문').type).toBe('text');
    expect(textarea(container).readOnly).toBe(true);
  });

  it('shows the selected target and marks catalog fallbacks (AC-4)', () => {
    const { container } = mountPanel();
    const target = container.querySelector('[data-playground-target]')?.textContent ?? '';
    expect(target).toContain('Login');
    expect(target).toContain('src/pages/user/Login.tsx');
    expect(container.querySelectorAll('[data-fallback-key]').length).toBeGreaterThan(0);

    const prompt = textarea(container).value;
    expect(prompt.startsWith('src/pages/user/Login.tsx Login 화면의 시각 디자인을')).toBe(true);
    const fallbackCount = container.querySelectorAll('[data-fallback-key]').length;

    mounted?.unmount();
    mounted = null;
    const withComputed = mountPanel({ catalogComputed: { width: '430px' } });
    expect(withComputed.container.querySelectorAll('[data-fallback-key]').length).toBeLessThan(
      fallbackCount,
    );
  });

  it('renders defaults and a general prompt without a selection (AC-4·spec §7)', () => {
    const { container } = mountPanel({ selection: null });
    expect(container.querySelector('[data-playground-target]')?.textContent).toContain('미지정');
    expect(inputByLabel(container, '카드 최대 폭').value).toBe('430');
    expect(textarea(container).value.startsWith('대상 화면의 시각 디자인을')).toBe(true);
    expect(buttonByText(container, '현재 선택으로 지정').disabled).toBe(true);
  });

  it('applies presets and restores the derived initial values (AC-3)', () => {
    const catalogComputed = { width: '500px' };
    const { container } = mountPanel({ catalogComputed });
    expect(inputByLabel(container, '카드 최대 폭').value).toBe('500');
    expect(pressedLabels(container)).toEqual(['현재 (기본)']);

    act(() => buttonByText(container, 'Compact Admin').click());
    expect(inputByLabel(container, '카드 최대 폭').value).toBe('360');
    expect(inputByLabel(container, '카드 패딩').value).toBe('20');
    expect(inputByLabel(container, '강조색 Hue').value).toBe('210');
    expect(pressedLabels(container)).toContain('Compact Admin');
    expect(
      container
        .querySelector('[role="group"][aria-label="라벨 방식 선택지"]')
        ?.querySelector('button[aria-pressed="true"]')?.textContent,
    ).toBe('인라인 라벨(가로)');

    act(() => buttonByText(container, '현재 (기본)').click());
    expect(inputByLabel(container, '카드 최대 폭').value).toBe('500');
    expect(inputByLabel(container, '카드 패딩').value).toBe('38');
  });

  it('switches to a custom preset when a control is edited but not for preview toggles (FR-3)', () => {
    const { container } = mountPanel();
    expect(pressedLabels(container)).toEqual(['현재 (기본)']);

    setNumber(inputByLabel(container, '카드 최대 폭'), '640');
    expect(inputByLabel(container, '카드 최대 폭').value).toBe('640');
    expect(pressedLabels(container)).toEqual([]);

    act(() => buttonByText(container, 'Modern Minimal').click());
    expect(pressedLabels(container)).toEqual(['Modern Minimal']);
    act(() => inputByLabel(container, '제출 중').click());
    expect(pressedLabels(container)).toEqual(['Modern Minimal']);
  });

  it('assigns and clears a group target from the current selection (Q5=B)', () => {
    const { container } = mountPanel();
    const assign = labeled(container, '카드 대상 현재 선택으로 지정');
    expect(assign).not.toBeNull();
    act(() => assign?.click());
    expect(container.textContent).toContain('Login');
    expect(container.textContent).toContain('src/pages/user/Login.tsx');
    const clear = labeled(container, '카드 대상 지정 해제');
    act(() => clear?.click());
    expect(labeled(container, '카드 대상 현재 선택으로 지정')).not.toBeNull();
  });

  it('updates the prompt preview immediately when a control changes (AC-8)', () => {
    const { container } = mountPanel();
    expect(textarea(container).value).toContain('430px');
    setNumber(inputByLabel(container, '카드 최대 폭'), '620');
    expect(textarea(container).value).toContain('620px');
  });

  it('copies the preview via navigator.clipboard once and reports success (AC-8·AC-9)', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const fetchSpy = vi.fn();
    (globalThis as { fetch?: unknown }).fetch = fetchSpy;

    const { container, onNotice } = mountPanel();
    const prompt = textarea(container).value;
    await act(async () => {
      buttonByText(container, '프롬프트 복사').click();
      await Promise.resolve();
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith(prompt);
    expect(onNotice).toHaveBeenCalledWith('프롬프트를 클립보드에 복사했습니다.');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('selects the preview text and reports a manual-copy fallback when clipboard fails (AC-8)', async () => {
    const writeText = vi.fn(async () => Promise.reject(new Error('denied')));
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

    const { container, onNotice } = mountPanel();
    await act(async () => {
      buttonByText(container, '프롬프트 복사').click();
      await Promise.resolve();
    });

    const preview = textarea(container);
    expect(preview.selectionStart).toBe(0);
    expect(preview.selectionEnd).toBe(preview.value.length);
    expect(onNotice).toHaveBeenCalledWith(
      '클립보드 복사에 실패했습니다 — 미리보기 텍스트를 선택했습니다. 직접 복사(Cmd/Ctrl+C)하세요.',
    );
  });

  it('resets values when the catalog computed snapshot arrives', () => {
    const first = render(
      <PlaygroundPanel
        selection={selection}
        activeChainIndex={0}
        catalogComputed={null}
        onNotice={() => undefined}
      />,
    );
    mounted = first;
    expect(inputByLabel(first.container, '카드 최대 폭').value).toBe(
      String(DEFAULT_VALUES.card.widthPx),
    );

    first.rerender(
      <PlaygroundPanel
        selection={selection}
        activeChainIndex={0}
        catalogComputed={{ width: '520px' }}
        onNotice={() => undefined}
      />,
    );
    expect(inputByLabel(first.container, '카드 최대 폭').value).toBe('520');
  });

  it('applies the assigned field snapshot to values and clears its fallback badge', () => {
    const { container } = mountPanel({
      catalogComputed: { height: '44px', 'border-top-left-radius': '12px' },
    });
    expect(inputByLabel(container, '입력 모서리 반경').value).toBe(
      String(DEFAULT_VALUES.field.inputRadiusPx),
    );
    setNumber(inputByLabel(container, '입력 높이'), '60');
    expect(inputByLabel(container, '입력 높이').value).toBe('60');
    const fallbackCount = container.querySelectorAll('[data-fallback-key]').length;

    act(() => labeled(container, '입력 필드 대상 현재 선택으로 지정')?.click());

    expect(inputByLabel(container, '입력 높이').value).toBe('44');
    expect(inputByLabel(container, '입력 모서리 반경').value).toBe('12');
    expect(container.querySelectorAll('[data-fallback-key]').length).toBe(fallbackCount - 1);
  });

  it('re-derives the shared fallback when a group assignment is cleared', () => {
    const { container } = mountPanel({
      catalogComputed: { height: '44px', 'border-top-left-radius': '12px' },
    });
    act(() => labeled(container, '입력 필드 대상 현재 선택으로 지정')?.click());
    expect(inputByLabel(container, '입력 모서리 반경').value).toBe('12');
    const fallbackAfterAssign = container.querySelectorAll('[data-fallback-key]').length;

    act(() => labeled(container, '입력 필드 대상 지정 해제')?.click());

    expect(inputByLabel(container, '입력 모서리 반경').value).toBe(
      String(DEFAULT_VALUES.field.inputRadiusPx),
    );
    expect(inputByLabel(container, '입력 높이').value).toBe('44');
    expect(container.querySelectorAll('[data-fallback-key]').length).toBe(fallbackAfterAssign + 1);
  });

  it('keeps group assignments when the selection changes and re-derives other groups', () => {
    const { container } = mountPanel({
      catalogComputed: { height: '44px', 'border-top-left-radius': '12px', width: '400px' },
    });
    act(() => labeled(container, '입력 필드 대상 현재 선택으로 지정')?.click());
    expect(inputByLabel(container, '입력 높이').value).toBe('44');

    mounted?.rerender(
      <PlaygroundPanel
        selection={otherSelection}
        activeChainIndex={0}
        catalogComputed={{ height: '52px', 'border-top-left-radius': '18px', width: '600px' }}
        onNotice={() => undefined}
      />,
    );

    // 지정 그룹은 지정 시점 스냅샷 유지, 미지정 그룹은 새 선택 스냅샷 반영.
    expect(inputByLabel(container, '입력 높이').value).toBe('44');
    expect(inputByLabel(container, '입력 모서리 반경').value).toBe('12');
    expect(inputByLabel(container, '카드 최대 폭').value).toBe('600');
    expect(labeled(container, '입력 필드 대상 지정 해제')).not.toBeNull();
  });

  it('keeps the preset when the assigned snapshot matches the current values', () => {
    const { container } = mountPanel({ catalogComputed: { width: '430px' } });
    expect(pressedLabels(container)).toEqual(['현재 (기본)']);

    act(() => labeled(container, '카드 대상 현재 선택으로 지정')?.click());

    expect(inputByLabel(container, '카드 최대 폭').value).toBe(String(DEFAULT_VALUES.card.widthPx));
    expect(pressedLabels(container)).toEqual(['현재 (기본)']);
  });
});

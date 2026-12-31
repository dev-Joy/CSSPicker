import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ChromeAiOnboardingState } from '../lib/style-request/chrome-ai';
import { cleanupDom, render } from '../lib/testing/render';
import {
  CHROME_AI_INTERNALS_URL,
  CHROME_AI_MODEL_FLAG_URL,
  CHROME_AI_PROMPT_FLAG_URL,
  CHROME_AI_URLS_PAGE,
  ChromeAiStatusChip,
} from './ChromeAiStatusChip';

const makeState = (
  overrides: Partial<ChromeAiOnboardingState> = {},
): ChromeAiOnboardingState => ({
  availability: 'no-api',
  checked: true,
  progress: null,
  error: null,
  hidden: false,
  promptDismissed: false,
  prepare: vi.fn(async () => undefined),
  recheck: vi.fn(async () => undefined),
  setHidden: vi.fn(),
  dismissPromptPermanently: vi.fn(),
  ...overrides,
});

afterEach(() => {
  cleanupDom();
});

describe('ChromeAiStatusChip', () => {
  it('renders no-api chip, expands guide with two flag copy buttons and recheck', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    const chromeAi = makeState({ availability: 'no-api' });
    const { container } = render(<ChromeAiStatusChip chromeAi={chromeAi} />);

    const chip = container.querySelector('[data-chrome-ai-chip="no-api"]') as HTMLButtonElement;
    expect(chip).not.toBeNull();
    expect(chip.getAttribute('aria-expanded')).toBe('false');

    act(() => chip.click());
    expect(chip.getAttribute('aria-expanded')).toBe('true');
    expect(container.querySelector('[data-chrome-ai-guide="no-api"]')).not.toBeNull();

    await act(async () => {
      (container.querySelector('[data-chrome-ai-copy="prompt-flag"]') as HTMLButtonElement).click();
      await Promise.resolve();
    });
    expect(writeText).toHaveBeenCalledWith(CHROME_AI_PROMPT_FLAG_URL);

    await act(async () => {
      (container.querySelector('[data-chrome-ai-copy="model-flag"]') as HTMLButtonElement).click();
      await Promise.resolve();
    });
    expect(writeText).toHaveBeenCalledWith(CHROME_AI_MODEL_FLAG_URL);

    await act(async () => {
      (container.querySelector('[data-chrome-ai-recheck="true"]') as HTMLButtonElement).click();
      await Promise.resolve();
    });
    expect(chromeAi.recheck).toHaveBeenCalledTimes(1);
  });

  it('triggers prepare on downloadable and shows error if present', () => {
    const chromeAi = makeState({
      availability: 'downloadable',
      error: '디스크 공간 부족',
    });
    const { container } = render(<ChromeAiStatusChip chromeAi={chromeAi} />);
    act(() =>
      (container.querySelector('[data-chrome-ai-chip="downloadable"]') as HTMLButtonElement).click(),
    );

    expect(container.textContent).toContain('디스크 공간 부족');
    act(() =>
      (container.querySelector('[data-chrome-ai-prepare="true"]') as HTMLButtonElement).click(),
    );
    expect(chromeAi.prepare).toHaveBeenCalledTimes(1);
  });

  it('renders progressbar, recheck button, and error on downloading state', async () => {
    const chromeAi = makeState({
      availability: 'downloading',
      progress: 0.65,
      error: '다운로드 지연 발생',
    });
    const { container } = render(<ChromeAiStatusChip chromeAi={chromeAi} />);
    act(() =>
      (container.querySelector('[data-chrome-ai-chip="downloading"]') as HTMLButtonElement).click(),
    );

    const bar = container.querySelector('[role="progressbar"]') as HTMLElement;
    expect(bar).not.toBeNull();
    expect(bar.getAttribute('aria-valuenow')).toBe('65');

    const errorEl = container.querySelector('[data-chrome-ai-error="true"]');
    expect(errorEl?.textContent).toBe('다운로드 지연 발생');

    const recheckBtn = container.querySelector(
      '[data-chrome-ai-recheck="true"]',
    ) as HTMLButtonElement;
    expect(recheckBtn).not.toBeNull();
    await act(async () => {
      recheckBtn.click();
      await Promise.resolve();
    });
    expect(chromeAi.recheck).toHaveBeenCalledTimes(1);
  });

  it('renders hardware checklist, chrome-urls & internals copy, recheck, and error on unavailable state', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    const chromeAi = makeState({
      availability: 'unavailable',
      error: '이 기기에서는 Chrome 내장 AI를 실행할 수 없습니다.',
    });
    const { container } = render(<ChromeAiStatusChip chromeAi={chromeAi} />);
    act(() =>
      (container.querySelector('[data-chrome-ai-chip="unavailable"]') as HTMLButtonElement).click(),
    );

    expect(CHROME_AI_URLS_PAGE).toBe('chrome://chrome-urls');
    expect(container.textContent).toContain('22GB');
    expect(container.textContent).toContain('VRAM 4GB');
    expect(container.textContent).toContain('RAM 16GB');
    expect(container.textContent).toContain('CPU 4코어');
    expect(container.textContent).toContain(
      '내부 디버그 페이지 사용 설정 후 chrome://on-device-internals에서 모델 상태(Model Status)를 확인하세요',
    );
    expect(container.querySelector('[data-chrome-ai-error="true"]')?.textContent).toBe(
      '이 기기에서는 Chrome 내장 AI를 실행할 수 없습니다.',
    );

    await act(async () => {
      (container.querySelector('[data-chrome-ai-copy="chrome-urls"]') as HTMLButtonElement).click();
      await Promise.resolve();
    });
    expect(writeText).toHaveBeenCalledWith(CHROME_AI_URLS_PAGE);

    await act(async () => {
      (container.querySelector('[data-chrome-ai-copy="internals"]') as HTMLButtonElement).click();
      await Promise.resolve();
    });
    expect(writeText).toHaveBeenCalledWith(CHROME_AI_INTERNALS_URL);

    await act(async () => {
      (container.querySelector('[data-chrome-ai-recheck="true"]') as HTMLButtonElement).click();
      await Promise.resolve();
    });
    expect(chromeAi.recheck).toHaveBeenCalledTimes(1);
  });

  it('renders diagnostic guide with chrome-urls & internals copy and recheck on available state', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    const chromeAi = makeState({ availability: 'available' });
    const { container } = render(<ChromeAiStatusChip chromeAi={chromeAi} />);
    act(() =>
      (container.querySelector('[data-chrome-ai-chip="available"]') as HTMLButtonElement).click(),
    );

    expect(container.textContent).toContain(
      '내부 디버그 페이지 사용 설정 후 chrome://on-device-internals에서 모델 상태(Model Status)를 확인하세요',
    );

    await act(async () => {
      (container.querySelector('[data-chrome-ai-copy="chrome-urls"]') as HTMLButtonElement).click();
      await Promise.resolve();
    });
    expect(writeText).toHaveBeenCalledWith(CHROME_AI_URLS_PAGE);

    await act(async () => {
      (container.querySelector('[data-chrome-ai-copy="internals"]') as HTMLButtonElement).click();
      await Promise.resolve();
    });
    expect(writeText).toHaveBeenCalledWith(CHROME_AI_INTERNALS_URL);

    await act(async () => {
      (container.querySelector('[data-chrome-ai-recheck="true"]') as HTMLButtonElement).click();
      await Promise.resolve();
    });
    expect(chromeAi.recheck).toHaveBeenCalledTimes(1);
  });

  it('toggles hidden and unhide controls', () => {
    const chromeAi = makeState({ availability: 'available' });
    const { container, rerender } = render(<ChromeAiStatusChip chromeAi={chromeAi} />);
    act(() =>
      (container.querySelector('[data-chrome-ai-chip="available"]') as HTMLButtonElement).click(),
    );
    act(() =>
      (container.querySelector('[data-chrome-ai-hide="true"]') as HTMLButtonElement).click(),
    );
    expect(chromeAi.setHidden).toHaveBeenCalledWith(true);

    rerender(<ChromeAiStatusChip chromeAi={{ ...chromeAi, hidden: true }} />);
    expect(container.querySelector('[data-chrome-ai-chip]')).toBeNull();
    act(() =>
      (container.querySelector('[data-chrome-ai-unhide="true"]') as HTMLButtonElement).click(),
    );
    expect(chromeAi.setHidden).toHaveBeenCalledWith(false);
  });
});

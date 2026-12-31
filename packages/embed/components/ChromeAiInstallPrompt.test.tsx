import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TimerApi } from '../lib/messages/runtime';
import type { ChromeAiOnboardingState } from '../lib/style-request/chrome-ai';
import { cleanupDom, render } from '../lib/testing/render';
import {
  CHROME_AI_INTERNALS_URL,
  CHROME_AI_MODEL_FLAG_URL,
  CHROME_AI_PROMPT_FLAG_URL,
  CHROME_AI_URLS_PAGE,
} from './ChromeAiStatusChip';
import { ChromeAiInstallPrompt } from './ChromeAiInstallPrompt';

const makeState = (
  overrides: Partial<ChromeAiOnboardingState> = {},
): ChromeAiOnboardingState => ({
  availability: 'downloadable',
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

const createManualTimers = (): {
  readonly timers: TimerApi;
  readonly pendingCount: () => number;
  readonly fireAll: () => void;
} => {
  const pending = new Map<number, () => void>();
  let nextId = 1;
  return {
    timers: {
      setTimeout: (callback) => {
        const id = nextId++;
        pending.set(id, callback);
        return id;
      },
      clearTimeout: (handle) => {
        pending.delete(handle as number);
      },
    },
    pendingCount: () => pending.size,
    fireAll: () => {
      const callbacks = [...pending.values()];
      pending.clear();
      for (const callback of callbacks) {
        callback();
      }
    },
  };
};

afterEach(() => {
  cleanupDom();
});

describe('ChromeAiInstallPrompt', () => {
  it('renders nothing before initial check finishes or when downloadable/no-api is permanently dismissed', () => {
    const unchecked = render(
      <ChromeAiInstallPrompt chromeAi={makeState({ checked: false, availability: 'no-api' })} />,
    );
    expect(unchecked.container.querySelector('[data-chrome-ai-install-prompt]')).toBeNull();
    expect(unchecked.container.querySelector('[data-chrome-ai-status-badge]')).toBeNull();
    unchecked.unmount();

    const dismissed = render(
      <ChromeAiInstallPrompt
        chromeAi={makeState({ availability: 'downloadable', promptDismissed: true })}
      />,
    );
    expect(dismissed.container.querySelector('[data-chrome-ai-install-prompt]')).toBeNull();
    expect(dismissed.container.querySelector('[data-chrome-ai-status-badge]')).toBeNull();
    dismissed.unmount();
  });

  it('renders compact 1-line status badge with expandable diagnostic guide for available and unavailable', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    for (const [availability, label] of [
      ['available', 'Chrome AI 준비됨'],
      ['unavailable', 'Chrome AI 사용 불가'],
    ] as const) {
      const chromeAi = makeState({ availability, promptDismissed: true });
      const { container, unmount } = render(<ChromeAiInstallPrompt chromeAi={chromeAi} />);

      expect(container.querySelector('[data-chrome-ai-install-prompt]')).toBeNull();
      const badge = container.querySelector(
        `[data-chrome-ai-status-badge="${availability}"]`,
      ) as HTMLButtonElement;
      expect(badge).not.toBeNull();
      expect(badge.textContent).toContain(label);
      expect(badge.getAttribute('aria-expanded')).toBe('false');
      expect(container.querySelector('[data-chrome-ai-status-guide]')).toBeNull();

      act(() => {
        badge.click();
      });
      expect(badge.getAttribute('aria-expanded')).toBe('true');
      const guide = container.querySelector(`[data-chrome-ai-status-guide="${availability}"]`);
      expect(guide).not.toBeNull();
      expect(guide?.textContent).toContain(
        '내부 디버그 페이지 사용 설정 후 chrome://on-device-internals에서 모델 상태(Model Status)를 확인하세요',
      );

      await act(async () => {
        (
          container.querySelector('[data-chrome-ai-prompt-copy="chrome-urls"]') as HTMLButtonElement
        ).click();
        await Promise.resolve();
      });
      expect(writeText).toHaveBeenCalledWith(CHROME_AI_URLS_PAGE);

      await act(async () => {
        (
          container.querySelector('[data-chrome-ai-prompt-copy="internals"]') as HTMLButtonElement
        ).click();
        await Promise.resolve();
      });
      expect(writeText).toHaveBeenCalledWith(CHROME_AI_INTERNALS_URL);

      await act(async () => {
        (
          container.querySelector('[data-chrome-ai-prompt-recheck="true"]') as HTMLButtonElement
        ).click();
        await Promise.resolve();
      });
      expect(chromeAi.recheck).toHaveBeenCalledTimes(1);

      act(() => {
        badge.click();
      });
      expect(badge.getAttribute('aria-expanded')).toBe('false');
      expect(container.querySelector('[data-chrome-ai-status-guide]')).toBeNull();

      unmount();
    }
  });

  it('shows flag copy guide and recheck for no-api on Chrome desktop, and handles clipboard failure', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    const chromeAi = makeState({ availability: 'no-api' });
    const { container } = render(
      <ChromeAiInstallPrompt chromeAi={chromeAi} isChromeDesktop={true} />,
    );

    expect(container.querySelector('[data-chrome-ai-install-prompt="no-api"]')).not.toBeNull();
    await act(async () => {
      (
        container.querySelector('[data-chrome-ai-prompt-copy="prompt-flag"]') as HTMLButtonElement
      ).click();
      await Promise.resolve();
    });
    expect(writeText).toHaveBeenCalledWith(CHROME_AI_PROMPT_FLAG_URL);

    await act(async () => {
      (
        container.querySelector('[data-chrome-ai-prompt-copy="model-flag"]') as HTMLButtonElement
      ).click();
      await Promise.resolve();
    });
    expect(writeText).toHaveBeenCalledWith(CHROME_AI_MODEL_FLAG_URL);

    await act(async () => {
      (
        container.querySelector('[data-chrome-ai-prompt-recheck="true"]') as HTMLButtonElement
      ).click();
      await Promise.resolve();
    });
    expect(chromeAi.recheck).toHaveBeenCalledTimes(1);

    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: vi.fn(async () => {
          throw new Error('denied');
        }),
      },
      configurable: true,
    });
    await act(async () => {
      (
        container.querySelector('[data-chrome-ai-prompt-copy="prompt-flag"]') as HTMLButtonElement
      ).click();
      await Promise.resolve();
    });
    expect(container.querySelector('[role="status"]')?.textContent).toContain('클립보드 복사에 실패');
  });

  it('shows Chrome desktop guidance without chrome://flags copy UI on non-Chrome browsers', () => {
    const chromeAi = makeState({ availability: 'no-api' });
    const { container } = render(
      <ChromeAiInstallPrompt chromeAi={chromeAi} isChromeDesktop={false} />,
    );

    expect(container.querySelector('[data-chrome-ai-install-prompt="no-api"]')).not.toBeNull();
    expect(container.textContent).toContain('Chrome 데스크톱');
    expect(container.querySelector('[data-chrome-ai-prompt-copy]')).toBeNull();
  });

  it('supports 2-step dismissal: Later hides only session, Do not ask again calls permanent dismiss', () => {
    const chromeAi = makeState({ availability: 'downloadable' });
    const first = render(<ChromeAiInstallPrompt chromeAi={chromeAi} />);
    act(() => {
      (
        first.container.querySelector('[data-chrome-ai-prompt-later="true"]') as HTMLButtonElement
      ).click();
    });
    expect(first.container.querySelector('[data-chrome-ai-install-prompt]')).toBeNull();
    expect(chromeAi.dismissPromptPermanently).not.toHaveBeenCalled();
    expect(chromeAi.setHidden).not.toHaveBeenCalled();
    first.unmount();

    const second = render(<ChromeAiInstallPrompt chromeAi={chromeAi} />);
    expect(
      second.container.querySelector('[data-chrome-ai-install-prompt="downloadable"]'),
    ).not.toBeNull();
    act(() => {
      (
        second.container.querySelector(
          '[data-chrome-ai-prompt-dismiss="true"]',
        ) as HTMLButtonElement
      ).click();
    });
    expect(chromeAi.dismissPromptPermanently).toHaveBeenCalledTimes(1);
    expect(chromeAi.setHidden).not.toHaveBeenCalled();
  });

  it('keeps downloading progress visible and auto-closes after completion notice', () => {
    const manual = createManualTimers();
    const chromeAi = makeState({ availability: 'downloadable' });
    const { container, rerender } = render(
      <ChromeAiInstallPrompt chromeAi={chromeAi} autoCloseMs={2500} timers={manual.timers} />,
    );

    act(() => {
      (
        container.querySelector('[data-chrome-ai-prompt-prepare="true"]') as HTMLButtonElement
      ).click();
    });
    expect(chromeAi.prepare).toHaveBeenCalledTimes(1);

    rerender(
      <ChromeAiInstallPrompt
        chromeAi={{ ...chromeAi, availability: 'downloading', progress: 0.45 }}
        autoCloseMs={2500}
        timers={manual.timers}
      />,
    );
    const bar = container.querySelector('[role="progressbar"]') as HTMLElement;
    expect(bar).not.toBeNull();
    expect(bar.getAttribute('aria-valuemin')).toBe('0');
    expect(bar.getAttribute('aria-valuemax')).toBe('100');
    expect(bar.getAttribute('aria-valuenow')).toBe('45');
    expect(container.textContent).toContain('45%');

    rerender(
      <ChromeAiInstallPrompt
        chromeAi={{ ...chromeAi, availability: 'available', progress: null }}
        autoCloseMs={2500}
        timers={manual.timers}
      />,
    );
    expect(container.querySelector('[data-chrome-ai-prompt-completed="true"]')).not.toBeNull();
    expect(manual.pendingCount()).toBe(1);

    act(() => {
      manual.fireAll();
    });
    expect(container.querySelector('[data-chrome-ai-install-prompt]')).toBeNull();
    const readyBadge = container.querySelector('[data-chrome-ai-status-badge="available"]');
    expect(readyBadge).not.toBeNull();
    expect(readyBadge?.textContent).toContain('Chrome AI 준비됨');
  });

  it('clears auto-close timer on unmount or manual close during completion notice', () => {
    const manual = createManualTimers();
    const chromeAi = makeState({ availability: 'downloading', progress: 0.8 });
    const { container, rerender, unmount } = render(
      <ChromeAiInstallPrompt chromeAi={chromeAi} autoCloseMs={2500} timers={manual.timers} />,
    );

    rerender(
      <ChromeAiInstallPrompt
        chromeAi={{ ...chromeAi, availability: 'available', progress: null }}
        autoCloseMs={2500}
        timers={manual.timers}
      />,
    );
    expect(manual.pendingCount()).toBe(1);

    act(() => {
      (
        container.querySelector('[data-chrome-ai-prompt-later="true"]') as HTMLButtonElement
      ).click();
    });
    expect(manual.pendingCount()).toBe(0);
    unmount();
  });

  it('displays role="alert" error and allows retry or close when download fails', () => {
    const chromeAi = makeState({ availability: 'downloadable' });
    const { container, rerender } = render(<ChromeAiInstallPrompt chromeAi={chromeAi} />);

    act(() => {
      (
        container.querySelector('[data-chrome-ai-prompt-prepare="true"]') as HTMLButtonElement
      ).click();
    });

    rerender(
      <ChromeAiInstallPrompt
        chromeAi={{
          ...chromeAi,
          availability: 'downloadable',
          error: '네트워크 오류로 다운로드에 실패했습니다.',
        }}
      />,
    );
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      '네트워크 오류로 다운로드에 실패했습니다.',
    );
    expect(container.querySelector('[data-chrome-ai-prompt-prepare="true"]')).not.toBeNull();

    rerender(
      <ChromeAiInstallPrompt
        chromeAi={{
          ...chromeAi,
          availability: 'unavailable',
          error: '이 기기에서는 실행할 수 없습니다.',
        }}
      />,
    );
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      '이 기기에서는 실행할 수 없습니다.',
    );
    act(() => {
      (
        container.querySelector('[data-chrome-ai-prompt-later="true"]') as HTMLButtonElement
      ).click();
    });
    expect(container.querySelector('[data-chrome-ai-install-prompt]')).toBeNull();
  });
});

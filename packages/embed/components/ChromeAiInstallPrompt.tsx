import { useEffect, useRef, useState } from 'react';
import { defaultTimers, type TimerApi } from '../lib/messages/runtime';
import type { ChromeAiAvailability, ChromeAiOnboardingState } from '../lib/style-request/chrome-ai';
import { isChromeDesktopBrowser } from '../lib/style-request/chrome-browser';
import {
  CHROME_AI_INTERNALS_URL,
  CHROME_AI_MODEL_FLAG_URL,
  CHROME_AI_PROMPT_FLAG_URL,
  CHROME_AI_URLS_PAGE,
} from './ChromeAiStatusChip';
import { copyTextToClipboard } from './use-clipboard-copy';
import { Badge, Button } from './ui';

// INT-20261231-100534 FR-1~FR-9 — 접속 직후 InspectorPanel 상단 Chrome AI 자동 감지 · 설치 여부 프롬프트 배너 및 1줄 상태 배지.

export const DEFAULT_CHROME_AI_PROMPT_AUTO_CLOSE_MS = 2500;

const STATUS_GUIDE_ID = 'top-chrome-ai-status-guide';

export type ChromeAiInstallPromptProps = {
  readonly chromeAi: ChromeAiOnboardingState;
  /** 테스트 DI용 브라우저 감지 오버라이드. 미지정 시 isChromeDesktopBrowser() 사용. */
  readonly isChromeDesktop?: boolean;
  /** 완료 안내 후 자동 닫기 지연(ms). 기본값 2500. */
  readonly autoCloseMs?: number;
  /** 테스트 DI용 타이머 API. */
  readonly timers?: TimerApi;
};

const percentOf = (progress: number | null): number => {
  if (progress === null || !Number.isFinite(progress)) {
    return 0;
  }
  return Math.round(Math.min(1, Math.max(0, progress)) * 100);
};

export function ChromeAiInstallPrompt({
  chromeAi,
  isChromeDesktop,
  autoCloseMs = DEFAULT_CHROME_AI_PROMPT_AUTO_CLOSE_MS,
  timers = defaultTimers,
}: ChromeAiInstallPromptProps) {
  const {
    availability,
    checked,
    progress,
    error,
    promptDismissed,
    prepare,
    recheck,
    dismissPromptPermanently,
  } = chromeAi;

  const [sessionDismissed, setSessionDismissed] = useState(false);
  const [downloadAttempted, setDownloadAttempted] = useState(false);
  const [completedVisible, setCompletedVisible] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copyFailed, setCopyFailed] = useState(false);
  const prevAvailabilityRef = useRef<ChromeAiAvailability>(availability);

  useEffect(() => {
    const prev = prevAvailabilityRef.current;
    prevAvailabilityRef.current = availability;
    if (
      prev === 'downloading' &&
      availability === 'available' &&
      !promptDismissed &&
      !sessionDismissed
    ) {
      setCompletedVisible(true);
    } else if (availability !== 'available') {
      setCompletedVisible(false);
    }
    if (availability !== 'available' && availability !== 'unavailable') {
      setDetailsOpen(false);
    }
  }, [availability, promptDismissed, sessionDismissed]);

  useEffect(() => {
    if (!completedVisible) {
      return;
    }
    const handle = timers.setTimeout(() => {
      setCompletedVisible(false);
    }, autoCloseMs);
    return () => {
      timers.clearTimeout(handle);
    };
  }, [autoCloseMs, completedVisible, timers]);

  if (!checked) {
    return null;
  }

  const copyUrl = async (key: string, url: string): Promise<void> => {
    const ok = await copyTextToClipboard(url);
    if (ok) {
      setCopiedKey(key);
      setCopyFailed(false);
    } else {
      setCopiedKey(null);
      setCopyFailed(true);
    }
  };

  const promptAllowed = !promptDismissed && !sessionDismissed;
  const showCompleted = availability === 'available' && completedVisible && promptAllowed;
  const showUnavailableError =
    availability === 'unavailable' && downloadAttempted && error !== null && promptAllowed;

  if (
    (availability === 'available' && !showCompleted) ||
    (availability === 'unavailable' && !showUnavailableError)
  ) {
    const isAvailable = availability === 'available';
    return (
      <div className="space-y-1.5" data-chrome-ai-status-summary={availability}>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="none"
            data-chrome-ai-status-badge={availability}
            aria-expanded={detailsOpen}
            aria-controls={STATUS_GUIDE_ID}
            className="cursor-pointer p-0"
            onClick={() => setDetailsOpen((prev) => !prev)}
          >
            <Badge
              tone={isAvailable ? 'success' : 'warning'}
              size="sm"
              className="gap-1 font-medium"
            >
              <span>{isAvailable ? 'Chrome AI 준비됨' : 'Chrome AI 사용 불가'}</span>
              <span aria-hidden="true">{detailsOpen ? '▴' : '▾'}</span>
            </Badge>
          </Button>
        </div>

        {detailsOpen ? (
          <div
            id={STATUS_GUIDE_ID}
            data-chrome-ai-status-guide={availability}
            className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-700"
          >
            {isAvailable ? (
              <p className="font-medium text-slate-800">
                Chrome 내장 AI(Gemini Nano)가 온디바이스에서 무료로 실행 중입니다.
              </p>
            ) : (
              <>
                <p className="font-medium text-slate-800">
                  현재 기기 또는 Chrome 설정에서 내장 AI를 실행할 수 없습니다.
                </p>
                <ul className="list-disc space-y-0.5 pl-4 text-slate-600">
                  <li>디스크 여유 공간 22GB 이상</li>
                  <li>GPU VRAM 4GB 초과 또는 시스템 RAM 16GB 이상</li>
                  <li>CPU 4코어 이상</li>
                </ul>
              </>
            )}
            <p className="text-slate-600">
              내부 디버그 페이지 사용 설정 후 <code>{CHROME_AI_INTERNALS_URL}</code>에서 모델
              상태(Model Status)를 확인하세요
            </p>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <code className="text-[11px] text-slate-700 [overflow-wrap:anywhere]">
                  {CHROME_AI_URLS_PAGE}
                </code>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  data-chrome-ai-prompt-copy="chrome-urls"
                  onClick={() => void copyUrl('chrome-urls', CHROME_AI_URLS_PAGE)}
                >
                  {copiedKey === 'chrome-urls' ? '복사됨' : '주소 복사'}
                </Button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <code className="text-[11px] text-slate-700 [overflow-wrap:anywhere]">
                  {CHROME_AI_INTERNALS_URL}
                </code>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  data-chrome-ai-prompt-copy="internals"
                  onClick={() => void copyUrl('internals', CHROME_AI_INTERNALS_URL)}
                >
                  {copiedKey === 'internals' ? '복사됨' : '진단 주소 복사'}
                </Button>
              </div>
            </div>
            {copyFailed ? (
              <p className="text-amber-700" role="status">
                클립보드 복사에 실패했습니다. 위 주소를 직접 복사해 주세요.
              </p>
            ) : null}
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                variant="secondary"
                size="xs"
                data-chrome-ai-prompt-recheck="true"
                onClick={() => void recheck()}
              >
                다시 확인
              </Button>
            </div>
            {error === null ? null : (
              <p className="text-rose-700" role="alert" data-chrome-ai-prompt-error="true">
                {error}
              </p>
            )}
          </div>
        ) : null}
      </div>
    );
  }

  if (!promptAllowed) {
    return null;
  }

  const showDownloadable = availability === 'downloadable';
  const showNoApi = availability === 'no-api';
  const showDownloading = availability === 'downloading';

  if (
    !showDownloadable &&
    !showNoApi &&
    !showDownloading &&
    !showCompleted &&
    !showUnavailableError
  ) {
    return null;
  }

  const chromeDesktop = isChromeDesktop ?? isChromeDesktopBrowser();
  const percent = percentOf(progress);

  const handlePrepare = (): void => {
    setDownloadAttempted(true);
    void prepare();
  };

  const handleLater = (): void => {
    setCompletedVisible(false);
    setSessionDismissed(true);
  };

  const handleDismissPermanently = (): void => {
    setCompletedVisible(false);
    dismissPromptPermanently();
  };

  return (
    <section
      role="region"
      aria-label="Chrome 내장 AI 안내"
      data-chrome-ai-install-prompt={availability}
      className="space-y-2 rounded-md border border-sky-200 bg-sky-50/70 p-2.5 text-xs text-slate-700"
    >
      {showDownloadable ? (
        <>
          <p className="font-medium text-slate-900">
            Chrome 내장 AI(Gemini Nano)를 무료로 사용할 수 있어요.
          </p>
          <p className="text-slate-600">
            API 키 없이 온디바이스에서 스타일 요청을 바로 미리볼 수 있습니다. 지금 모델을
            다운로드할까요?
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              variant="primary"
              size="xs"
              data-chrome-ai-prompt-prepare="true"
              onClick={handlePrepare}
            >
              모델 다운로드
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="xs"
              data-chrome-ai-prompt-recheck="true"
              onClick={() => void recheck()}
            >
              다시 확인
            </Button>
          </div>
        </>
      ) : null}

      {showNoApi && chromeDesktop ? (
        <>
          <p className="font-medium text-slate-900">Chrome 내장 AI가 아직 켜져 있지 않아요.</p>
          <p className="text-slate-600">
            아래 플래그 2개를 켠 뒤 Chrome을 재시작하면 API 키 없이 온디바이스로 스타일 요청을
            미리볼 수 있습니다.
          </p>
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <code className="text-[11px] text-slate-700 [overflow-wrap:anywhere]">
                {CHROME_AI_PROMPT_FLAG_URL}
              </code>
              <Button
                type="button"
                variant="outline"
                size="xs"
                data-chrome-ai-prompt-copy="prompt-flag"
                onClick={() => void copyUrl('prompt-flag', CHROME_AI_PROMPT_FLAG_URL)}
              >
                {copiedKey === 'prompt-flag' ? '복사됨' : '주소 복사'}
              </Button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <code className="text-[11px] text-slate-700 [overflow-wrap:anywhere]">
                {CHROME_AI_MODEL_FLAG_URL}
              </code>
              <Button
                type="button"
                variant="outline"
                size="xs"
                data-chrome-ai-prompt-copy="model-flag"
                onClick={() => void copyUrl('model-flag', CHROME_AI_MODEL_FLAG_URL)}
              >
                {copiedKey === 'model-flag' ? '복사됨' : '주소 복사'}
              </Button>
            </div>
          </div>
          {copyFailed ? (
            <p className="text-amber-700" role="status">
              클립보드 복사에 실패했습니다. 위 주소를 직접 복사해 주세요.
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              variant="secondary"
              size="xs"
              data-chrome-ai-prompt-recheck="true"
              onClick={() => void recheck()}
            >
              다시 확인
            </Button>
          </div>
        </>
      ) : null}

      {showNoApi && !chromeDesktop ? (
        <>
          <p className="font-medium text-slate-900">
            Chrome 데스크톱 브라우저에서 내장 AI를 사용할 수 있어요.
          </p>
          <p className="text-slate-600">
            현재 브라우저에서는 Chrome 내장 AI(Gemini Nano)를 감지할 수 없습니다. Chrome
            데스크톱으로 접속하면 API 키 없이 온디바이스 미리보기를 이용할 수 있습니다.
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              variant="secondary"
              size="xs"
              data-chrome-ai-prompt-recheck="true"
              onClick={() => void recheck()}
            >
              다시 확인
            </Button>
          </div>
        </>
      ) : null}

      {showDownloading ? (
        <>
          <p className="font-medium text-slate-900">
            Chrome 내장 AI 모델을 다운로드하는 중입니다 ({percent}%)
          </p>
          <div
            role="progressbar"
            aria-label="Chrome AI 모델 다운로드 진행률"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="h-2 w-full overflow-hidden rounded bg-slate-200"
          >
            <div className="h-full bg-sky-600 transition-all" style={{ width: `${percent}%` }} />
          </div>
          <p className="text-slate-600">완료되면 안내 후 자동으로 닫힙니다.</p>
        </>
      ) : null}

      {showCompleted ? (
        <p
          className="font-medium text-emerald-800"
          role="status"
          data-chrome-ai-prompt-completed="true"
        >
          Chrome 내장 AI 준비가 완료되었습니다. 이제 스타일 요청을 바로 미리볼 수 있어요.
        </p>
      ) : null}

      {showUnavailableError ? (
        <p className="font-medium text-slate-900">Chrome 내장 AI 모델을 사용할 수 없습니다.</p>
      ) : null}

      {error === null ? null : (
        <p className="text-rose-700" role="alert" data-chrome-ai-prompt-error="true">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-sky-200/80 pt-1.5">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          data-chrome-ai-prompt-later="true"
          className="cursor-pointer text-slate-600 hover:text-slate-900"
          onClick={handleLater}
        >
          나중에
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          data-chrome-ai-prompt-dismiss="true"
          className="cursor-pointer text-slate-500 underline hover:text-slate-800"
          onClick={handleDismissPermanently}
        >
          다시 묻지 않기
        </Button>
      </div>
    </section>
  );
}

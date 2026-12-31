import { useState } from 'react';
import type { ChromeAiAvailability, ChromeAiOnboardingState } from '../lib/style-request/chrome-ai';
import { copyTextToClipboard } from './use-clipboard-copy';
import { Badge, Button, type BadgeTone } from './ui';

// INT-20261229-215442 FR-04 · D-05·D-06 — 스타일 요청 입력란 하단 소형 Chrome AI 온보딩 상태 칩 & 펼침 가이드.

export const CHROME_AI_PROMPT_FLAG_URL = 'chrome://flags/#prompt-api-for-gemini-nano';
export const CHROME_AI_MODEL_FLAG_URL = 'chrome://flags/#optimization-guide-on-device-model';
export const CHROME_AI_URLS_PAGE = 'chrome://chrome-urls';
export const CHROME_AI_INTERNALS_URL = 'chrome://on-device-internals';

const GUIDE_ID = 'edit-chrome-ai-guide';

export type ChromeAiStatusChipProps = {
  readonly chromeAi: ChromeAiOnboardingState;
};

const CHIP_META: Readonly<
  Record<ChromeAiAvailability, { readonly tone: BadgeTone; readonly label: string }>
> = {
  'no-api': { tone: 'muted', label: 'Chrome AI 미감지' },
  downloadable: { tone: 'info', label: 'Chrome AI 다운로드 필요' },
  downloading: { tone: 'sky', label: 'Chrome AI 다운로드 중' },
  unavailable: { tone: 'warning', label: 'Chrome AI 사용 불가' },
  available: { tone: 'success', label: 'Chrome AI 준비됨' },
};

const percentOf = (progress: number | null): number => {
  if (progress === null || !Number.isFinite(progress)) {
    return 0;
  }
  return Math.round(Math.min(1, Math.max(0, progress)) * 100);
};

export function ChromeAiStatusChip({ chromeAi }: ChromeAiStatusChipProps) {
  const [open, setOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copyFailed, setCopyFailed] = useState(false);

  const { availability, progress, error, hidden, prepare, recheck, setHidden } = chromeAi;
  const percent = percentOf(progress);

  if (hidden) {
    return (
      <div className="flex items-center">
        <Button
          type="button"
          variant="ghost"
          size="none"
          data-chrome-ai-unhide="true"
          className="cursor-pointer text-[11px] text-slate-500 underline hover:text-slate-700"
          onClick={() => setHidden(false)}
        >
          Chrome AI 안내 보기
        </Button>
      </div>
    );
  }

  const meta = CHIP_META[availability];
  const chipLabel = availability === 'downloading' ? `${meta.label} (${percent}%)` : meta.label;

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

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          type="button"
          variant="ghost"
          size="none"
          data-chrome-ai-chip={availability}
          aria-expanded={open}
          aria-controls={GUIDE_ID}
          className="cursor-pointer p-0"
          onClick={() => setOpen((prev) => !prev)}
        >
          <Badge tone={meta.tone} size="sm" className="gap-1 font-medium">
            <span>{chipLabel}</span>
            <span aria-hidden="true">{open ? '▴' : '▾'}</span>
          </Badge>
        </Button>
      </div>

      {open ? (
        <div
          id={GUIDE_ID}
          data-chrome-ai-guide={availability}
          className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-700"
        >
          {availability === 'no-api' ? (
            <>
              <p className="font-medium text-slate-800">
                Chrome 데스크톱에서 내장 AI 플래그 2개를 켜고 브라우저를 재시작하세요.
              </p>
              <p className="text-slate-600">
                브라우저 보안 정책상 <code>chrome://</code> 주소는 직접 열 수 없으므로 아래 주소를
                복사해 새 탭 주소창에 붙여 넣어 주세요.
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
                    data-chrome-ai-copy="prompt-flag"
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
                    data-chrome-ai-copy="model-flag"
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
                  data-chrome-ai-recheck="true"
                  onClick={() => void recheck()}
                >
                  다시 확인
                </Button>
              </div>
            </>
          ) : null}

          {availability === 'downloadable' ? (
            <>
              <p className="font-medium text-slate-800">
                API 키 없이 온디바이스 Gemini Nano 모델로 스타일 요청을 바로 미리볼 수 있어요.
              </p>
              <p className="text-slate-600">
                최초 1회 버튼을 눌러 모델을 다운로드하면 이후 입력이 멈출 때 자동으로 미리보기합니다.
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  variant="primary"
                  size="xs"
                  data-chrome-ai-prepare="true"
                  onClick={() => void prepare()}
                >
                  모델 다운로드
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="xs"
                  data-chrome-ai-recheck="true"
                  onClick={() => void recheck()}
                >
                  다시 확인
                </Button>
              </div>
            </>
          ) : null}

          {availability === 'downloading' ? (
            <>
              <p className="font-medium text-slate-800">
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
                <div
                  className="h-full bg-sky-600 transition-all"
                  style={{ width: `${percent}%` }}
                />
              </div>
              <p className="text-slate-600">완료되면 자동으로 준비됨 상태로 전환됩니다.</p>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  variant="secondary"
                  size="xs"
                  data-chrome-ai-recheck="true"
                  onClick={() => void recheck()}
                >
                  다시 확인
                </Button>
              </div>
            </>
          ) : null}

          {availability === 'unavailable' ? (
            <>
              <p className="font-medium text-slate-800">
                현재 기기 또는 Chrome 설정에서 내장 AI를 실행할 수 없습니다.
              </p>
              <ul className="list-disc space-y-0.5 pl-4 text-slate-600">
                <li>디스크 여유 공간 22GB 이상</li>
                <li>GPU VRAM 4GB 초과 또는 시스템 RAM 16GB 이상</li>
                <li>CPU 4코어 이상</li>
              </ul>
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
                    data-chrome-ai-copy="chrome-urls"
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
                    data-chrome-ai-copy="internals"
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
                  data-chrome-ai-recheck="true"
                  onClick={() => void recheck()}
                >
                  다시 확인
                </Button>
              </div>
            </>
          ) : null}

          {availability === 'available' ? (
            <>
              <p className="font-medium text-slate-800">
                Chrome 내장 AI(Gemini Nano)가 온디바이스에서 무료로 실행 중입니다.
              </p>
              <p className="text-slate-600">
                자연어 요청을 입력하고 멈추거나 Enter를 누르면 API 키 없이 바로 미리보기합니다.
              </p>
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
                    data-chrome-ai-copy="chrome-urls"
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
                    data-chrome-ai-copy="internals"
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
                  data-chrome-ai-recheck="true"
                  onClick={() => void recheck()}
                >
                  다시 확인
                </Button>
              </div>
            </>
          ) : null}

          {error === null ? null : (
            <p className="text-rose-700" role="alert" data-chrome-ai-error="true">
              {error}
            </p>
          )}

          <div className="border-t border-slate-200 pt-1.5">
            <Button
              type="button"
              variant="ghost"
              size="none"
              data-chrome-ai-hide="true"
              className="cursor-pointer text-[11px] text-slate-500 underline hover:text-slate-700"
              onClick={() => {
                setOpen(false);
                setHidden(true);
              }}
            >
              이 브라우저에서 숨김
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

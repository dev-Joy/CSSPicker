import type { RefObject } from 'react';

// INT-20261210-222226 — FR-8 클립보드 복사 공용 훅(EditPromptPreview · ChromeAiStatusChip 사용).

export type UseClipboardCopyOptions = {
  readonly text: string;
  readonly previewRef: RefObject<HTMLTextAreaElement | null>;
  readonly onNotice: (message: string) => void;
};

const SUCCESS_NOTICE = '프롬프트를 클립보드에 복사했습니다.';
const FAILURE_NOTICE =
  '클립보드 복사에 실패했습니다 — 미리보기 텍스트를 선택했습니다. 직접 복사(Cmd/Ctrl+C)하세요.';

export const copyTextToClipboard = async (text: string): Promise<boolean> => {
  try {
    if (typeof navigator === 'undefined' || navigator.clipboard?.writeText === undefined) {
      return false;
    }
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
};

export const useClipboardCopy = ({
  text,
  previewRef,
  onNotice,
}: UseClipboardCopyOptions): (() => Promise<void>) => {
  return async (): Promise<void> => {
    if (await copyTextToClipboard(text)) {
      onNotice(SUCCESS_NOTICE);
      return;
    }
    const preview = previewRef.current;
    if (preview !== null) {
      preview.focus();
      preview.select();
    }
    onNotice(FAILURE_NOTICE);
  };
};

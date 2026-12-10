import type { RefObject } from 'react';

// INT-20261210-222226 — FR-8 클립보드 복사 공용 훅(PlaygroundPanel·EditPromptPreview 공유).
// 성공/실패 문구와 실패 시 미리보기 textarea 선택 폴백은 기존 PlaygroundPanel 동작과 등가다.

export type UseClipboardCopyOptions = {
  readonly text: string;
  readonly previewRef: RefObject<HTMLTextAreaElement | null>;
  readonly onNotice: (message: string) => void;
};

const SUCCESS_NOTICE = '프롬프트를 클립보드에 복사했습니다.';
const FAILURE_NOTICE =
  '클립보드 복사에 실패했습니다 — 미리보기 텍스트를 선택했습니다. 직접 복사(Cmd/Ctrl+C)하세요.';

export const useClipboardCopy = ({
  text,
  previewRef,
  onNotice,
}: UseClipboardCopyOptions): (() => Promise<void>) => {
  return async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
      onNotice(SUCCESS_NOTICE);
    } catch {
      const preview = previewRef.current;
      if (preview !== null) {
        preview.focus();
        preview.select();
      }
      onNotice(FAILURE_NOTICE);
    }
  };
};

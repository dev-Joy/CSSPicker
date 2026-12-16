import { useRef, useState } from 'react';
import { useClipboardCopy } from './use-clipboard-copy';
import { Button, Textarea } from './ui';

// INT-20261210-222226 — FR-7 생성 프롬프트 미리보기(읽기 전용 textarea + 복사 버튼).
// 노출 컨트롤이 0건(빈 문자열)이면 블록 자체를 렌더하지 않는다(spec §7).

export type EditPromptPreviewProps = {
  readonly value: string;
  readonly onNotice?: (message: string) => void;
};

export function EditPromptPreview({ value, onNotice }: EditPromptPreviewProps) {
  const previewRef = useRef<HTMLTextAreaElement | null>(null);
  const [notice, setNotice] = useState('');
  const handleCopy = useClipboardCopy({
    text: value,
    previewRef,
    onNotice: onNotice ?? setNotice,
  });

  if (value === '') {
    return null;
  }

  return (
    <section
      aria-label="생성 프롬프트 미리보기"
      className="space-y-1 border-t border-slate-200 pt-2"
    >
      <h3 className="text-[11px] font-semibold text-slate-600">생성된 프롬프트</h3>
      <Textarea
        ref={previewRef}
        aria-label="생성 프롬프트"
        readOnly
        rows={14}
        value={value}
        size="sm"
        mono
      />
      <Button variant="primary" size="sm" onClick={() => void handleCopy()}>
        프롬프트 복사
      </Button>
      {onNotice === undefined ? (
        <p role="status" data-copy-notice="true" className="text-[11px] text-slate-500">
          {notice}
        </p>
      ) : null}
    </section>
  );
}

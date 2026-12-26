import { STYLE_REFERENCE_GROUPS, type StyleReferenceGroup } from '@csspicker/shared';
import type { StyleReferenceController } from '../lib/style-copy/use-style-reference';
import { Button } from './ui';

// INT-20261225-011037 — 다른 요소 스타일 가져오기: 시작·취소, 묶음 선택, 안내.

const GROUP_LABELS: Readonly<Record<StyleReferenceGroup, string>> = {
  color: '색',
  text: '글자',
  spacing: '여백',
  border: '테두리·모서리·그림자',
};

export function StyleReferencePicker({ view }: { readonly view: StyleReferenceController }) {
  const { picking, enabled } = view;
  return (
    <div className="space-y-1.5 text-xs text-slate-600" data-style-reference="">
      <Button
        size="xs"
        onClick={picking ? view.reset : enabled === null ? view.start : view.cancel}
      >
        {picking ? '고르기 취소' : enabled === null ? '다른 요소 스타일 가져오기' : '가져오기 취소'}
      </Button>
      {enabled === null ? null : (
        <div role="group" aria-label="가져올 묶음" className="flex flex-wrap items-center gap-2.5">
          {STYLE_REFERENCE_GROUPS.map((group) => (
            <label key={group} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={enabled.includes(group)}
                onChange={() => view.toggleGroup(group)}
              />
              <span>{GROUP_LABELS[group]}</span>
            </label>
          ))}
        </div>
      )}
      <div role="status">
        {view.messages.map((message) => (
          <p key={message}>{message}</p>
        ))}
      </div>
    </div>
  );
}

import type { ReactNode } from 'react';
import { Badge, Button, Panel } from './ui';

// INT-20261206-185956 — 편집 패널 "고급 옵션 (CSS 속성 편집)" 디스클로저(순수 표현 컴포넌트).
// 접힘은 언마운트가 아닌 hidden 속성으로 처리해 하위 컴포넌트 내부 state(HoverPinToggle 모드·
// Raw CSS 오류 alert 등)를 보존한다. hidden 요소에는 display 유틸을 두지 않는다(Tailwind preflight
// `[hidden]` 규칙보다 유틸이 우선하면 접힘이 깨짐) — 레이아웃 클래스는 내부 래퍼에 둔다.
// 키보드 조작은 네이티브 button(Enter/Space)에 맡긴다.

const CONTENT_ID = 'advanced-css-options';

export type AdvancedOptionsProps = {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly badges: readonly string[];
  readonly children: ReactNode;
};

export function AdvancedOptions({ open, onOpenChange, badges, children }: AdvancedOptionsProps) {
  return (
    <Panel padding="none">
      <Button
        variant="ghost"
        size="none"
        aria-expanded={open}
        aria-controls={CONTENT_ID}
        data-advanced-toggle="true"
        onClick={() => onOpenChange(!open)}
        className="flex w-full flex-wrap items-center gap-1.5 min-h-[32px] px-2.5 py-1.5 text-left text-[13px] font-semibold"
      >
        <span aria-hidden="true">{open ? '▾' : '▸'}</span>
        <span>고급 옵션 (CSS 속성 편집)</span>
        {badges.map((badge) => (
          <Badge key={badge} tone="neutral" data-advanced-badge="true" className="font-normal">
            {badge}
          </Badge>
        ))}
      </Button>
      <div id={CONTENT_ID} hidden={!open} data-advanced-content="true">
        <div className="space-y-2.5 border-t border-slate-200 p-2.5">{children}</div>
      </div>
    </Panel>
  );
}

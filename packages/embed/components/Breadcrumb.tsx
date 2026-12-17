import { formatSourceLocation, type ComponentNode } from '@csspicker/shared';
import { Badge, Button, cn } from './ui';

// FR-03 — ① `componentChain`(leaf → user → ancestor)을 조상 → leaf 순으로 역순 렌더.
// isUserCode 로 사용자/라이브러리를 색 구분하고, Portal 경계에는 배지를 둔다.
// location 이 없는 층은 선택 불가(툴팁으로 사유 안내).

export type BreadcrumbProps = {
  readonly chain: readonly ComponentNode[];
  readonly portalBoundaryIndexes?: readonly number[];
  readonly activeIndex?: number | null;
  readonly onSelect: (index: number) => void;
};

export function Breadcrumb({
  chain,
  portalBoundaryIndexes = [],
  activeIndex = null,
  onSelect,
}: BreadcrumbProps) {
  if (chain.length === 0) {
    return <p className="text-[13px] text-slate-400">컴포넌트 체인을 찾지 못했습니다.</p>;
  }
  const items = chain.map((node, index) => ({ node, index })).reverse();

  return (
    <nav aria-label="컴포넌트 체인" className="flex flex-wrap items-center gap-1.5 text-[13px]">
      {items.map(({ node, index }, position) => {
        const location = node.location;
        const selectable = location !== undefined;
        const isPortal = portalBoundaryIndexes.includes(index);
        const title =
          location === undefined
            ? '소스 위치가 없어 이 층은 선택할 수 없습니다'
            : formatSourceLocation(location);
        return (
          <span key={`${index}-${node.name}`} className="flex items-center gap-1.5" title={title}>
            {position > 0 ? (
              <span className="text-slate-400" aria-hidden="true">
                ›
              </span>
            ) : null}
            <Button
              variant={node.isUserCode ? 'sky-soft' : 'secondary'}
              size="xs"
              disabled={!selectable}
              title={title}
              aria-current={activeIndex === index ? 'true' : undefined}
              onClick={() => onSelect(index)}
              className={cn(
                selectable && 'hover:underline',
                activeIndex === index && 'ring-1 ring-sky-500',
              )}
            >
              {node.name}
            </Button>
            {isPortal ? (
              <Badge tone="accent" className="font-medium">
                Portal
              </Badge>
            ) : null}
          </span>
        );
      })}
    </nav>
  );
}

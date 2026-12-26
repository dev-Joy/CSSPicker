import type { LayoutIntent } from '../lib/layout/layout-intent';
import { LAYOUT_BLOCKED_HINT } from '../lib/layout/resolve-layout';
import { Button, Input } from './ui';

// INT-20261225-011031 FR-2 — 배치 컨트롤. 누르면 문장 요청과 같은 임시 미리보기에 더해진다.

export type LayoutControlsProps = {
  /** 기본 상태가 아닌 항목을 편집 중이다. */
  readonly blocked: boolean;
  readonly onApply: (...intents: LayoutIntent[]) => void;
  /** 저장한 부모 변경이 있을 때만 준다. */
  readonly onReset?: () => void;
};

const SIDES = ['start', 'center', 'end'] as const;
const COLUMN_NAMES = ['왼쪽', '가운데', '오른쪽'];
const ROW_NAMES = ['위', '가운데', '아래'];
const GAPS = [
  ['요소 사이 간격', 'both'],
  ['가로 간격', 'horizontal'],
  ['세로 간격', 'vertical'],
] as const;

export function LayoutControls({ blocked, onApply, onReset }: LayoutControlsProps) {
  const numberField = (
    label: string,
    range: { readonly min: number; readonly max?: number },
    intentOf: (value: number) => LayoutIntent,
  ) => (
    <label key={label} className="flex items-center gap-1.5">
      <span>{label}</span>
      <Input
        type="number"
        size="xs"
        aria-label={label}
        {...range}
        onChange={({ currentTarget: { value } }) => {
          // 범위를 벗어난 값도 넘겨 앞 값이 적용된 채 남지 않고 실패로 보이게 한다.
          if (value !== '') {
            onApply(intentOf(Number(value)));
          }
        }}
        className="w-16"
      />
    </label>
  );

  return (
    <div role="group" aria-label="배치" className="space-y-2 text-xs text-slate-600">
      <h3 className="text-[13px] font-semibold text-slate-700">배치</h3>
      {blocked ? (
        <p>{LAYOUT_BLOCKED_HINT}</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['row', 'column'] as const).map((value) => {
              const source = value === 'row' ? '가로' : '세로';
              return (
                <Button
                  key={value}
                  size="xs"
                  onClick={() => onApply({ kind: 'direction', value, source })}
                >
                  {source}
                </Button>
              );
            })}
            {numberField('한 줄 개수', { min: 1, max: 24 }, (count) => ({
              kind: 'columns',
              count,
              source: `한 줄 개수 ${count}`,
            }))}
          </div>
          <div role="group" aria-label="정렬" className="space-y-1">
            {SIDES.map((vertical, row) => (
              <div key={vertical} className="flex gap-1">
                {SIDES.map((horizontal, column) => {
                  const source = [...new Set([COLUMN_NAMES[column], ROW_NAMES[row]])].join(' ');
                  return (
                    <Button
                      key={horizontal}
                      size="xs"
                      aria-label={source}
                      onClick={() =>
                        onApply(
                          { kind: 'align', axis: 'horizontal', value: horizontal, source },
                          { kind: 'align', axis: 'vertical', value: vertical, source },
                        )
                      }
                    >
                      {'↖↑↗←•→↙↓↘'[row * 3 + column]}
                    </Button>
                  );
                })}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {GAPS.map(([label, axis]) =>
              numberField(label, { min: 0 }, (value) => ({
                kind: 'gap',
                axis,
                value: `${value}px`,
                source: `${label} ${value}px`,
              })),
            )}
          </div>
          {onReset === undefined ? null : (
            <Button size="xs" onClick={onReset}>
              처음 값으로
            </Button>
          )}
        </>
      )}
    </div>
  );
}

import { useId, type ReactNode } from 'react';
import type { LayoutIntent } from '../lib/layout/layout-intent';
import { LAYOUT_BLOCKED_HINT } from '../lib/layout/resolve-layout';
import type { LayoutState } from '../lib/messages/types';
import { Button, Input, ToggleButton } from './ui';

// INT-20261225-011031 FR-2 — 배치 컨트롤. 누르면 문장 요청과 같은 임시 미리보기에 더해진다.

export type LayoutControlsProps = {
  /** 기본 상태가 아닌 항목을 편집 중이다. */
  readonly blocked: boolean;
  /** 아직 읽지 못했으면 null. 그때는 모두 누를 수 있고, 누르면 이유를 알린다. */
  readonly state?: LayoutState | null;
  readonly onApply: (...intents: LayoutIntent[]) => void;
  /** 저장한 부모 변경이 있을 때만 준다. */
  readonly onReset?: () => void;
};

const SIDES = ['start', 'center', 'end'] as const;
const CONTROL_NAMES: Readonly<Record<string, string>> = {
  wrap: '다음 줄로',
  left: '이것만 왼쪽',
  right: '오른쪽',
  top: '위',
  bottom: '아래',
  center: '가운데',
  fill: '채우기',
  span: '칸 수',
};
const COLUMN_NAMES = ['왼쪽', '가운데', '오른쪽'];
const ROW_NAMES = ['위', '가운데', '아래'];
const GAPS = [
  ['요소 사이 간격', 'both'],
  ['가로 간격', 'horizontal'],
  ['세로 간격', 'vertical'],
] as const;

/** INT-20261225-011033 FR-12 — 선택 요소 하나만 옮기는 버튼. */
const PUSHES = [
  ['left', '왼쪽', '←'],
  ['right', '오른쪽', '→'],
  ['top', '위', '↑'],
  ['bottom', '아래', '↓'],
  ['center', '가운데', '•'],
] as const;

export function LayoutControls({ blocked, state = null, onApply, onReset }: LayoutControlsProps) {
  const id = useId();
  const reasons = [
    ...new Set(Object.values(state?.blocked ?? {}).filter((reason) => reason !== undefined)),
  ];
  /** `disabled` 는 포커스를 받지 못해 이유를 읽을 수 없으므로 aria-disabled 를 쓴다. */
  const availabilityOf = (name: string) => {
    const reason = state?.blocked[name];
    return reason === undefined
      ? {}
      : {
          'aria-disabled': true,
          'aria-describedby': `${id}-${reasons.indexOf(reason)}`,
          className: 'aria-disabled:opacity-40',
        };
  };
  const pressOf = (name: string, intent: LayoutIntent) => () => {
    if (state?.blocked[name] === undefined) {
      onApply(intent);
    }
  };
  const selfButton = (name: string, intent: LayoutIntent, label: string, text: ReactNode) => (
    <Button
      key={name}
      size="xs"
      aria-label={label}
      {...availabilityOf(name)}
      onClick={pressOf(name, intent)}
    >
      {text}
    </Button>
  );
  const isWrapped = state?.isWrapped === true;
  const numberField = (
    label: string,
    range: { readonly min: number; readonly max?: number },
    intentOf: (value: number) => LayoutIntent,
    name = '',
  ) => (
    <label key={label} className="flex items-center gap-1.5">
      <span>{label}</span>
      <Input
        type="number"
        size="xs"
        aria-label={label}
        {...range}
        {...availabilityOf(name)}
        readOnly={state?.blocked[name] !== undefined}
        onChange={({ currentTarget: { value } }) => {
          // 범위를 벗어난 값도 넘겨 앞 값이 적용된 채 남지 않고 실패로 보이게 한다.
          if (value !== '') {
            onApply(intentOf(Number(value)));
          }
        }}
        className="w-16 aria-disabled:opacity-40"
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
            <ToggleButton
              size="xs"
              pressed={isWrapped}
              {...availabilityOf('wrap')}
              onClick={pressOf('wrap', {
                kind: 'wrap',
                value: isWrapped ? 'nowrap' : 'wrap',
                source: isWrapped ? '넘쳐도 한 줄로' : '넘치면 다음 줄로',
              })}
            >
              넘치면 다음 줄로
            </ToggleButton>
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
          <div role="group" aria-label="이 요소만" className="flex flex-wrap items-center gap-1.5">
            <span>이 요소만</span>
            {PUSHES.map(([to, label, icon]) =>
              selfButton(
                to,
                { kind: 'self-place', to, source: `이것만 ${label}` },
                `이것만 ${label}`,
                icon,
              ),
            )}
            {selfButton(
              'fill',
              { kind: 'fill', source: '남는 공간 채우기' },
              '남는 공간 채우기',
              '남는 공간 채우기',
            )}
            {numberField(
              '차지할 칸 수',
              { min: 1, max: 24 },
              (count) => ({ kind: 'span', count, source: `차지할 칸 수 ${count}` }),
              'span',
            )}
          </div>
          {reasons.map((reason, index) => (
            <p key={reason} id={`${id}-${index}`} data-layout-reason="">
              {Object.keys(state?.blocked ?? {})
                .filter((name) => state?.blocked[name] === reason)
                .map((name) => CONTROL_NAMES[name] ?? name)
                .join('·')}
              : {reason}
            </p>
          ))}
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

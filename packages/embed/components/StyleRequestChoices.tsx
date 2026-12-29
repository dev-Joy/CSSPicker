import { Fragment } from 'react';
import type { LayoutAnswers, LayoutChoice } from '../lib/layout/layout-intent';
import {
  DISMISS_OPTION,
  LEVEL_VALUES,
  type OpenStyleChoice,
  type StyleChoicePick,
} from '../lib/style-request/style-choice';
import { Button, ToggleButton } from './ui';

// INT-20261225-011031 FR-3·FR-8 — 추측하지 않고 물어보는 버튼.

const INSIDE: readonly [string, LayoutAnswers] = ['이 요소 안쪽', { target: 'self' }];

const OPTIONS: Readonly<Record<LayoutChoice, readonly (readonly [string, LayoutAnswers])[]>> = {
  target: [['함께 있는 요소들(부모)', { target: 'parent' }], INSIDE],
  inside: [INSIDE],
  axis: [
    ['가로 가운데', { axis: 'horizontal' }],
    ['세로 가운데', { axis: 'vertical' }],
    ['둘 다', { axis: 'both' }],
  ],
};

export type StyleRequestChoicesProps = {
  readonly choices: readonly LayoutChoice[];
  readonly onChoose: (answer: LayoutAnswers) => void;
};

export function StyleRequestChoices({ choices, onChoose }: StyleRequestChoicesProps) {
  return (
    <div
      role="group"
      aria-label="바꿀 방법 고르기"
      data-style-request-choice=""
      className="flex flex-wrap items-center gap-1.5"
    >
      {choices.flatMap((choice) =>
        OPTIONS[choice].map(([label, answer]) => (
          <Button key={label} size="xs" onClick={() => onChoose(answer)}>
            {label}
          </Button>
        )),
      )}
    </div>
  );
}

type PickOptions = readonly (readonly [value: string, label: string, swatch?: string])[];

const LEVEL_NAMES = ['약하게', '보통', '강하게'];
const SPACE_OPTIONS: PickOptions = [
  ['padding', '안쪽 여백'],
  ['margin', '바깥쪽 여백'],
];
const FIT_OPTIONS: PickOptions = [
  ['cover', '꽉 채우기(일부 잘림)'],
  ['contain', '전체 보이기(빈 곳 생김)'],
];
const WRAP_OPTIONS: PickOptions = [
  ['items', '요소 배치'],
  ['text', '글자'],
];
const DIRECTION_OPTIONS: PickOptions = [
  ['to bottom', '위아래'],
  ['to right', '좌우'],
  ['to bottom right', '대각선'],
];

const BLACK = '#000000';

export type StyleLevelChoicesProps = OpenStyleChoice & {
  readonly onPick: (answer: StyleChoicePick) => void;
};

/** INT-20261225-011032 — 정도·여백 종류·이미지 맞춤·그라데이션에서 정해지지 않은 것을 고른다. */
export function StyleLevelChoices({ choice, pick, onPick }: StyleLevelChoicesProps) {
  const options = (name: keyof StyleChoicePick, entries: PickOptions, selected = pick[name]) =>
    entries.map(([value, label, swatch]) => (
      <ToggleButton
        key={value}
        size="xs"
        pressed={selected === value}
        onClick={() => onPick({ [name]: value })}
      >
        {swatch === undefined ? null : (
          <span
            aria-hidden="true"
            className="mr-1 inline-block size-3 rounded-sm border border-slate-300 align-middle"
            style={{ backgroundColor: swatch }}
          />
        )}
        {label}
      </ToggleButton>
    ));
  const { kind } = choice;
  if (kind === 'options' && pick.option === DISMISS_OPTION) {
    return null;
  }
  const asksSide =
    kind === 'space-side' ||
    (kind === 'level' && choice.target === 'space' && choice.property === undefined);

  return (
    <div
      role="group"
      aria-label={`${choice.source} 고르기`}
      data-style-request-choice=""
      className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600"
    >
      <span>{kind === 'options' ? choice.label : choice.source}</span>
      {asksSide ? options('side', SPACE_OPTIONS) : null}
      {kind === 'level' && (!asksSide || pick.side !== undefined)
        ? options(
            'level',
            LEVEL_NAMES.map((name, index) => [
              `${index}`,
              `${name} ${LEVEL_VALUES[choice.target]?.[index]}`,
            ]),
            // `둥글게` 는 보통 값을 이미 적용했다.
            pick.level ?? (choice.target === 'radius' ? '1' : undefined),
          )
        : null}
      {kind === 'object-fit' ? options('fit', FIT_OPTIONS) : null}
      {kind === 'nowrap' ? options('wrap', WRAP_OPTIONS) : null}
      {kind === 'options'
        ? options(
            'option',
            choice.options.map(({ label, swatch }, index) =>
              swatch === undefined ? [`${index}`, label] : [`${index}`, label, swatch],
            ),
          )
        : null}
      {kind === 'options' ? (
        <Button size="xs" onClick={() => onPick({ option: DISMISS_OPTION })}>
          닫기
        </Button>
      ) : null}
      {kind === 'gradient' ? (
        <>
          {choice.direction === undefined ? options('direction', DIRECTION_OPTIONS) : null}
          {(['from', 'to'] as const).map((name, index) => {
            const label = index === 0 ? '첫째 색' : '둘째 색';
            return choice.colors[index] ? null : (
              <Fragment key={name}>
                {pick[name] === undefined ? <span>{label}(미선택)</span> : null}
                <input
                  type="color"
                  aria-label={label}
                  value={pick[name] ?? BLACK}
                  onChange={({ currentTarget: { value } }) => onPick({ [name]: value })}
                />
                {/* 색 입력은 처음 보이는 검정을 그대로 고르면 바뀐 것으로 알리지 않는다. */}
                {options(name, [[BLACK, `${label} 검정`]])}
              </Fragment>
            );
          })}
        </>
      ) : null}
    </div>
  );
}

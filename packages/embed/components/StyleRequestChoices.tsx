import type { LayoutAnswers, LayoutChoice } from '../lib/layout/layout-intent';
import { Button } from './ui';

// INT-20261225-011031 FR-3·FR-8 — 추측하지 않고 물어보는 레이아웃 버튼.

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

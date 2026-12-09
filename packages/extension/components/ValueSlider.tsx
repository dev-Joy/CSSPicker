import type { CssValueUnit } from '@csspicker/shared';
import { useEffect, useRef, type ChangeEvent } from 'react';
import { sliderRangeOf } from '../lib/diff/slider-range';
import { parseNumeric } from '../lib/diff/units';

// FR-1·FR-2·FR-7 — 숫자 선언 인라인 슬라이더. 입력은 rAF 1프레임 1회로 합쳐 마지막 값만 전달한다.

export type ValueSliderProps = {
  readonly property: string;
  readonly value: number | null;
  readonly unit: CssValueUnit;
  readonly onChange: (value: string) => void;
};

export function ValueSlider({ property, value, unit, onChange }: ValueSliderProps) {
  const range = sliderRangeOf(property, unit, value);
  const disabled = unit === 'auto' || value === null;
  const pendingRef = useRef<string | null>(null);
  const frameRef = useRef<number | null>(null);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(
    () => () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
      pendingRef.current = null;
    },
    [property, unit],
  );

  const handleChange = (event: ChangeEvent<HTMLInputElement>): void => {
    if (disabled) {
      return;
    }
    const parsed = parseNumeric(event.currentTarget.value);
    if (parsed === null) {
      return;
    }
    // 이벤트 시점 unit 을 캡처해 프레임 실행 전 단위가 바뀌어도 값 접미가 어긋나지 않게 한다.
    pendingRef.current = `${parsed}${unit}`;
    if (frameRef.current !== null) {
      return;
    }
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = null;
      const pending = pendingRef.current;
      pendingRef.current = null;
      if (pending !== null) {
        onChangeRef.current(pending);
      }
    });
  };

  return (
    <input
      type="range"
      aria-label={`${property} 슬라이더`}
      min={range.min}
      max={range.max}
      step={range.step}
      value={value ?? range.min}
      disabled={disabled}
      onChange={handleChange}
      className="w-full accent-slate-700 disabled:opacity-40"
    />
  );
}

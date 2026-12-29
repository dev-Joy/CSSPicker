import type { StructuredRequest } from '@csspicker/shared';

// INT-20261229-215442 — 화면 크기 조건 타입 및 라벨 최소 유틸.

export type RequestViewport = NonNullable<StructuredRequest['viewport']>;

const DEVICE_LABELS: Readonly<Record<NonNullable<RequestViewport['device']>, string>> = {
  mobile: '모바일',
  tablet: '태블릿',
  desktop: 'PC',
};

/** 화면에 보여 줄 조건 이름. */
export const viewportLabelOf = ({ device, minWidth, maxWidth }: RequestViewport): string =>
  [
    ...(device === undefined ? [] : [`${DEVICE_LABELS[device]} 화면`]),
    ...(minWidth === undefined ? [] : [`${minWidth}px 이상`]),
    ...(maxWidth === undefined ? [] : [`${maxWidth}px 이하`]),
  ].join(' ');

import type { PlaygroundTargetGroup } from './types';

// FR-9 페이지 유래 문자열 정제·그룹 폴백 라벨 공유 헬퍼(편집 탭 generate-edit-prompt·PlainControlsSection 사용).

/** FR-9 — 페이지 유래 문자열 필드당 길이 상한. */
export const PROMPT_FIELD_MAX = 120;

/** FR-9 — 제어문자·개행을 공백으로 치환하고 공백을 접은 뒤 120자로 말줄임한다. */
export const sanitizeSegment = (value: string): string => {
  const flattened = value
    // oxlint-disable-next-line no-control-regex -- 제어문자·개행 제거가 목적(FR-9)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return flattened.length > PROMPT_FIELD_MAX
    ? `${flattened.slice(0, PROMPT_FIELD_MAX - 1)}…`
    : flattened;
};

export const GROUP_FALLBACK_LABEL: Record<
  PlaygroundTargetGroup,
  { readonly title: string; readonly name: string }
> = {
  card: { title: '카드', name: '화면의 카드 컨테이너' },
  field: { title: '입력 필드', name: '화면의 입력 필드' },
  action: { title: '버튼·링크', name: '화면의 버튼·링크' },
};

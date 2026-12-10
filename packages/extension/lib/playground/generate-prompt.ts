import { SHADOW_VALUE_OF, LABEL_MODE_LABELS } from './catalog';
import { hueToHex } from './hue-to-hex';
import type {
  PlaygroundGroupTarget,
  PlaygroundTarget,
  PlaygroundTargetGroup,
  PlaygroundValues,
} from './types';

// INT-20261209-152451 — FR-5 프롬프트 생성 순수 함수(React·DOM·chrome API 비의존, 결정적).
// 블록 구분 '\n\n', 블록 내부 '\n', 후행 개행 없음. previewState 는 읽지 않는다(FR-2).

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

const groupHeadingOf = (
  group: PlaygroundTargetGroup,
  assigned: PlaygroundGroupTarget | undefined,
): string => {
  const fallback = GROUP_FALLBACK_LABEL[group];
  if (assigned === undefined) {
    return `■ ${fallback.title} — ${fallback.name}`;
  }
  const componentName = sanitizeSegment(assigned.componentName);
  const file = assigned.file === null ? null : sanitizeSegment(assigned.file);
  const suffix = file === null || file.length === 0 ? '' : ` (${file})`;
  return `■ ${fallback.title} — \`${componentName}\`${suffix}`;
};

const brandHeaderLineOf = (brandHeader: PlaygroundValues['card']['brandHeader']): string => {
  if (!brandHeader.enabled) {
    return '- 브랜드 헤더 없이 로고/제목 없이 구성';
  }
  const title = sanitizeSegment(brandHeader.title);
  const subtitle = sanitizeSegment(brandHeader.subtitle);
  const parts = ['로고 마크'];
  if (title.length > 0) {
    parts.push(`"${title}"`);
  }
  if (subtitle.length > 0) {
    parts.push(`"${subtitle}"`);
  }
  if (title.length === 0 && subtitle.length === 0) {
    parts.push('제목', '안내문');
  }
  return `- 브랜드 헤더 유지: ${parts.join(' + ')} (가운데 정렬)`;
};

/** FR-5 — CSS 변수 매칭 규칙(카탈로그 속성과 관련된 변수만 최대 6개). */
const CSS_VARIABLE_HINT =
  /primary|accent|card|surface|field|input|radius|shadow|border|width|height|link|button/i;
const MAX_CSS_VARIABLES = 6;

const introOf = (file: string | null, screenLabel: string | null): string => {
  if (file === null && screenLabel === null) {
    return '대상 화면의 시각 디자인을 다음과 같이 조정해줘.';
  }
  if (file === null) {
    return `${screenLabel} 화면의 시각 디자인을 다음과 같이 조정해줘.`;
  }
  if (screenLabel === null) {
    return `${file} 화면의 시각 디자인을 다음과 같이 조정해줘.`;
  }
  return `${file} ${screenLabel} 화면의 시각 디자인을 다음과 같이 조정해줘.`;
};

export const generatePrompt = (target: PlaygroundTarget, values: PlaygroundValues): string => {
  const file = target.file === null ? null : sanitizeSegment(target.file);
  const screenLabel = target.screenLabel === null ? null : sanitizeSegment(target.screenLabel);

  const cardBlock = [
    groupHeadingOf('card', target.groups.card),
    `- 최대 폭 ${values.card.widthPx}px`,
    `- 패딩 ${values.card.paddingPx}px`,
    `- 모서리 반경 ${values.card.radiusPx}px`,
    values.card.shadow === 'none'
      ? '- 그림자 없음'
      : `- 그림자: box-shadow: ${SHADOW_VALUE_OF[values.card.shadow]}`,
    values.card.border ? '- 테두리 표시' : '- 테두리 없음(border: none)',
    brandHeaderLineOf(values.card.brandHeader),
  ].join('\n');

  const fieldBlock = [
    groupHeadingOf('field', target.groups.field),
    `- 라벨 방식: ${LABEL_MODE_LABELS[values.field.labelMode]}`,
    `- 필드 간격: margin-bottom ${values.field.gapPx}px`,
    `- 입력 높이 ${values.field.inputHeightPx}px`,
    `- 입력 모서리 반경 ${values.field.inputRadiusPx}px`,
  ].join('\n');

  const actionBlock = [
    groupHeadingOf('action', target.groups.action),
    values.action.buttonFullWidth ? '- 로그인 버튼 전체 폭' : '- 로그인 버튼은 내용 폭에 맞춤',
    `- 버튼 모서리 반경 ${values.action.buttonRadiusPx}px`,
    `- 강조색: primary hue ${values.action.accentHue} 계열(${hueToHex(
      values.action.accentHue,
    )} 근처) — 전역 테마 토큰이 아닌 해당 화면 범위 적용 여부를 먼저 확인해줘`,
    values.action.linkLayout === 'vertical' ? '- 하단 링크 세로 나열' : '- 하단 링크 가로 나열',
    `- 링크 상단 여백: margin-top ${values.action.linkTopMarginPx}px`,
  ].join('\n');

  const variables = target.cssVariables
    .filter((variable) => CSS_VARIABLE_HINT.test(variable.name))
    .slice(0, MAX_CSS_VARIABLES)
    .map((variable) => `${sanitizeSegment(variable.name)}=${sanitizeSegment(variable.value)}`);
  const cssVariableBlock =
    variables.length === 0
      ? null
      : [
          '■ 참고',
          `- 기존 CSS 변수: ${variables.join(', ')} — 재정의 시 전역 영향 여부를 확인해줘`,
        ].join('\n');

  const constraintsBlock = [
    '■ 제약',
    file === null
      ? '- 변경은 선택 요소의 정의 파일과 해당 화면의 스타일 파일 범위로 한정해줘.'
      : `- 변경은 ${file} 와 해당 화면의 스타일 파일 범위로 한정해줘.`,
    '- 공용 컴포넌트·전역 테마 토큰 계약을 바꿔야 하면 영향 범위(다른 화면 동작)를 먼저 설명하고 승인을 받아줘.',
    '- 기존 동작(로그인 액션, 비밀번호 변경 안내, 에러 메시지, 제출 중 상태)은 그대로 유지해줘.',
  ].join('\n');

  return [
    introOf(file, screenLabel),
    cardBlock,
    fieldBlock,
    actionBlock,
    ...(cssVariableBlock === null ? [] : [cssVariableBlock]),
    constraintsBlock,
  ].join('\n\n');
};

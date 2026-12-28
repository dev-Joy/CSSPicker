import { formatSourceLocation, normalizeStyleRequest } from '@csspicker/shared';
import type { PseudoState, StructuredRequest } from '@csspicker/shared';
import type { Baseline } from '../diff/baseline';
import type { DraftPatch, EditItem } from '../edit-store/types';
import { SHADOW_VALUE_OF } from '../playground/catalog';
import { GROUP_FALLBACK_LABEL, sanitizeSegment } from '../playground/generate-prompt';
import { hueToHex } from '../playground/hue-to-hex';
import { PLAYGROUND_TARGET_GROUPS } from '../playground/types';
import type { PlaygroundTargetGroup, ShadowLevel } from '../playground/types';
import { viewportLabelOf } from '../style-request/condition-phrases';
import type { styleReferenceOf } from '../style-copy/compose-reference-edits';
import { PLAIN_CONTROLS } from './catalog';
import type { PlainControlKey } from './catalog';
import { borderEditValueOf, fullWidthEditValueOf } from './draft-patch';
import { plainRawValueOf, plainPropertyOf, plainValuesOf } from './derive';

// INT-20261210-222226 — FR-6 Edit 모드 생성 프롬프트(순수·결정적).
// INT-20261211-002003 — 자연어 스타일 변경 요청 블록 반영 + 변경된 컨트롤만 나열(changes SSOT).
// §6.3 포맷: 블록 구분 '\n\n', 블록 내부 '\n', 후행 개행 없음(generate-prompt.ts 규약 동일).
// previewState·시각·랜덤·DOM·chrome API 를 읽지 않는다(NFR-1).

export type EditPromptLine = {
  readonly label: string;
  readonly property: string;
  readonly value: string;
};

export type EditPromptGroup = {
  readonly group: PlaygroundTargetGroup;
  readonly lines: readonly EditPromptLine[];
};

export type EditPromptTarget = {
  /** item.reactTarget.location.file */
  readonly fileName: string | null;
  /** 선택 라벨(선택) */
  readonly screenLabel: string | null;
  /** componentChain leaf */
  readonly componentName: string | null;
};

export type EditPromptInput = EditPromptTarget & {
  readonly groups: readonly EditPromptGroup[];
  /** 스타일 변경 요청(자연어) — normalizeStyleRequest 로 정규화하고 120자 절단은 하지 않는다. */
  readonly styleRequest?: string | null;
  /** INT-20261225-011037 — 스타일을 가져온 기준 요소와 가져온 변경. */
  readonly copied?: ReturnType<typeof styleReferenceOf>;
  /** INT-20261225-011031 — 부모 요소에 할 변경. */
  readonly parentChange?: EditItem['parentChange'] | null;
  /** INT-20261225-011034 — 이 상태의 스타일만 고친다. 없거나 default 면 문구를 바꾸지 않는다. */
  readonly pseudoState?: PseudoState;
  /** INT-20261225-011034 — 확정한 화면 크기·위치 요청. */
  readonly structured?: EditItem['structuredRequests'];
  readonly structuredParent?: EditItem['structuredParent'];
};

export type EditPromptExtra = {
  /** item.changes 의 property 집합(변경 판정 SSOT — collectChanges 결과). */
  readonly changedProperties: ReadonlySet<string>;
  readonly styleRequest?: string | null;
  readonly copied?: EditPromptInput['copied'];
  readonly parentChange?: EditPromptInput['parentChange'];
  readonly pseudoState?: EditPromptInput['pseudoState'];
  readonly structured?: EditPromptInput['structured'];
  readonly structuredParent?: EditPromptInput['structuredParent'];
};

const sanitizedOrNull = (value: string | null): string | null => {
  if (value === null) return null;
  const sanitized = sanitizeSegment(value);
  return sanitized.length === 0 ? null : sanitized;
};

/** 프롬프트에 적는 값(§6.3) — 수치는 단위 접미, 강조색은 원문 hex, 그림자는 단계값. */
const promptValueOf = (
  key: PlainControlKey,
  value: number | ShadowLevel | boolean,
  baseline: Baseline,
  edits?: DraftPatch['edits'],
): string => {
  if (key === 'action.accentHue') {
    const raw = plainRawValueOf(key, baseline, edits);
    return raw === null || raw.trim().length === 0
      ? hueToHex(typeof value === 'number' ? value : 0)
      : raw.trim();
  }
  if (typeof value === 'boolean') {
    if (key === 'card.border') {
      return borderEditValueOf(plainPropertyOf(key, baseline), value);
    }
    return fullWidthEditValueOf(value);
  }
  if (typeof value === 'number') {
    return `${value}${PLAIN_CONTROLS[key].unit ?? ''}`;
  }
  return SHADOW_VALUE_OF[value];
};

const groupHeadingOf = (
  group: PlaygroundTargetGroup,
  componentName: string | null,
  file: string | null,
): string => {
  const fallback = GROUP_FALLBACK_LABEL[group];
  if (componentName === null) {
    return `■ ${fallback.title} — ${fallback.name}`;
  }
  const suffix = file === null ? '' : ` (${file})`;
  return `■ ${fallback.title} — \`${componentName}\`${suffix}`;
};

const introOf = (
  file: string | null,
  screenLabel: string | null,
  componentName: string | null,
  state: string | null,
): string => {
  const where = [file, screenLabel].filter((part): part is string => part !== null).join(' ');
  const subject = componentName === null ? '선택한 요소' : `\`${componentName}\` 요소`;
  const prefix = where.length === 0 ? '' : `${where}의 `;
  return `${prefix}${subject}${state === null ? '' : `의 ${state} 상태`} 스타일을 다음과 같이 조정해줘.`;
};

const STYLE_REQUEST_HEADING = '■ 스타일 변경 요청(자연어)';

/** 요청을 줄 단위로 나눠 trim·빈 줄 제외 후 `- ` 접두를 붙인다(요청 줄이 없으면 null). */
const styleRequestBlockOf = (request: string): string | null => {
  const lines = request
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length === 0) return null;
  return [STYLE_REQUEST_HEADING, ...lines.map((line) => `- ${line}`)].join('\n');
};

/** 컨트롤에 없는 속성(padding-top 등)도 빠지지 않도록 가져온 값을 모두 적는다. */
const copiedBlockOf = ({ reference, changes }: NonNullable<EditPromptInput['copied']>): string => {
  const { location, selector = '', componentName, classTokens, tokens, previewed } = reference;
  const where =
    location === null || location.source === 'unresolved'
      ? selector
      : formatSourceLocation(location);
  const reused = [classTokens.join(' '), ...new Set(tokens.map(({ token }) => token))];
  return [
    `■ 스타일을 가져온 기준 요소 — \`${sanitizeSegment(componentName ?? '이름 없음')}\` (${sanitizeSegment(where)})`,
    ...changes.map(({ property, after }) => `- \`${property}: ${after}\``),
    `- 기준 요소가 쓰는 클래스·토큰(${sanitizeSegment(reused.filter(Boolean).join(', '))})을 재사용하고 기준 요소는 바꾸지 말아줘. 위치를 못 찾으면 값만 따라줘.`,
    ...(previewed ? ['- 위 값은 아직 소스에 없는 미리보기 값이야.'] : []),
  ].join('\n');
};

const parentBlockOf = ({
  reactTarget: { location },
  documentTarget,
  changes,
}: NonNullable<EditPromptInput['parentChange']>): string =>
  [
    `■ 부모 요소 — ${sanitizeSegment(documentTarget?.selector ?? formatSourceLocation(location))}`,
    ...changes.map(({ property, after }) => `- \`${property}: ${after}\``),
  ].join('\n');

const REQUEST_MEANINGS: Readonly<Record<Exclude<StructuredRequest['kind'], 'responsive'>, string>> =
  {
    'pin-viewport': '스크롤해도 화면 위에 고정되게 해줘',
    'pin-scroll': '스크롤 영역 안에서 위에 고정되게 해줘',
    'raise-above': '다른 요소에 가려지지 않게 위로 올려줘',
    'check-clipping': '부모 영역에서 잘리는지 확인하고 원인을 알려줘',
    'keep-on-hover': '마우스를 올려도 색이 바뀌지 않게 해줘',
  };

const structuredBlockOf = (
  requests: readonly StructuredRequest[],
  parent: EditPromptInput['structuredParent'],
): string =>
  [
    '■ 화면 크기·위치 요청',
    ...requests.map(({ kind, target, viewport, declarations, text }) => {
      const quoted = `("${sanitizeSegment(text)}")`;
      if (kind !== 'responsive') {
        return `- ${REQUEST_MEANINGS[kind]} ${quoted}`;
      }
      const where =
        target !== 'parent' || parent === undefined
          ? ''
          : `부모 요소(${sanitizeSegment(parent.documentTarget?.selector ?? formatSourceLocation(parent.reactTarget.location))})의 `;
      const values = declarations.map(({ property, value }) => `\`${property}: ${value}\``);
      return `- ${viewportLabelOf(viewport ?? {})}에서만 ${where}${values.join(', ')} ${quoted}`;
    }),
    '- 기기 이름은 프로젝트의 기존 breakpoint를 따르고, 조건 밖의 화면은 바꾸지 말아줘.',
  ].join('\n');

const constraintsBlockOf = (
  file: string | null,
  hasRequest: boolean,
  state: string | null,
): string =>
  [
    '■ 제약',
    file === null
      ? '- 변경은 선택 요소의 정의 파일과 해당 화면의 스타일 파일 범위로 한정해줘.'
      : `- 변경은 ${file} 와 해당 화면의 스타일 파일 범위로 한정해줘.`,
    '- 공용 컴포넌트·전역 테마 토큰 계약을 바꿔야 하면 영향 범위(다른 화면 동작)를 먼저 설명하고 승인을 받아줘.',
    '- 기존 동작과 위에 적지 않은 다른 속성 값은 그대로 유지해줘.',
    ...(hasRequest ? ['- 스타일 변경 요청은 선택 요소의 CSS 스타일 변경으로만 해석해줘.'] : []),
    ...(state === null ? [] : ['- 기본 상태의 값은 바꾸지 말아줘.']),
  ].join('\n');

/**
 * 변경된(changedProperties 에 속한) 컨트롤의 유효값을 카드 → 필드 → 버튼·링크 순으로 모은다.
 * 미변경·원복 컨트롤은 제외한다. 같은 CSS 속성은 앞 그룹 1회만 남기고(border-radius·width 중복 해소), 값 도출 불가 라인은 뺀다.
 */
export const editPromptGroupsOf = (
  baseline: Baseline,
  edits: DraftPatch['edits'] | undefined,
  changedProperties: ReadonlySet<string>,
): readonly EditPromptGroup[] => {
  const groups: EditPromptGroup[] = [];
  const seen = new Set<string>();
  for (const group of PLAYGROUND_TARGET_GROUPS) {
    const lines: EditPromptLine[] = [];
    for (const plain of plainValuesOf(baseline, group, edits)) {
      if (
        plain.value === null ||
        !changedProperties.has(plain.property) ||
        seen.has(plain.property)
      ) {
        continue;
      }
      seen.add(plain.property);
      lines.push({
        label: PLAIN_CONTROLS[plain.key].label,
        property: plain.property,
        value: promptValueOf(plain.key, plain.value, baseline, edits),
      });
    }
    if (lines.length > 0) {
      groups.push({ group, lines });
    }
  }
  return groups;
};

export const generateEditPrompt = (input: EditPromptInput): string => {
  const request = normalizeStyleRequest(input.styleRequest ?? undefined);
  const requestBlock = request === undefined ? null : styleRequestBlockOf(request);
  const copiedBlock = input.copied ? copiedBlockOf(input.copied) : null;
  const parentBlock = input.parentChange ? parentBlockOf(input.parentChange) : null;
  const structuredBlock = input.structured
    ? structuredBlockOf(input.structured, input.structuredParent)
    : null;
  if (
    input.groups.length === 0 &&
    requestBlock === null &&
    copiedBlock === null &&
    parentBlock === null &&
    structuredBlock === null
  ) {
    return '';
  }
  const file = sanitizedOrNull(input.fileName);
  const screenLabel = sanitizedOrNull(input.screenLabel);
  const componentName = sanitizedOrNull(input.componentName);

  const { pseudoState = 'default' } = input;
  const state = pseudoState === 'default' ? null : pseudoState;

  const groupBlocks = input.groups.map(({ group, lines }) =>
    [
      groupHeadingOf(group, componentName, file),
      ...lines.map((line) => `- ${line.label}: \`${line.property}: ${line.value}\``),
    ].join('\n'),
  );

  return [
    introOf(file, screenLabel, componentName, state),
    ...(requestBlock === null ? [] : [requestBlock]),
    ...groupBlocks,
    ...(copiedBlock === null ? [] : [copiedBlock]),
    ...(parentBlock === null ? [] : [parentBlock]),
    ...(structuredBlock === null ? [] : [structuredBlock]),
    constraintsBlockOf(file, requestBlock !== null, state),
  ].join('\n\n');
};

/** baseline(+편집값)에서 바로 프롬프트를 만든다 — 변경 0건·요청 없음이면 빈 문자열. */
export const editPromptOf = (
  target: EditPromptTarget,
  baseline: Baseline,
  edits: DraftPatch['edits'] | undefined,
  extra: EditPromptExtra,
): string =>
  generateEditPrompt({
    ...target,
    groups: editPromptGroupsOf(baseline, edits, extra.changedProperties),
    styleRequest: extra.styleRequest ?? null,
    copied: extra.copied ?? null,
    parentChange: extra.parentChange ?? null,
    pseudoState: extra.pseudoState ?? 'default',
    structured: extra.structured,
    structuredParent: extra.structuredParent,
  });

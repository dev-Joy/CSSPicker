import type { PseudoState } from '@csspicker/shared';
import { FORCE_HOVER_ATTR } from '../constants';
import { parseRawDeclarations } from '../diff/raw-css';
import { buildUniqueSelector } from '../document-target/build-unique-selector';
import type { EditItem } from '../edit-store/types';
import { selectPseudoState } from '../edit-store/selectors';
import { PREVIEW_STYLE_SELECTOR } from '../preview/engine';
import {
  isInlinePreviewActive,
  resolveSingleTarget,
  type InlineStyleApplyInput,
} from '../preview/inline-style';
import { PREVIEW_ATTR } from '../preview/rule';
import { readToken } from '../preview/token-color';
import { tokenNameOf } from '../style-request/token-names';
import {
  compareDeclarations,
  type CompareResult,
  type ExpectedDeclaration,
} from './compare-values';

// INT-20261225-011035 FR-1~FR-7·FR-14 — 반영된 항목 하나를 화면에서 한 번 잰다.

/** 반영을 감지한 시각 기준 측정 시점. 개발 서버마다 갱신 신호가 달라 시간으로 판단한다. */
export const VERIFY_DELAYS_MS = [500, 1500, 3000, 6000, 10000] as const;

const PARENT_PREFIX = 'parent ';

/** 뒤에 보낸 요청이 덮는 속성 이름. */
export const overriddenNamesOf = ({ expected, parentExpected = [] }: VerifyEntry): string[] => [
  ...expected.map(({ property }) => property),
  ...parentExpected.map(({ property }) => PARENT_PREFIX + property),
];

export type VerifyEntry = {
  readonly id: string;
  readonly sentAt: number;
  readonly path: string;
  /** 전송할 때 요소 하나만 가리킨 선택자. 앞에서부터 찾는다. */
  readonly selectors: readonly string[];
  readonly expected: readonly ExpectedDeclaration[];
  /** 부모 요소의 기대값(INT-20261225-011031). */
  readonly parentExpected?: readonly ExpectedDeclaration[];
  readonly state: PseudoState;
  /** 같은 요소에 뒤에 보낸 요청 id → 그 요청이 바꾼 속성. 부모 속성은 `parent ` 를 앞에 붙인다. */
  readonly overridden?: Readonly<Record<string, readonly string[]>>;
  /** 새로고침 전에만 쓰는 기존 찾기 정보. 새로고침하면 표시가 사라져 보관하지 않는다. */
  readonly target?: Pick<InlineStyleApplyInput, 'target' | 'documentTarget'>;
};

export type VerifyResult =
  | CompareResult
  | { readonly kind: 'checking' }
  | {
      readonly kind: 'unknown';
      readonly reason: 'not-found' | 'ambiguous' | 'preview-active' | 'busy';
    }
  | { readonly kind: 'unknown'; readonly reason: 'state'; readonly state: PseudoState };

/** 전송 직전 화면에서 기대값과 찾기 정보를 만든다. 비교할 값이 없으면 null. */
export const verifyEntryOf = (doc: Document, item: EditItem): VerifyEntry | null => {
  const expected = [
    ...item.changes.map(({ property, after, afterTokenValue }) => ({
      property,
      value: after,
      ...(afterTokenValue === undefined ? {} : { tokenValue: afterTokenValue }),
    })),
    ...parseRawDeclarations(item.rawCss ?? '').map(({ property, value }) => ({ property, value })),
  ];
  const parentExpected = item.parentChange?.changes.map(({ property, after }) => ({
    property,
    value: after,
  }));
  if (
    item.kind === 'dom_move' ||
    item.kind === 'text_change' ||
    (expected.length === 0 && parentExpected === undefined)
  ) {
    return null;
  }
  const { documentTarget } = item;
  const target = {
    target: item.previewTargets,
    ...(documentTarget === undefined ? {} : { documentTarget }),
  };
  const element = resolveSingleTarget(doc, target);
  const selectors = documentTarget?.selectorUnique === true ? [documentTarget.selector] : [];
  if (typeof element !== 'string') {
    // 에이전트가 클래스를 바꿔도 찾을 수 있게 클래스 없이 만든다.
    const built = buildUniqueSelector(element, doc, { ignoreClasses: true, maxSegments: 32 });
    if (built.unique) {
      selectors.push(built.selector);
    }
  }
  return {
    id: item.changeId,
    sentAt: Date.now(),
    path: doc.location.pathname,
    selectors,
    expected,
    ...(parentExpected === undefined ? {} : { parentExpected }),
    state: selectPseudoState(item),
    target,
  };
};

const findTarget = (doc: Document, entry: VerifyEntry): Element | 'not-found' | 'ambiguous' => {
  const found = entry.target === undefined ? 'detached' : resolveSingleTarget(doc, entry.target);
  if (found !== 'detached') {
    return found;
  }
  for (const selector of entry.selectors) {
    try {
      const [first, second] = doc.querySelectorAll(selector);
      if (first !== undefined) {
        return second === undefined ? first : 'ambiguous';
      }
    } catch {
      // 해석하지 못하는 선택자는 건너뛴다.
    }
  }
  return 'not-found';
};

const isPreviewed = (doc: Document, element: Element): boolean => {
  if (
    element.closest(`[${FORCE_HOVER_ATTR}="true"]`) !== null ||
    isInlinePreviewActive(doc, element)
  ) {
    return true;
  }
  const rules = doc.querySelector(PREVIEW_STYLE_SELECTOR)?.textContent ?? '';
  let current: Element | null = element.closest(`[${PREVIEW_ATTR}]`);
  while (current !== null) {
    const tokens = (current.getAttribute(PREVIEW_ATTR) ?? '').split(/\s+/);
    if (tokens.some((token) => token !== '' && rules.includes(token))) {
      return true;
    }
    current = current.parentElement?.closest(`[${PREVIEW_ATTR}]`) ?? null;
  }
  return false;
};

const isBusy = (element: Element): boolean =>
  element.matches(':hover, :focus-within') ||
  element.getAnimations().some(({ playState }) => playState === 'running');

/** 보낸 뒤 테마가 바뀌었거나 rawCss로 보낸 변수의 색은 잴 때 다시 읽는다. 못 읽으면 보낼 때의 색을 쓴다. */
const withCurrentToken = (element: Element, entry: ExpectedDeclaration): ExpectedDeclaration => {
  const value = entry.value.trim();
  const name = tokenNameOf(value);
  const token = name === null ? null : readToken(element, name);
  const color = token?.value === value ? token.color : undefined;
  return color === undefined ? entry : { ...entry, tokenValue: color };
};

/** 페이지를 바꾸지 않고 한 번만 잰다. */
export const measureEntry = (
  doc: Document,
  entry: VerifyEntry,
  probeRoot: ShadowRoot | null,
): VerifyResult => {
  if (entry.state !== 'default') {
    return { kind: 'unknown', reason: 'state', state: entry.state };
  }
  const element = entry.path === doc.location.pathname ? findTarget(doc, entry) : 'not-found';
  if (typeof element === 'string') {
    return { kind: 'unknown', reason: element };
  }
  if (isPreviewed(doc, element)) {
    return { kind: 'unknown', reason: 'preview-active' };
  }
  const parent = entry.parentExpected === undefined ? null : element.parentElement;
  if (isBusy(element) || (parent !== null && isBusy(parent))) {
    return { kind: 'unknown', reason: 'busy' };
  }
  if (probeRoot === null) {
    return { kind: 'unknown', reason: 'not-comparable' };
  }
  const overridden = Object.values(entry.overridden ?? {}).flat();
  const results = [
    compareDeclarations(
      element,
      entry.expected.map((one) => withCurrentToken(element, one)),
      probeRoot,
      overridden,
    ),
    ...(parent === null
      ? []
      : [
          compareDeclarations(
            parent,
            entry.parentExpected ?? [],
            probeRoot,
            overridden.flatMap((name) =>
              name.startsWith(PARENT_PREFIX) ? [name.slice(PARENT_PREFIX.length)] : [],
            ),
          ),
        ]),
  ];
  const diffs = results.flatMap((result) => (result.kind === 'mismatch' ? result.diffs : []));
  if (diffs.length > 0) {
    return { kind: 'mismatch', diffs };
  }
  return (
    results.find(({ kind }) => kind === 'unknown') ??
    results.find(({ kind }) => kind === 'match') ?? { kind: 'excluded' }
  );
};

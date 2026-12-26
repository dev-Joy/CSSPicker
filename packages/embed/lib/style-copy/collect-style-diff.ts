import {
  STYLE_REFERENCE_GROUPS,
  STYLE_REFERENCE_LIMITS as LIMITS,
  type StyleReference,
  type StyleReferenceGroup,
} from '@csspicker/shared';
import { covers } from '../diff/baseline';
import { buildUniqueSelector } from '../document-target/build-unique-selector';
import { resolveReactTarget } from '../fiber/resolve-react-target';
import { collectCssVariables } from '../main-world/css-variables';
import { collectAuthoredDeclarations } from '../main-world/edit-context';

// INT-20261225-011037 FR-5·FR-6 — 두 요소의 computed 값이 다른 속성만 묶음별로 모은다.

const SIDES = ['top', 'right', 'bottom', 'left'] as const;

const PROPERTIES: Readonly<Record<StyleReferenceGroup, readonly string[]>> = {
  color: ['color', 'background-color'],
  text: ['font-size', 'font-weight', 'line-height', 'letter-spacing', 'font-family'],
  spacing: SIDES.map((side) => `padding-${side}`),
  border: [
    ...SIDES.flatMap((side) => ['width', 'style', 'color'].map((part) => `border-${side}-${part}`)),
    'border-radius',
    'box-shadow',
  ],
};

/** 묶음 → 속성 → 기준 요소의 값. 다른 값이 없는 묶음은 키가 없다. */
export type StyleReferenceValues = Partial<
  Readonly<Record<StyleReferenceGroup, Readonly<Record<string, string>>>>
>;

/** 소스에 전달할 기준 요소 정보(묶음은 전송할 때 남은 변경으로 계산한다). */
export type StyleReferenceSource = Omit<StyleReference, 'groups'>;

const computedOf = (element: Element): CSSStyleDeclaration =>
  (element.ownerDocument.defaultView ?? window).getComputedStyle(element);

/** hidden 은 화면에 보이지 않는 이전 편집 속성이다. 화면 값과 비교할 수 없어 늘 다른 것으로 본다. */
export const collectStyleDiff = (
  self: Element,
  reference: Element,
  hidden: readonly string[] = [],
): StyleReferenceValues => {
  const [before, after] = [computedOf(self), computedOf(reference)];
  /** 양쪽 모두 그려지지 않는 테두리의 두께·색은 비교하지 않는다. */
  const isInvisibleBorder = (property: string): boolean => {
    const side = /^border-\w+-(?=width|style|color)/.exec(property)?.[0];
    return (
      side !== undefined &&
      [before, after].every((style) =>
        ['none', 'hidden'].includes(style.getPropertyValue(`${side}style`)),
      )
    );
  };
  const diff: Partial<Record<StyleReferenceGroup, Record<string, string>>> = {};
  for (const group of STYLE_REFERENCE_GROUPS) {
    for (const property of PROPERTIES[group]) {
      const value = after.getPropertyValue(property);
      if (
        value !== '' &&
        (hidden.some((key) => covers(key, property) || covers(property, key)) ||
          (value !== before.getPropertyValue(property) && !isInvisibleBorder(property)))
      ) {
        (diff[group] ??= {})[property] = value;
      }
    }
  }
  return diff;
};

export const collectStyleReference = (
  doc: Document,
  element: Element,
  previewed: boolean,
): StyleReferenceSource => {
  const { location, componentChain } = resolveReactTarget(element).reactTarget;
  const name = componentChain[0]?.name;
  const copied = Object.values(PROPERTIES).flat();
  // 미리보기 중이면 보이는 값이 소스에 없으므로 토큰 이름을 보내지 않는다(FR-10).
  const authored = previewed
    ? []
    : collectAuthoredDeclarations({
        doc,
        element,
        variables: collectCssVariables({ doc, element }),
      });
  return {
    location: location.file === '' ? null : location,
    ...(name === undefined ? {} : { componentName: name.slice(0, LIMITS.componentName) }),
    classTokens: [...element.classList]
      .filter((token) => token.length <= LIMITS.classToken)
      .slice(0, LIMITS.classTokens),
    selector: buildUniqueSelector(element, doc).selector,
    tokens: authored
      .flatMap(({ property, matchedToken: token }) =>
        token !== undefined && token.length <= LIMITS.token && copied.includes(property)
          ? [{ property, token }]
          : [],
      )
      .slice(0, LIMITS.tokens),
    previewed,
  };
};

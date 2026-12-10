import type { NodePropsEntry, NodePropsInclude, NodePropsResultPayload } from '../messages/types';
import {
  PROPS_SERIALIZE_MAX_BYTES,
  byteLengthOf,
  serializeProps,
  serializeStyle,
} from '../layer-3d/node-props';

// INT-20261210-003123 §6.2 — MAIN world 선택 노드 1건 props/computed style 수집기.
// props 는 Fiber memoizedProps(plain object)만, style 은 doc.defaultView.getComputedStyle +
// 호출부가 주입한 VISUAL_STYLE_PROPS allowlist 만 읽는다. DOM 쓰기 0건.

export type CollectNodePropsInput = {
  readonly nodeId: string;
  readonly snapshotId: string;
  readonly include: NodePropsInclude;
  readonly memoizedProps: unknown;
  readonly element: Element | null;
  readonly doc: Document;
  readonly visualStyleProps: readonly string[];
};

/** plain object(props) 판정 — 배열·DOM 노드는 제외한다. */
const isPlainPropsObject = (value: unknown): value is Readonly<Record<string, unknown>> => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  return typeof (value as { nodeType?: unknown }).nodeType !== 'number';
};

/** allowlist 키만 추출한 computed style map. 스타일 조회 실패 시 빈 map. */
const computedVisualStyleOf = (
  doc: Document,
  element: Element,
  visualStyleProps: readonly string[],
): Record<string, string> => {
  const map: Record<string, string> = {};
  const view = doc.defaultView;
  if (view === null || typeof view.getComputedStyle !== 'function') {
    return map;
  }
  let computed: CSSStyleDeclaration;
  try {
    computed = view.getComputedStyle(element);
  } catch {
    return map;
  }
  for (const name of visualStyleProps) {
    try {
      const value = computed.getPropertyValue(name);
      if (typeof value === 'string' && value.length > 0) {
        map[name] = value;
      }
    } catch {
      // 속성 1건 실패는 나머지 수집을 막지 않는다.
    }
  }
  return map;
};

/**
 * 선택 노드 1건의 props/computed style 결과를 만든다.
 * element 가 없거나 연결되지 않았으면 식별 필드만 반환한다(호출부가 error 판정).
 * 응답이 64KB 를 넘으면 props 항목을 절반씩 줄이고, 최소 1건에서도 넘으면 props 를 생략한다.
 */
export const collectNodeProps = (input: CollectNodePropsInput): NodePropsResultPayload => {
  const base = {
    type: 'node-props-result',
    snapshotId: input.snapshotId,
    nodeId: input.nodeId,
  } as const;
  const { element } = input;
  if (element === null || !element.isConnected) {
    return { ...base, truncated: false };
  }

  const wantsProps = input.include !== 'style';
  const wantsStyle = input.include !== 'props';
  const serializedProps =
    wantsProps && isPlainPropsObject(input.memoizedProps)
      ? serializeProps(input.memoizedProps)
      : null;
  const serializedStyle = wantsStyle
    ? serializeStyle(computedVisualStyleOf(input.doc, element, input.visualStyleProps))
    : null;

  const entries: readonly NodePropsEntry[] | null = serializedProps?.entries ?? null;
  const computedStyle = serializedStyle?.map;
  const truncated = (serializedProps?.truncated ?? false) || (serializedStyle?.truncated ?? false);

  const build = (
    props: readonly NodePropsEntry[] | null,
    isTruncated: boolean,
  ): NodePropsResultPayload => ({
    ...base,
    ...(props === null ? {} : { props }),
    ...(computedStyle === undefined ? {} : { computedStyle }),
    truncated: isTruncated,
  });

  const initial = build(entries, truncated);
  if (entries === null || byteLengthOf(initial) <= PROPS_SERIALIZE_MAX_BYTES) {
    return initial;
  }

  let count = entries.length;
  while (count > 1) {
    count = Math.max(1, Math.floor(count / 2));
    const reduced = build(entries.slice(0, count), true);
    if (byteLengthOf(reduced) <= PROPS_SERIALIZE_MAX_BYTES) {
      return reduced;
    }
  }
  return build(null, true);
};

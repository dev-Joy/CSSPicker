import {
  STYLE_PROPS_ALLOWED_KEYS,
  STYLE_PROPS_LIMITS,
  StylePropsSchema,
  isStyleSxWithinLimits,
} from '@csspicker/shared';
import type { StyleProps } from '@csspicker/shared';
import type { FiberLike } from '../fiber/find-fiber';
import { componentNameOf } from '../fiber/resolve-react-target';
import { MAX_COMPONENT_ASCENT } from './fiber-tree';

// INT-20261211-140650 (spec §6.1.12) — 선택 요소를 렌더링한 컴포넌트의 스타일 결정 props(allowlist) 수집.
// Fiber·props 읽기 전용, 데이터 전용(D-05). 실패·상한 초과는 해당 키(또는 전체)를 생략하고 예외를 전파하지 않는다.

const REJECTED: unique symbol = Symbol('style-props-rejected');
type Rejected = typeof REJECTED;
type JsonSafe = string | number | boolean | null | JsonSafe[] | { [key: string]: JsonSafe };

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};

const hasAllowlistedKey = (props: Record<string, unknown>): boolean =>
  STYLE_PROPS_ALLOWED_KEYS.some((key) => Object.hasOwn(props, key) && props[key] !== undefined);

/** sx 를 새 plain JSON 복제본으로 만든다. JSON-safe 가 아니거나 상한 초과면 REJECTED. */
const toJsonSafe = (value: unknown): JsonSafe | Rejected => {
  let visited = 0;
  const visit = (current: unknown, depth: number): JsonSafe | Rejected => {
    visited += 1;
    if (visited > STYLE_PROPS_LIMITS.sxMaxBytes) return REJECTED;
    if (current === null || typeof current === 'string' || typeof current === 'boolean') {
      return current;
    }
    if (typeof current === 'number') return Number.isFinite(current) ? current : REJECTED;
    if (typeof current !== 'object') return REJECTED; // function·symbol·bigint·undefined
    if (depth > STYLE_PROPS_LIMITS.sxMaxDepth) return REJECTED; // 깊이 5 이상 컨테이너(순환 포함)
    if (Array.isArray(current)) {
      const items: JsonSafe[] = [];
      for (let index = 0; index < current.length; index += 1) {
        if (!(index in current)) return REJECTED; // 빈 슬롯
        const item: unknown = current[index];
        if (item === undefined) return REJECTED;
        const safe = visit(item, depth + 1);
        if (safe === REJECTED) return REJECTED;
        items.push(safe);
      }
      return items;
    }
    if (!isPlainObject(current) || Object.hasOwn(current, '$$typeof')) return REJECTED; // DOM·Date·Map·React element
    const record: { [key: string]: JsonSafe } = {};
    for (const key of Object.keys(current)) {
      const entry = current[key];
      if (entry === undefined) continue;
      const safe = visit(entry, depth + 1);
      if (safe === REJECTED) return REJECTED;
      record[key] = safe;
    }
    return record;
  };
  try {
    const clone = visit(value, 1);
    if (clone === REJECTED || !isStyleSxWithinLimits(clone)) return REJECTED;
    return clone;
  } catch {
    return REJECTED;
  }
};

const stringPropOf = (value: unknown): string | undefined =>
  typeof value === 'string' && value.length <= STYLE_PROPS_LIMITS.stringValue ? value : undefined;

/** host Fiber 에서 `.return` 으로만 상승하며 allowlist 키를 가진 첫 이름 있는 composite Fiber 를 찾는다(Q1 (a)). */
const findStylePropsSource = (
  fiber: FiberLike,
): { readonly name: string; readonly props: Record<string, unknown> } | null => {
  let current: FiberLike | null | undefined = fiber;
  for (let step = 0; step < MAX_COMPONENT_ASCENT && current != null; step += 1) {
    const name = componentNameOf(current);
    const props = current.memoizedProps;
    if (name !== null && isPlainObject(props) && hasAllowlistedKey(props)) {
      return { name, props };
    }
    current = current.return;
  }
  return null;
};

export const collectStyleProps = (fiber: FiberLike | null): StyleProps | undefined => {
  if (fiber === null) return undefined;
  try {
    const source = findStylePropsSource(fiber);
    if (source === null) return undefined;
    if (source.name.length > STYLE_PROPS_LIMITS.componentName) return undefined;
    const variant = stringPropOf(source.props['variant']);
    const size = stringPropOf(source.props['size']);
    const rawSx = source.props['sx'];
    const sx = rawSx === undefined ? REJECTED : toJsonSafe(rawSx);
    if (variant === undefined && size === undefined && sx === REJECTED) return undefined;
    const candidate = {
      componentName: source.name,
      ...(variant === undefined ? {} : { variant }),
      ...(size === undefined ? {} : { size }),
      ...(sx === REJECTED ? {} : { sx }),
    };
    const parsed = StylePropsSchema.safeParse(candidate);
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
};

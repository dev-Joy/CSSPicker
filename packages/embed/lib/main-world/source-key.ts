import type { FiberLike } from '../fiber/find-fiber';
import { parseStack, pickClientUserFrame, stackTextOf } from '../fiber/debug-stack-parser';

// spec §6.5 — instanceCount 소스 키.
// React 16~18: fiber._debugSource(fileName:lineNumber:columnNumber) / React 19+: _debugStack 최상위 사용자 프레임.
// 데몬 역매핑 전 원시 좌표를 그대로 키로 사용하며, 산출 불가면 null(추정 금지).

const positiveIntOrNull = (value: unknown): number | null =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 ? value : null;

/** 한 Fiber 의 원시 소스 키. `_debugSource` → `_debugStack` 순. */
export const sourceKeyOfFiber = (fiber: FiberLike): string | null => {
  const source = fiber._debugSource;
  if (source !== null && source !== undefined && typeof source.fileName === 'string') {
    if (source.fileName.length > 0) {
      const line = positiveIntOrNull(source.lineNumber);
      const column = positiveIntOrNull(source.columnNumber);
      // 좌표가 양의 정수가 아니면 0 으로 추정하지 않고 키를 만들지 않는다.
      if (line === null || column === null) {
        return null;
      }
      return `${source.fileName}:${line}:${column}`;
    }
  }
  const text = stackTextOf(fiber._debugStack);
  if (text === null) {
    return null;
  }
  const frame = pickClientUserFrame(parseStack(text));
  return frame === null ? null : `${frame.url}:${frame.line}:${frame.column}`;
};

// 컴포넌트 type 객체별 안정 키(WeakMap). 같은 모듈의 같은 컴포넌트는 같은 키를 공유한다.
const typeKeys = new WeakMap<object, string>();
let typeKeySequence = 0;

/** component scope 타깃팅용 type 키. 함수/객체 type 이 아니면 null. */
export const typeKeyOf = (type: unknown): string | null => {
  if (typeof type !== 'function' && (typeof type !== 'object' || type === null)) {
    return null;
  }
  const key = type as object;
  const existing = typeKeys.get(key);
  if (existing !== undefined) {
    return existing;
  }
  typeKeySequence += 1;
  const next = `t${typeKeySequence}`;
  typeKeys.set(key, next);
  return next;
};

/** FNV-1a 변형 2회 → 12자 hex. 토큰 충돌 확률을 낮추면서 결정적이다. */
export const hash12 = (input: string): string => {
  let primary = 0x811c9dc5;
  let secondary = 0x01000193;
  for (let index = 0; index < input.length; index += 1) {
    const code = input.charCodeAt(index);
    primary = Math.imul(primary ^ code, 0x01000193) >>> 0;
    secondary = Math.imul(secondary + code + index, 0x85ebca6b) >>> 0;
  }
  const head = primary.toString(16).padStart(8, '0');
  const tail = secondary.toString(16).padStart(8, '0').slice(0, 4);
  return `${head}${tail}`;
};

/** instance 토큰: 동일 소스 키의 ordinal 번째 마운트 인스턴스. */
export const mountTokenOf = (sourceKey: string, ordinal: number): string =>
  `i-${hash12(`${sourceKey}:${ordinal}`)}`;

/** component 토큰: 동일 Fiber type 1개. */
export const componentTokenOf = (typeKey: string): string => `c-${hash12(typeKey)}`;

// sourceKey 미해결(RSC·프로덕션·라이브러리·비React 등) 요소별 안정 폴백 토큰(WeakMap).
const elementMountTokens = new WeakMap<Element, string>();
let elementMountSequence = 0;

/** 요소 자체를 가리키는 폴백 instance(`i-`) 토큰. 같은 요소는 같은 토큰을 재사용한다. */
export const elementMountTokenOf = (element: Element): string => {
  const existing = elementMountTokens.get(element);
  if (existing !== undefined) {
    return existing;
  }
  elementMountSequence += 1;
  const next = mountTokenOf(`el:e${elementMountSequence}`, 0);
  elementMountTokens.set(element, next);
  return next;
};

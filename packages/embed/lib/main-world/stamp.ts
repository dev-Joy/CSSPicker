import type { MountedInstance } from './fiber-tree';
import { firstHostElementOf } from './fiber-tree';
import { componentTokenOf, mountTokenOf } from './source-key';

// spec §6.3 — scope별 타깃 마킹 토큰 스탬프.
// MAIN 은 data-cp-mount 토큰만 부여하고, ISOLATED 가 PREVIEW_SET 시 data-cp-preview 를 붙인다.
// `[attr~=]` 셀렉터 엔진 차이를 피하려고 ISOLATED 는 querySelectorAll('[data-cp-mount]') + 수동 토큰 필터를 쓴다.

export const MOUNT_ATTRIBUTE = 'data-cp-mount' as const;

export type StampOptions = {
  readonly instances: readonly MountedInstance[];
  readonly sourceKey: string | null;
  readonly typeKey: string | null;
};

export type StampResult = {
  readonly targetKeySet: string[];
  readonly instanceTokens: string[];
  readonly componentToken: string | null;
  readonly stampedElements: number;
  readonly hasStampedInstance: boolean;
};

const addToken = (element: Element, token: string): boolean => {
  const existing = element.getAttribute(MOUNT_ATTRIBUTE);
  const tokens = existing === null || existing.length === 0 ? [] : existing.split(/\s+/);
  if (tokens.includes(token)) {
    return false;
  }
  tokens.push(token);
  element.setAttribute(MOUNT_ATTRIBUTE, tokens.filter((value) => value.length > 0).join(' '));
  return true;
};

/** 단일 DOM 요소에 `data-cp-mount` 토큰을 부여한다(이미 있으면 유지). */
export const stampElementToken = (element: Element, token: string): boolean =>
  addToken(element, token);

/**
 * instance: 동일 호출부(sourceKey) 마운트 인스턴스 전부에 순번 토큰.
 * component: 동일 Fiber type 인스턴스 전부에 단일 토큰.
 */
export const stampTargetKeys = (options: StampOptions): StampResult => {
  const instanceTokens: string[] = [];
  const targetKeySet = new Set<string>();
  let stampedElements = 0;
  let hasStampedInstance = false;

  const stamp = (instance: MountedInstance, token: string): boolean => {
    const element = firstHostElementOf(instance.fiber);
    if (element === null) {
      return false;
    }
    if (addToken(element, token)) {
      stampedElements += 1;
    }
    return true;
  };

  if (options.sourceKey !== null) {
    let ordinal = 0;
    for (const instance of options.instances) {
      if (instance.sourceKey !== options.sourceKey) {
        continue;
      }
      const token = mountTokenOf(options.sourceKey, ordinal);
      ordinal += 1;
      instanceTokens.push(token);
      targetKeySet.add(token);
      if (stamp(instance, token)) {
        hasStampedInstance = true;
      }
    }
  }

  let componentToken: string | null = null;
  if (options.typeKey !== null) {
    componentToken = componentTokenOf(options.typeKey);
    targetKeySet.add(componentToken);
    for (const instance of options.instances) {
      if (instance.typeKey === options.typeKey) {
        stamp(instance, componentToken);
      }
    }
  }

  return {
    targetKeySet: Array.from(targetKeySet),
    instanceTokens,
    componentToken,
    stampedElements,
    hasStampedInstance,
  };
};

/** 이전 Pick 이 남긴 스탬프 제거(NFR-04 — 해제 시 data-cp-* 제거). */
export const clearMountStamps = (doc: Document): void => {
  for (const element of Array.from(doc.querySelectorAll(`[${MOUNT_ATTRIBUTE}]`))) {
    element.removeAttribute(MOUNT_ATTRIBUTE);
  }
};

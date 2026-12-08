import type { FiberLike } from '../fiber/find-fiber';
import { ownerOf } from '../fiber/resolve-react-target';
import { firstHostElementOf } from './fiber-tree';

// FR-03 — Breadcrumb 층 재선택. ① componentChain 과 같은 owner 상향 순회로 layerIndex(0 = leaf)
// 위치 컴포넌트의 첫 호스트 요소를 찾는다. ① fiber 모듈은 수정하지 않고 최소 규칙만 재현한다.
// 순회는 읽기 전용이다(NFR-02).

const MAX_LAYER_DEPTH = 64;

/** Pick Fiber 에서 owner 체인을 layerIndex 만큼 상승한다(0 = 가장 가까운 owner). */
export const ownerAtLayer = (fiber: FiberLike, layerIndex: number): FiberLike | null => {
  if (!Number.isInteger(layerIndex) || layerIndex < 0) {
    return null;
  }
  let owner = ownerOf(fiber);
  let depth = 0;
  while (owner !== null && depth < layerIndex && depth < MAX_LAYER_DEPTH) {
    owner = ownerOf(owner);
    depth += 1;
  }
  return depth === layerIndex ? owner : null;
};

/** layerIndex 컴포넌트가 렌더링한 첫 호스트 요소. 없으면 null. */
export const layerElementOf = (fiber: FiberLike, layerIndex: number): Element | null => {
  const owner = ownerAtLayer(fiber, layerIndex);
  return owner === null ? null : firstHostElementOf(owner);
};

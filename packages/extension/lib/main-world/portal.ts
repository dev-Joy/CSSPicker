import type { FiberLike } from '../fiber/find-fiber';
import { componentNameOf } from '../fiber/resolve-react-target';
import { hash12, sourceKeyOfFiber } from './source-key';

// FR-10 · A3 — HostPortal(fiber.tag === 4) 경계 탐지.
// ① componentChain 은 owner 체인(leaf → ancestor)이므로, 경계 인덱스도 같은 순서로 산출한다.
// 중첩 Portal 은 끝까지 순회하며 경계마다 고유 portalGroupId 를 부여한다.

export const HOST_PORTAL_TAG = 4 as const;
const MAX_CHAIN = 10;
const MAX_PORTAL_WALK = 128;

export type PortalBoundary = {
  readonly index: number;
  readonly portalGroupId: string;
};

export type PortalScan = {
  readonly boundaryIndexes: number[];
  readonly boundaries: PortalBoundary[];
};

const ownerOf = (fiber: FiberLike): FiberLike | null => {
  if (fiber._debugOwner !== undefined) {
    return fiber._debugOwner;
  }
  for (let current = fiber.return ?? null; current !== null; current = current.return ?? null) {
    if (componentNameOf(current) !== null) {
      return current;
    }
  }
  return null;
};

/** child → owner 경로에 HostPortal 이 있으면 true(중첩 Portal 포함). */
const hasPortalBetween = (child: FiberLike, owner: FiberLike | null): boolean => {
  let current: FiberLike | null = child;
  for (let depth = 0; current !== null && depth < MAX_PORTAL_WALK; depth += 1) {
    if (current.tag === HOST_PORTAL_TAG) {
      return true;
    }
    if (owner !== null && current === owner) {
      return false;
    }
    // Portal 경계는 return 체인에 나타난다(_debugOwner 는 Portal 을 건너뛰므로 우선 사용하지 않는다).
    current = current.return ?? current._debugOwner ?? null;
  }
  return false;
};

export const collectPortalBoundaries = (fiber: FiberLike | null): PortalScan => {
  if (fiber === null) {
    return { boundaryIndexes: [], boundaries: [] };
  }
  const boundaries: PortalBoundary[] = [];
  let previous: FiberLike = fiber;
  let owner = ownerOf(previous);
  let groupSequence = 0;

  for (let index = 0; owner !== null && index < MAX_CHAIN; index += 1) {
    if (hasPortalBetween(previous, owner)) {
      groupSequence += 1;
      const groupId = `portal-${hash12(
        `${componentNameOf(owner) ?? 'unknown'}:${sourceKeyOfFiber(previous) ?? ''}:${index}:${groupSequence}`,
      )}`;
      boundaries.push({ index, portalGroupId: groupId });
    }
    previous = owner;
    owner = ownerOf(previous);
  }

  return {
    boundaryIndexes: boundaries.map((boundary) => boundary.index),
    boundaries,
  };
};

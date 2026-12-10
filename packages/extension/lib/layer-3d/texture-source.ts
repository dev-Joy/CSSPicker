import type { CaptureErrorKind } from './capture-sequence';
import { hasUsableCloneBundle } from './direct-transport';
import type { CloneFallbackReason, Layer3DCloneBundle } from './dom-clone-types';

// INT-20261209-165953 FR-03·FR-04·FR-06 — 노드별 텍스처 소스 판정과 원인 코드별 배지 문구(순수 함수).
// 우선순위: 복제 평면(clone) > 스크린샷 크롭(screenshot) > 외곽선(outline) — spec §6.2.

export const TEXTURE_SOURCES = ['clone', 'screenshot', 'outline'] as const;
export type TextureSource = (typeof TEXTURE_SOURCES)[number];

/** 사유 없이 복제 번들을 쓸 수 없는 두 경우(root 있는 평면 0개 / 번들 부재). */
export const CLONE_STATUS_EXTRA = ['clone-empty', 'clone-absent'] as const;

export type TextureUnavailableCode =
  | CaptureErrorKind
  | CloneFallbackReason
  | (typeof CLONE_STATUS_EXTRA)[number];

export type CloneStatus = CloneFallbackReason | (typeof CLONE_STATUS_EXTRA)[number] | 'usable';

const RETRY_LATER = '잠시 후 [스냅샷 갱신]으로 다시 캡처';
const CLONE_DOWNGRADE = '스크린샷 크롭 또는 외곽선으로 표시합니다';

export const TEXTURE_UNAVAILABLE_COPY: Readonly<
  Record<TextureUnavailableCode, { readonly label: string; readonly nextAction: string }>
> = {
  'capture-failed': { label: '캡처 실패', nextAction: RETRY_LATER },
  quota: { label: '호출 한도 초과', nextAction: RETRY_LATER },
  unsupported: { label: '지원되지 않는 탭', nextAction: RETRY_LATER },
  'target-tab-not-active': {
    label: '원본 탭 비활성',
    nextAction: '원본 탭을 활성화한 뒤 다시 캡처하세요',
  },
  'permission-expired': {
    label: '캡처 권한 만료',
    nextAction: '원본 탭에서 확장 아이콘을 눌러 권한을 다시 부여하세요',
  },
  'non-react': { label: 'React 페이지가 아님', nextAction: CLONE_DOWNGRADE },
  'react-version-below-18.2': { label: 'React 18.2 미만', nextAction: CLONE_DOWNGRADE },
  'budget-exceeded': { label: '복제 예산 초과', nextAction: CLONE_DOWNGRADE },
  'clone-error': { label: '복제 오류', nextAction: CLONE_DOWNGRADE },
  'clone-empty': { label: '복제 가능한 평면 없음', nextAction: CLONE_DOWNGRADE },
  'clone-absent': { label: '복제 번들 없음', nextAction: CLONE_DOWNGRADE },
};

/** 복제 번들이 사용 가능할 때 root 가 있는 평면의 nodeId 집합(E-03). 그 외는 빈 Set. */
export const clonedNodeIdsOf = (
  bundle: Layer3DCloneBundle | null | undefined,
): ReadonlySet<string> => {
  if (!hasUsableCloneBundle(bundle)) {
    return new Set<string>();
  }
  const ids = new Set<string>();
  for (const plane of bundle.planes) {
    if (plane.root !== undefined) {
      ids.add(plane.nodeId);
    }
  }
  return ids;
};

/** 노드 단위 텍스처 소스 — clone > screenshot > outline. */
export const textureSourceOf = (
  nodeId: string,
  cloned: ReadonlySet<string>,
  cropped: ReadonlySet<string> | ReadonlyMap<string, unknown>,
): TextureSource => {
  if (cloned.has(nodeId)) {
    return 'clone';
  }
  if (cropped.has(nodeId)) {
    return 'screenshot';
  }
  return 'outline';
};

/** 복제 번들 상태 — fallbackReason 우선, 번들 부재·root 평면 0개는 내부 코드로 구분한다. */
export const cloneStatusOf = (bundle: Layer3DCloneBundle | null | undefined): CloneStatus => {
  if (bundle === undefined || bundle === null) {
    return 'clone-absent';
  }
  if (bundle.fallbackReason !== undefined) {
    return bundle.fallbackReason;
  }
  return hasUsableCloneBundle(bundle) ? 'usable' : 'clone-empty';
};

export type TextureNotice = {
  readonly codes: readonly TextureUnavailableCode[];
  readonly text: string;
};

/**
 * 스테이지 단위 원인 배지(FR-06). 복제 불가 사유 → 캡처 오류 순으로 코드를 모으고, 0개면 null.
 * 특례: 캡처 오류만 있고 복제 번들이 undefined 이면 `clone-absent` 를 넣지 않는다(기존 시나리오 호환).
 * `outlineCount`·`totalCount` 가 주어지고 일부 노드만 외곽선이면 문구 앞머리를 "일부 레이어"로 구분한다.
 * 번들이 usable 이어도 `outlineNodeIds`(실제 외곽선 표시 노드) 중 plane 단위 `budget-exceeded` 가 있으면
 * `budget-exceeded` 를 추가한다(FR-06 — transparent-wrapper·collapsed·offscreen 은 면제).
 */
export const textureNoticeOf = (input: {
  readonly cloneBundle?: Layer3DCloneBundle | null;
  readonly baseScreenshotError?: CaptureErrorKind;
  readonly outlineCount?: number;
  readonly totalCount?: number;
  readonly outlineNodeIds?: ReadonlySet<string>;
}): TextureNotice | null => {
  const codes: TextureUnavailableCode[] = [];
  const status = cloneStatusOf(input.cloneBundle);
  const skipAbsent = input.cloneBundle === undefined && input.baseScreenshotError !== undefined;
  if (status !== 'usable' && !(status === 'clone-absent' && skipAbsent)) {
    codes.push(status);
  }
  const outlineIds = input.outlineNodeIds;
  if (
    status === 'usable' &&
    outlineIds !== undefined &&
    input.cloneBundle?.planes.some(
      (plane) => plane.skippedReason === 'budget-exceeded' && outlineIds.has(plane.nodeId),
    ) === true
  ) {
    codes.push('budget-exceeded');
  }
  if (input.baseScreenshotError !== undefined) {
    codes.push(input.baseScreenshotError);
  }
  const last = codes.at(-1);
  if (last === undefined) {
    return null;
  }
  const labels = codes.map((code) => TEXTURE_UNAVAILABLE_COPY[code].label);
  const partial =
    input.outlineCount !== undefined &&
    input.totalCount !== undefined &&
    input.outlineCount > 0 &&
    input.outlineCount < input.totalCount;
  const head = partial ? '일부 레이어 텍스처 없음' : '텍스처 없음';
  return {
    codes,
    text: `${head} — 외곽선으로 표시 (${labels.join(' · ')}) · ${TEXTURE_UNAVAILABLE_COPY[last].nextAction}`,
  };
};

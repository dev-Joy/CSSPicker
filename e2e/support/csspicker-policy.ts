import {
  formatSourceLocation,
  isProtectedArea,
  type PendingChange,
  type SourceLocation,
} from '@csspicker/shared';

// spec §6.3.3 판정 순서를 그대로 구현한 순수 정책 오라클(파일시스템 접근 없음 — ctx 주입).
// 데몬 반환값을 판정만 하며 제품 스키마·전이를 재정의하지 않는다(NFR-08).

export type PolicyContext = {
  readonly workspaceRoot: string;
  readonly exists: (path: string) => boolean;
  readonly realpath: (path: string) => string;
};

export type PolicyVerdict = {
  readonly id: string;
  readonly action: 'apply' | 'skip';
  readonly reason?: string;
  readonly lineDelta?: number;
  readonly resolvedLocation?: string;
};

const REASON = {
  protectedArea: '판단 필요 — 보호 영역',
  multipleMatches: '위치 검증 실패 — multiple-matches',
  beforeNull: '판단 필요 — before null·전략 불충분',
  manualReview: '판단 필요 — manual-review',
  duplicate: '중복',
  partialDuplicate: '판단 필요 — 부분 중복',
} as const;

const normalize = (path: string): string => {
  let normalized = path.replace(/\\/g, '/');
  normalized = normalized.replace(/^([A-Za-z]):/, (_, drive: string) => `${drive.toLowerCase()}:`);
  while (normalized.length > 1 && normalized.endsWith('/')) {
    normalized = normalized.slice(0, -1);
  }
  return normalized;
};

const isInside = (root: string, file: string): boolean => {
  const target = normalize(file);
  const base = normalize(root);
  if (target === base) {
    return true;
  }
  return target.startsWith(`${base}/`);
};

const locationText = (change: PendingChange): string => {
  const verification = change.verification;
  const location: SourceLocation = change.reactTarget.location;
  return formatSourceLocation({
    file: verification?.resolvedRelativeFile ?? location.file,
    line: verification?.resolvedLine ?? location.line,
    column: verification?.resolvedColumn ?? location.column,
  });
};

const resolvedKey = (change: PendingChange): string => {
  const verification = change.verification;
  return [
    verification?.resolvedFile ?? change.reactTarget.location.file,
    verification?.resolvedLine ?? change.reactTarget.location.line,
    verification?.resolvedColumn ?? change.reactTarget.location.column,
  ].join(':');
};

const targetUserNode = (change: PendingChange) =>
  change.reactTarget.componentChain.find((node) => node.isUserCode);

const verificationFailure = (
  change: PendingChange,
  ctx: PolicyContext,
): string | null => {
  const verification = change.verification;
  if (verification === undefined) {
    return '위치 검증 실패 — verification-missing';
  }
  if (verification.confidence === 'ambiguous') {
    const candidates =
      verification.candidateFiles === undefined || verification.candidateFiles.length === 0
        ? ''
        : ` (후보: ${verification.candidateFiles.join(', ')})`;
    return `위치 검증 실패 — ${verification.reason ?? 'ambiguous'}${candidates}`;
  }
  if (verification.resolvedFile === undefined || !ctx.exists(verification.resolvedFile)) {
    return `위치 검증 실패 — ${verification.reason ?? 'file-not-found'}`;
  }
  if (!isInside(ctx.workspaceRoot, verification.resolvedFile)) {
    return '위치 검증 실패 — path-outside-project-root';
  }
  const scope = change.reactTarget.scope;
  if (scope === 'component' || scope === 'slot') {
    const node = targetUserNode(change);
    if (node?.definitionLocation === undefined) {
      return '위치 검증 실패 — definition-location-unresolved';
    }
  }
  return null;
};

const classifyOne = (change: PendingChange, ctx: PolicyContext): PolicyVerdict => {
  const verification = change.verification;
  const resolved = verification?.resolvedFile;

  // #1 protected-area (warning 또는 realpath 기준)
  const protectedByWarning = (change.warnings ?? []).some((warning) => warning.code === 'protected-area');
  const protectedByPath =
    resolved !== undefined &&
    ctx.exists(resolved) &&
    isProtectedArea(ctx.realpath(resolved), ctx.workspaceRoot);
  if (protectedByWarning || protectedByPath) {
    return { id: change.id, action: 'skip', reason: REASON.protectedArea };
  }

  // #2 verification 부재/ambiguous/루트 밖·미존재/definitionLocation 부재
  const failure = verificationFailure(change, ctx);
  if (failure !== null) {
    return { id: change.id, action: 'skip', reason: failure };
  }

  // #3 anchored & matchCount !== 1
  if (verification !== undefined && verification.confidence === 'anchored' && verification.matchCount !== 1) {
    return { id: change.id, action: 'skip', reason: REASON.multipleMatches };
  }

  const location = change.reactTarget.location;
  const recommendedEdit = change.styleContext.recommendedEdit;

  // #4 before === null && (location unresolved || manual-review)
  if (
    change.changes.some((item) => item.before === null) &&
    (location.source === 'unresolved' || recommendedEdit === 'manual-review')
  ) {
    return { id: change.id, action: 'skip', reason: REASON.beforeNull };
  }

  // #5 manual-review (before 무관 — B-01 보수 정책)
  if (recommendedEdit === 'manual-review') {
    return { id: change.id, action: 'skip', reason: REASON.manualReview };
  }

  // #7 반영 후보
  return {
    id: change.id,
    action: 'apply',
    resolvedLocation: locationText(change),
    ...(verification?.confidence === 'anchored' && verification.lineDelta !== undefined
      ? { lineDelta: verification.lineDelta }
      : {}),
  };
};

/** §6.3.3 #1~#5 → #6 중복(위치·property) → #7 적용 순서로 전체 항목을 분류한다. */
export const classifyAll = (
  changes: readonly PendingChange[],
  ctx: PolicyContext,
): PolicyVerdict[] => {
  const base = new Map<string, PolicyVerdict>();
  for (const change of changes) {
    base.set(change.id, classifyOne(change, ctx));
  }

  // #6 동일 resolved 위치·동일 property 중복: createdAt 최신이 해당 property 를 대체한다.
  const candidates = changes.filter((change) => base.get(change.id)?.action === 'apply');
  const groups = new Map<string, PendingChange[]>();
  for (const change of candidates) {
    const key = resolvedKey(change);
    const list = groups.get(key) ?? [];
    list.push(change);
    groups.set(key, list);
  }

  for (const group of groups.values()) {
    if (group.length < 2) {
      continue;
    }
    const ordered = [...group].sort((left, right) => {
      const delta = right.createdAt.localeCompare(left.createdAt);
      return delta !== 0 ? delta : right.id.localeCompare(left.id);
    });
    const supersededProperties = new Set<string>();
    for (const change of ordered) {
      const properties = change.changes.map((item) => item.property);
      const allSuperseded = properties.every((property) => supersededProperties.has(property));
      if (allSuperseded) {
        base.set(change.id, { id: change.id, action: 'skip', reason: REASON.duplicate });
        continue;
      }
      const overlaps = properties.some((property) => supersededProperties.has(property));
      if (overlaps) {
        base.set(change.id, { id: change.id, action: 'skip', reason: REASON.partialDuplicate });
      }
      for (const property of properties) {
        supersededProperties.add(property);
      }
    }
  }

  return changes.map(
    (change) => base.get(change.id) ?? { id: change.id, action: 'skip', reason: '미분류' },
  );
};

export const classifyChange = (change: PendingChange, ctx: PolicyContext): PolicyVerdict =>
  classifyAll([change], ctx)[0] ?? { id: change.id, action: 'skip', reason: '미분류' };

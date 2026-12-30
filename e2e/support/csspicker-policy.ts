import {
  formatSourceLocation,
  isDomMovePendingChange,
  isProtectedArea,
  isTextChangePendingChange,
  type McpPendingChange,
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

export const REASON = {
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

const locationText = (change: PolicyChange): string => {
  const verification = change.verification;
  const location: SourceLocation = change.reactTarget.location;
  return formatSourceLocation({
    file: verification?.resolvedRelativeFile ?? location.file,
    line: verification?.resolvedLine ?? location.line,
    column: verification?.resolvedColumn ?? location.column,
  });
};

export const resolvedKey = (change: PolicyChange): string => {
  const verification = change.verification;
  return [
    verification?.resolvedFile ?? change.reactTarget.location.file,
    verification?.resolvedLine ?? change.reactTarget.location.line,
    verification?.resolvedColumn ?? change.reactTarget.location.column,
  ].join(':');
};

const targetUserNode = (change: PolicyChange) =>
  change.reactTarget.componentChain.find((node) => node.isUserCode);

const verificationFailure = (change: PolicyChange, ctx: PolicyContext): string | null => {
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

const classifyOne = (change: PolicyChange, ctx: PolicyContext): PolicyVerdict => {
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

  // dom_move·text_change 변경은 스타일 전용 규칙(#4~#5) 없이 #7 반영 후보로 분류한다.
  if (isDomMovePendingChange(change) || isTextChangePendingChange(change)) {
    return {
      id: change.id,
      action: 'apply',
      resolvedLocation: locationText(change),
      ...(verification?.confidence === 'anchored' && verification.lineDelta !== undefined
        ? { lineDelta: verification.lineDelta }
        : {}),
    };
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

type CandidateKind = 'properties' | 'styleRequestOnly' | 'other';

/** 데몬 원본(PendingChange.styleRequest)과 MCP view(McpPendingChange.userDesiredVisualResult)를 모두 입력으로 받는다(D-S6). */
type PolicyChange = PendingChange | McpPendingChange;

/** MCP view 는 styleRequest 를 userDesiredVisualResult 로만 노출한다(D-S6) — 두 표현을 모두 읽는다. */
const styleRequestText = (change: PolicyChange): string => {
  if ('styleRequest' in change && change.styleRequest !== undefined) {
    return change.styleRequest;
  }
  if ('userDesiredVisualResult' in change) {
    return change.userDesiredVisualResult?.text ?? '';
  }
  return '';
};

const kindOf = (change: PolicyChange): CandidateKind => {
  if (isDomMovePendingChange(change) || isTextChangePendingChange(change)) {
    return 'other';
  }
  if (change.changes.length > 0) {
    return 'properties';
  }
  if (change.rawCss !== undefined && change.rawCss.length > 0) {
    return 'other';
  }
  if (styleRequestText(change).trim() !== '') {
    return 'styleRequestOnly';
  }
  return 'other';
};

/** §6.3.3 #1~#5 → #6 중복(위치·property·styleRequest) → #7 적용 순서로 전체 항목을 분류한다. */
export const classifyAll = (
  changes: readonly PolicyChange[],
  ctx: PolicyContext,
): PolicyVerdict[] => {
  const base = new Map<string, PolicyVerdict>();
  for (const change of changes) {
    base.set(change.id, classifyOne(change, ctx));
  }

  // #6 동일 resolved 위치 중복: createdAt 최신 항목이 이전 항목을 대체한다.
  // 대체 판정은 동일 위치 내 교차 항목까지 적용한다(최신 styleRequest 단독 → 이전 property 대체,
  // 최신 property → 이전 styleRequest 단독은 대체하지 않음 — 비대칭).
  // groups 대상에서 'other'(changes·styleRequest 전무 — rawCss 단독 항목 포함)를 제외하는 이유는
  // changes 가 빈 항목이 props.every(...) 공허참으로 '중복' 오판되는 것을 막기 위함이다.
  // rawCss 단독 항목은 styleRequest 보다 우선해 'other' 로 판정되어 #6 그룹화에서 제외된다.
  // INT-20261206-005538 D-03·FR-10 의 changes 우선순위는 동일 항목 내 필드 우선순위라
  // #6 의 교차 항목 대체 근거가 아니다.
  type StylePolicyChange = Exclude<
    PolicyChange,
    { readonly kind: 'dom_move' } | { readonly kind: 'text_change' }
  >;
  const candidates = changes.filter(
    (change): change is StylePolicyChange =>
      !isDomMovePendingChange(change) &&
      !isTextChangePendingChange(change) &&
      base.get(change.id)?.action === 'apply' &&
      kindOf(change) !== 'other',
  );
  const groups = new Map<string, StylePolicyChange[]>();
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
    // 동일 createdAt 은 입력 순서상 뒤 항목을 우선한다(reverse 후 안정 정렬).
    const ordered = [...group]
      .reverse()
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
    const supersededProps = new Set<string>();
    let newerStyleRequestSeen = false;
    for (const change of ordered) {
      const kind = kindOf(change);
      if (kind === 'styleRequestOnly') {
        if (newerStyleRequestSeen) {
          base.set(change.id, { id: change.id, action: 'skip', reason: REASON.duplicate });
        } else {
          newerStyleRequestSeen = true;
        }
        continue;
      }
      const props = [...new Set(change.changes.map((item) => item.property))];
      const allSuperseded =
        newerStyleRequestSeen ||
        props.every((prop) => supersededProps.has(prop));
      if (allSuperseded) {
        base.set(change.id, { id: change.id, action: 'skip', reason: REASON.duplicate });
        continue;
      }
      const overlaps = props.some((prop) => supersededProps.has(prop));
      if (overlaps) {
        base.set(change.id, { id: change.id, action: 'skip', reason: REASON.partialDuplicate });
      }
      for (const prop of props) {
        supersededProps.add(prop);
      }
    }
  }

  return changes.map(
    (change) => base.get(change.id) ?? { id: change.id, action: 'skip', reason: '미분류' },
  );
};

export const classifyChange = (change: PolicyChange, ctx: PolicyContext): PolicyVerdict =>
  classifyAll([change], ctx)[0] ?? { id: change.id, action: 'skip', reason: '미분류' };

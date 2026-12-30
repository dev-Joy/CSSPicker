import { MAX_TEXT_CHANGE_BEFORE_LENGTH, type TextChangeOrigin } from '@csspicker/shared';
import { findFiber, type FiberLike } from '../fiber/find-fiber';

// INT-20261225-011038 FR-8·FR-9·FR-11·FR-13·FR-14·FR-15·FR-16·FR-18
// 문서당 1건의 텍스트 노드 data 미리보기를 관리한다. innerHTML·textContent 대입을 쓰지 않는다(NFR-6).

export type TextTargetRejectReason =
  | 'input-not-supported'
  | 'no-text-node'
  | 'multiple-text-nodes'
  | 'too-long';

export type TextTargetInspection =
  | {
      readonly ok: true;
      readonly node: Text;
      readonly originalCore: string;
      readonly currentCore: string;
      readonly leading: string;
      readonly trailing: string;
      readonly origin: TextChangeOrigin;
    }
  | {
      readonly ok: false;
      readonly reason: TextTargetRejectReason;
      readonly message: string;
    };

export type InspectTextTargetOptions = {
  readonly instanceCount?: number | null;
};

export type ApplyTextPreviewOptions = {
  readonly element: Element;
  readonly after: string;
  readonly savedAfter?: string | null;
  readonly instanceCount?: number | null;
  readonly onExternalReset?: () => void;
};

export type ApplyTextPreviewResult =
  | {
      readonly ok: true;
      readonly before: string;
      readonly after: string;
      readonly origin: TextChangeOrigin;
    }
  | {
      readonly ok: false;
      readonly reason: TextTargetRejectReason;
      readonly message: string;
    };

export type ShowSavedTextPreviewOptions = {
  readonly element: Element;
  readonly after: string;
  readonly instanceCount?: number | null;
  readonly onExternalReset?: () => void;
};

type ActiveTextPreview = {
  readonly element: Element;
  readonly node: Text;
  readonly leading: string;
  readonly trailing: string;
  readonly originalData: string;
  readonly originalCore: string;
  savedData: string | null;
  previewData: string;
  observer: MutationObserver | null;
  selfMutating: boolean;
  onExternalReset?: () => void;
};

const FORM_INPUT_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
const SKIPPED_SUBTREE_TAGS = new Set(['svg', 'script', 'style', 'noscript']);
const MAX_LIST_KEY_WALK_DEPTH = 4;

const TEXT_TARGET_MESSAGES: Readonly<Record<TextTargetRejectReason, string>> = {
  'input-not-supported': '입력란의 글자는 바꿀 수 없습니다',
  'no-text-node': '바꿀 글자가 없습니다. 글자가 있는 안쪽 요소를 선택하세요',
  'multiple-text-nodes':
    '글자 덩어리가 둘 이상이라 바꿀 수 없습니다. 글자만 있는 안쪽 요소를 선택하세요',
  'too-long': `이전 글자가 ${MAX_TEXT_CHANGE_BEFORE_LENGTH}자를 넘어 바꿀 수 없습니다`,
};

const activeByDoc = new WeakMap<Document, ActiveTextPreview>();

const splitEdgeSpaces = (
  raw: string,
): { readonly leading: string; readonly core: string; readonly trailing: string } => {
  const match = /^(\s*)([\s\S]*?)(\s*)$/.exec(raw);
  return {
    leading: match?.[1] ?? '',
    core: match?.[2] ?? raw,
    trailing: match?.[3] ?? '',
  };
};

const collectNonEmptyTextNodes = (root: Element): Text[] => {
  const found: Text[] = [];
  const walk = (node: Node): void => {
    for (let child = node.firstChild; child !== null; child = child.nextSibling) {
      if (child.nodeType === 3) {
        const textNode = child as Text;
        if (textNode.data.trim().length > 0) {
          found.push(textNode);
          if (found.length > 1) {
            return;
          }
        }
      } else if (child.nodeType === 1) {
        const el = child as Element;
        if (SKIPPED_SUBTREE_TAGS.has(el.localName.toLowerCase())) {
          continue;
        }
        walk(el);
        if (found.length > 1) {
          return;
        }
      }
    }
  };
  walk(root);
  return found;
};

const hasReactListKey = (element: Element): boolean => {
  const found = findFiber(element);
  if (found === null) {
    return false;
  }
  let current: FiberLike | null = found.fiber;
  for (let depth = 0; current !== null && depth <= MAX_LIST_KEY_WALK_DEPTH; depth += 1) {
    if (current.key !== null && current.key !== undefined) {
      return true;
    }
    current = current.return ?? null;
  }
  return false;
};

export const inspectTextTarget = (
  element: Element,
  options?: InspectTextTargetOptions,
): TextTargetInspection => {
  if (FORM_INPUT_TAGS.has(element.tagName.toUpperCase())) {
    return {
      ok: false,
      reason: 'input-not-supported',
      message: TEXT_TARGET_MESSAGES['input-not-supported'],
    };
  }

  const nodes = collectNonEmptyTextNodes(element);
  if (nodes.length === 0) {
    return {
      ok: false,
      reason: 'no-text-node',
      message: TEXT_TARGET_MESSAGES['no-text-node'],
    };
  }
  if (nodes.length > 1) {
    return {
      ok: false,
      reason: 'multiple-text-nodes',
      message: TEXT_TARGET_MESSAGES['multiple-text-nodes'],
    };
  }

  const node = nodes[0] as Text;
  const doc = element.ownerDocument;
  const active = doc !== null ? activeByDoc.get(doc) : undefined;
  const isTrackedActive =
    active !== undefined &&
    active.node === node &&
    node.isConnected &&
    node.data === active.previewData;

  const { leading, core: currentCore, trailing } = splitEdgeSpaces(node.data);
  const originalCore = isTrackedActive ? active.originalCore : currentCore;
  const resolvedLeading = isTrackedActive ? active.leading : leading;
  const resolvedTrailing = isTrackedActive ? active.trailing : trailing;

  if (originalCore.length > MAX_TEXT_CHANGE_BEFORE_LENGTH) {
    return {
      ok: false,
      reason: 'too-long',
      message: TEXT_TARGET_MESSAGES['too-long'],
    };
  }

  const origin: TextChangeOrigin =
    (options?.instanceCount != null && options.instanceCount >= 2) || hasReactListKey(element)
      ? 'list-data'
      : 'unknown';

  return {
    ok: true,
    node,
    originalCore,
    currentCore,
    leading: resolvedLeading,
    trailing: resolvedTrailing,
    origin,
  };
};

export const readOriginalCoreText = (doc: Document, element: Element): string | null => {
  const active = activeByDoc.get(doc);
  if (
    active !== undefined &&
    active.element === element &&
    active.node.isConnected &&
    active.node.data === active.previewData
  ) {
    return active.originalCore;
  }
  const inspected = inspectTextTarget(element);
  return inspected.ok ? inspected.originalCore : null;
};

const detachObserver = (active: ActiveTextPreview): void => {
  if (active.observer !== null) {
    active.observer.disconnect();
    active.observer = null;
  }
};

const writePreviewData = (active: ActiveTextPreview, nextData: string): void => {
  active.selfMutating = true;
  try {
    active.node.data = nextData;
    active.observer?.takeRecords();
  } finally {
    active.selfMutating = false;
  }
};

const attachObserver = (doc: Document, active: ActiveTextPreview): void => {
  detachObserver(active);
  const ObserverCtor = doc.defaultView?.MutationObserver ?? globalThis.MutationObserver;
  if (typeof ObserverCtor !== 'function') {
    return;
  }
  const observer = new ObserverCtor((records) => {
    if (active.selfMutating || activeByDoc.get(doc) !== active) {
      return;
    }
    const affected =
      !active.node.isConnected ||
      !active.element.isConnected ||
      records.some(
        (record) =>
          (record.type === 'characterData' && record.target === active.node) ||
          (record.type === 'childList' &&
            Array.from(record.removedNodes).some(
              (removed) =>
                removed === active.node ||
                removed === active.element ||
                removed.contains(active.node) ||
                removed.contains(active.element),
            )),
      );
    if (!affected) {
      return;
    }
    detachObserver(active);
    activeByDoc.delete(doc);
    active.onExternalReset?.();
  });
  observer.observe(active.element, { characterData: true, childList: true, subtree: true });
  let ancestor: Node | null = active.element.parentNode;
  while (ancestor !== null) {
    observer.observe(ancestor, { childList: true });
    ancestor = ancestor.parentNode;
  }
  active.observer = observer;
};

const applyInternal = (
  doc: Document,
  options: {
    readonly element: Element;
    readonly after: string;
    readonly savedAfter: string | null;
    readonly instanceCount?: number | null;
    readonly onExternalReset?: () => void;
  },
): ApplyTextPreviewResult => {
  const existing = activeByDoc.get(doc);
  if (existing !== undefined && existing.element !== options.element) {
    revertTextPreview(doc, 'original');
  }

  const current = activeByDoc.get(doc);
  if (
    current !== undefined &&
    current.element === options.element &&
    current.node.isConnected &&
    current.node.data === current.previewData
  ) {
    const inspected = inspectTextTarget(options.element, {
      instanceCount: options.instanceCount,
    });
    if (!inspected.ok) {
      return inspected;
    }
    const previewData = `${current.leading}${options.after}${current.trailing}`;
    current.savedData =
      options.savedAfter === null ? null : `${current.leading}${options.savedAfter}${current.trailing}`;
    current.previewData = previewData;
    current.onExternalReset = options.onExternalReset;
    writePreviewData(current, previewData);
    attachObserver(doc, current);
    return {
      ok: true,
      before: current.originalCore,
      after: options.after,
      origin: inspected.origin,
    };
  }

  if (current !== undefined) {
    detachObserver(current);
    activeByDoc.delete(doc);
  }

  const inspected = inspectTextTarget(options.element, {
    instanceCount: options.instanceCount,
  });
  if (!inspected.ok) {
    return inspected;
  }

  const originalData = inspected.node.data;
  const previewData = `${inspected.leading}${options.after}${inspected.trailing}`;
  const savedData =
    options.savedAfter === null
      ? null
      : `${inspected.leading}${options.savedAfter}${inspected.trailing}`;

  const active: ActiveTextPreview = {
    element: options.element,
    node: inspected.node,
    leading: inspected.leading,
    trailing: inspected.trailing,
    originalData,
    originalCore: inspected.originalCore,
    savedData,
    previewData,
    observer: null,
    selfMutating: false,
    ...(options.onExternalReset === undefined ? {} : { onExternalReset: options.onExternalReset }),
  };

  activeByDoc.set(doc, active);
  writePreviewData(active, previewData);
  attachObserver(doc, active);

  return {
    ok: true,
    before: inspected.originalCore,
    after: options.after,
    origin: inspected.origin,
  };
};

export const applyTextPreview = (
  doc: Document,
  options: ApplyTextPreviewOptions,
): ApplyTextPreviewResult =>
  applyInternal(doc, {
    element: options.element,
    after: options.after,
    savedAfter: options.savedAfter ?? null,
    instanceCount: options.instanceCount,
    ...(options.onExternalReset === undefined ? {} : { onExternalReset: options.onExternalReset }),
  });

export const showSavedTextPreview = (
  doc: Document,
  options: ShowSavedTextPreviewOptions,
): ApplyTextPreviewResult =>
  applyInternal(doc, {
    element: options.element,
    after: options.after,
    savedAfter: options.after,
    instanceCount: options.instanceCount,
    ...(options.onExternalReset === undefined ? {} : { onExternalReset: options.onExternalReset }),
  });

export const isTextPreviewActive = (doc: Document): boolean => activeByDoc.has(doc);

export const isTextPreviewIntact = (doc: Document, element?: Element | null): boolean => {
  const active = activeByDoc.get(doc);
  return (
    active !== undefined &&
    active.element.isConnected &&
    active.node.isConnected &&
    active.node.data === active.previewData &&
    (element == null || active.element === element)
  );
};

export const clearSavedTextPreview = (doc: Document): void => {
  const active = activeByDoc.get(doc);
  if (active !== undefined) {
    active.savedData = null;
  }
};

export const revertTextPreview = (doc: Document, mode: 'cancel' | 'original'): boolean => {
  const active = activeByDoc.get(doc);
  if (active === undefined) {
    return false;
  }

  detachObserver(active);
  const canRestore = active.node.isConnected && active.node.data === active.previewData;

  if (mode === 'cancel' && active.savedData !== null) {
    if (!canRestore) {
      activeByDoc.delete(doc);
      return false;
    }
    const targetData = active.savedData;
    active.previewData = targetData;
    active.onExternalReset = undefined;
    writePreviewData(active, targetData);
    attachObserver(doc, active);
    return true;
  }

  activeByDoc.delete(doc);
  if (!canRestore) {
    return false;
  }
  active.node.data = active.originalData;
  return true;
};

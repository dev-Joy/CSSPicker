import { useCallback, useEffect, useRef, useState } from 'react';
import { TextChangeSchema, type TextChange, type TextChangeOrigin } from '@csspicker/shared';
import { deriveTextItem, savedTextItemOf } from '../edit-store/state-items';
import type { DraftPatch, EditAction, EditItem } from '../edit-store/types';
import { newChangeId } from '../ids/uuid';
import { defaultTimers, type TimerApi } from '../messages/runtime';
import {
  applyTextPreview,
  clearSavedTextPreview,
  inspectTextTarget,
  isTextPreviewIntact,
  readOriginalCoreText,
  revertTextPreview,
  showSavedTextPreview,
} from '../preview/text-preview';
import {
  STYLE_REQUEST_DEBOUNCE_MS,
  type StyleRequestPreviewController,
} from '../style-request/use-style-request-preview';
import {
  matchesCurrentText,
  parseTextRequest,
  type ParsedTextRequest,
} from './parse-text-request';

// INT-20261225-011038 FR-4·FR-7·FR-15·FR-16·FR-17·FR-23·FR-24·FR-29·FR-30
// 스타일 미리보기 훅을 감싸 글자 구절을 먼저 분리하고, stylePreview 에는 나머지 문장(styleText)만 전달한다.

export type TextRequestPreviewStatus = 'applied' | 'error' | 'reset' | 'state-blocked';

export type TextRequestPreviewState = {
  readonly active: boolean;
  readonly status: TextRequestPreviewStatus;
  readonly before?: string;
  readonly after?: string;
  readonly origin?: TextChangeOrigin;
  readonly hasNewline?: boolean;
  readonly message?: string;
  readonly isUnsaved?: boolean;
  readonly notice?: string;
};

export type UseTextRequestOptions = {
  readonly doc: Document;
  readonly selectedDraft: EditItem | null;
  readonly items: readonly EditItem[];
  readonly pickedElement: Element | null;
  readonly stylePreview: StyleRequestPreviewController;
  readonly updateDraft: (changeId: string, patch: DraftPatch) => void;
  readonly dispatch: (action: EditAction) => void;
  readonly timers?: TimerApi;
};

export type TextRequestController = {
  readonly state: TextRequestPreviewState | null;
  apply(value: string): void;
  schedule(value: string): void;
  requestAi(value: string): void;
  cancel(): void;
  confirm(): void;
  clearActive(): void;
  clearState(): void;
};

type ActiveTextEntry = {
  readonly changeId: string;
  readonly rawText: string;
  readonly styleText: string;
  readonly before: string;
  readonly after: string;
  readonly origin: TextChangeOrigin;
  readonly phrase: string;
  readonly resetByApp: boolean;
  readonly isRevertToOriginal: boolean;
};

const TEXT_MESSAGES = {
  repick: '요소를 다시 선택하세요',
  stateBlocked: '기본 상태에서만 글자를 바꿀 수 있습니다',
  resetByApp: '화면이 다시 그려져 미리보기가 풀렸습니다',
  sameText: '현재 글자와 같아 변경할 내용이 없습니다',
  savedWhileAiGenerating: '글자만 저장했어요. 스타일은 결과가 나온 뒤 확정하세요',
} as const;

export const useTextRequest = (options: UseTextRequestOptions): TextRequestController => {
  const [state, setState] = useState<TextRequestPreviewState | null>(null);

  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  });

  const timerRef = useRef<{ readonly timers: TimerApi; readonly handle: unknown } | null>(null);
  const rawValueRef = useRef('');
  const previewedRawRef = useRef('');
  const activeTextRef = useRef<ActiveTextEntry | null>(null);

  const cancelTimer = useCallback((): void => {
    const pending = timerRef.current;
    if (pending !== null) {
      pending.timers.clearTimeout(pending.handle);
      timerRef.current = null;
    }
  }, []);

  const applyTextNow = useCallback(
    (rawValue: string): { readonly parsed: ParsedTextRequest; readonly styleText: string } | null => {
      cancelTimer();
      rawValueRef.current = rawValue;
      const { doc, selectedDraft: draft, items, pickedElement } = optionsRef.current;
      if (draft === null) {
        activeTextRef.current = null;
        setState(null);
        return null;
      }

      const parsed = parseTextRequest(rawValue);
      previewedRawRef.current = rawValue.trim();

      if (parsed.kind === 'none') {
        revertTextPreview(doc, 'cancel');
        activeTextRef.current = null;
        setState(null);
        return { parsed, styleText: parsed.styleText };
      }

      if (parsed.kind === 'error') {
        revertTextPreview(doc, 'cancel');
        activeTextRef.current = null;
        setState({
          active: false,
          status: 'error',
          message: parsed.message,
        });
        return { parsed, styleText: parsed.styleText };
      }

      const itemState = draft.styleContext.pseudoState ?? 'default';
      if (itemState !== 'default') {
        revertTextPreview(doc, 'cancel');
        activeTextRef.current = null;
        setState({
          active: false,
          status: 'state-blocked',
          message: TEXT_MESSAGES.stateBlocked,
        });
        return { parsed, styleText: parsed.styleText };
      }

      if (pickedElement === null || !pickedElement.isConnected) {
        activeTextRef.current = null;
        setState({
          active: false,
          status: 'error',
          message: TEXT_MESSAGES.repick,
        });
        return { parsed, styleText: parsed.styleText };
      }

      const inspected = inspectTextTarget(pickedElement, { instanceCount: draft.instanceCount });
      if (!inspected.ok) {
        revertTextPreview(doc, 'cancel');
        activeTextRef.current = null;
        setState({
          active: false,
          status: 'error',
          message: inspected.message,
        });
        return { parsed, styleText: parsed.styleText };
      }

      const savedItem = savedTextItemOf(items, draft, inspected.originalCore);
      const savedAfter = savedItem?.textChange?.after ?? null;

      if (parsed.expectedBefore !== undefined) {
        const quoted = parsed.expectedBeforeQuoted === true;
        const matched =
          matchesCurrentText(parsed.expectedBefore, inspected.currentCore, quoted) ||
          matchesCurrentText(parsed.expectedBefore, inspected.originalCore, quoted) ||
          (savedAfter !== null && matchesCurrentText(parsed.expectedBefore, savedAfter, quoted));
        if (!matched) {
          revertTextPreview(doc, 'cancel');
          activeTextRef.current = null;
          const shown = savedAfter ?? inspected.originalCore;
          setState({
            active: false,
            status: 'error',
            message: `현재 글자("${shown}")와 달라 적용하지 않았습니다`,
          });
          return { parsed, styleText: parsed.styleText };
        }
      }

      const isRevertToOriginal = savedAfter !== null && parsed.after === inspected.originalCore;
      if (!isRevertToOriginal && parsed.after === (savedAfter ?? inspected.originalCore)) {
        revertTextPreview(doc, 'cancel');
        activeTextRef.current = null;
        setState({
          active: false,
          status: 'error',
          message: TEXT_MESSAGES.sameText,
        });
        return { parsed, styleText: parsed.styleText };
      }

      const applied = applyTextPreview(doc, {
        element: pickedElement,
        after: parsed.after,
        savedAfter,
        instanceCount: draft.instanceCount,
        onExternalReset: () => {
          const current = activeTextRef.current;
          if (current !== null && current.changeId === draft.changeId) {
            activeTextRef.current = { ...current, resetByApp: true };
          }
          setState({
            active: false,
            status: 'reset',
            message: TEXT_MESSAGES.resetByApp,
          });
        },
      });

      if (!applied.ok) {
        activeTextRef.current = null;
        setState({
          active: false,
          status: 'error',
          message: applied.message,
        });
        return { parsed, styleText: parsed.styleText };
      }

      activeTextRef.current = {
        changeId: draft.changeId,
        rawText: rawValue.trim(),
        styleText: parsed.styleText,
        before: applied.before,
        after: parsed.after,
        origin: applied.origin,
        phrase: parsed.phrase,
        resetByApp: false,
        isRevertToOriginal,
      };
      setState({
        active: true,
        status: 'applied',
        before: applied.before,
        after: parsed.after,
        origin: applied.origin,
        hasNewline: parsed.hasNewline,
      });
      return { parsed, styleText: parsed.styleText };
    },
    [cancelTimer],
  );

  const apply = useCallback(
    (value: string): void => {
      const result = applyTextNow(value);
      optionsRef.current.stylePreview.apply(result?.styleText ?? '');
    },
    [applyTextNow],
  );

  const schedule = useCallback(
    (value: string): void => {
      rawValueRef.current = value;
      cancelTimer();
      const parsed = parseTextRequest(value);
      optionsRef.current.stylePreview.schedule(parsed.styleText);

      if (value.trim().length === 0) {
        revertTextPreview(optionsRef.current.doc, 'cancel');
        activeTextRef.current = null;
        previewedRawRef.current = '';
        setState(null);
        return;
      }

      if (value.trim() !== previewedRawRef.current) {
        setState((prev) => (prev?.isUnsaved ? { ...prev, isUnsaved: false } : prev));
      }

      const timers = optionsRef.current.timers ?? defaultTimers;
      const handle = timers.setTimeout(() => {
        timerRef.current = null;
        applyTextNow(value);
      }, STYLE_REQUEST_DEBOUNCE_MS);
      timerRef.current = { timers, handle };
    },
    [applyTextNow, cancelTimer],
  );

  const requestAi = useCallback(
    (value: string): void => {
      const result = applyTextNow(value);
      const styleText = result?.styleText ?? '';
      if (styleText.trim().length > 0) {
        optionsRef.current.stylePreview.requestAi(styleText);
      }
    },
    [applyTextNow],
  );

  const cancel = useCallback((): void => {
    cancelTimer();
    revertTextPreview(optionsRef.current.doc, 'cancel');
    activeTextRef.current = null;
    setState(null);
    optionsRef.current.stylePreview.cancel();
  }, [cancelTimer]);

  const confirm = useCallback((): void => {
    const {
      doc,
      selectedDraft: draft,
      items,
      pickedElement,
      stylePreview,
      updateDraft,
      dispatch,
    } = optionsRef.current;
    if (draft === null) {
      return;
    }

    const rawForConfirm = draft.styleRequest ?? rawValueRef.current;
    const currentRaw = rawForConfirm.trim();
    const hasPendingTimer = timerRef.current !== null;
    const parsedNow = parseTextRequest(rawForConfirm);

    // FR-17 (AC-27): 입력란 문장이 미리 본 것과 다르면 첫 확정은 글자·스타일 모두 미리보기만 한다.
    if (
      parsedNow.kind !== 'none' &&
      (hasPendingTimer || currentRaw !== previewedRawRef.current)
    ) {
      const result = applyTextNow(rawForConfirm);
      stylePreview.apply(result?.styleText ?? '');
      setState((prev) =>
        prev === null
          ? { active: false, status: 'error', isUnsaved: true }
          : { ...prev, isUnsaved: true },
      );
      return;
    }

    if (parsedNow.kind === 'none' && activeTextRef.current !== null) {
      cancelTimer();
      revertTextPreview(doc, 'cancel');
      activeTextRef.current = null;
      setState(null);
      if (hasPendingTimer) {
        stylePreview.apply(parsedNow.styleText);
        setState({ active: false, status: 'error', isUnsaved: true });
        return;
      }
    }

    const activeText = activeTextRef.current;
    if (activeText === null || activeText.changeId !== draft.changeId) {
      cancelTimer();
      if (stylePreview.confirm()) {
        setState(null);
      }
      return;
    }

    // FR-16 (AC-27): 앱 재렌더로 풀렸거나 DOM·텍스트가 동기 변경됐으면 저장하지 않는다.
    if (activeText.resetByApp || !isTextPreviewIntact(doc, pickedElement)) {
      if (!activeText.resetByApp) {
        activeTextRef.current = { ...activeText, resetByApp: true };
      }
      setState({
        active: false,
        status: 'reset',
        message: TEXT_MESSAGES.resetByApp,
      });
      return;
    }

    // FR-24 (AC-26): 비기본 상태에서는 글자를 저장하지 않는다.
    if ((draft.styleContext.pseudoState ?? 'default') !== 'default') {
      setState({
        active: false,
        status: 'state-blocked',
        message: TEXT_MESSAGES.stateBlocked,
      });
      stylePreview.confirm();
      return;
    }

    const isStyleGenerating = stylePreview.state?.llm?.phase === 'generating';
    const existing = savedTextItemOf(items, draft, activeText.before);

    if (activeText.isRevertToOriginal) {
      if (existing !== undefined) {
        dispatch({ type: 'item/remove', changeId: existing.changeId });
      }
      revertTextPreview(doc, 'original');
    } else {
      const textChange: TextChange = {
        before: existing?.textChange?.before ?? activeText.before,
        after: activeText.after,
        origin: activeText.origin,
      };
      const validated = TextChangeSchema.safeParse(textChange);
      if (!validated.success) {
        setState({
          active: false,
          status: 'error',
          message: '글자 변경을 저장할 수 없습니다',
        });
        return;
      }
      if (existing !== undefined) {
        updateDraft(existing.changeId, { textChange: validated.data });
      } else {
        dispatch({
          type: 'draft/add',
          item: deriveTextItem(draft, validated.data, newChangeId()),
        });
      }
      if (pickedElement !== null && pickedElement.isConnected) {
        showSavedTextPreview(doc, {
          element: pickedElement,
          after: validated.data.after,
          instanceCount: draft.instanceCount,
        });
      }
    }

    updateDraft(draft.changeId, { styleRequest: activeText.styleText, textPhrase: null });
    rawValueRef.current = activeText.styleText;
    previewedRawRef.current = activeText.styleText.trim();
    activeTextRef.current = null;

    if (isStyleGenerating) {
      setState({
        active: false,
        status: 'applied',
        notice: TEXT_MESSAGES.savedWhileAiGenerating,
      });
      return;
    }

    setState(null);
    stylePreview.confirm();
  }, [applyTextNow, cancelTimer]);

  const clearActive = useCallback((): void => {
    cancelTimer();
    activeTextRef.current = null;
    rawValueRef.current = '';
    previewedRawRef.current = '';
    setState(null);
    revertTextPreview(optionsRef.current.doc, 'original');
    optionsRef.current.stylePreview.clearActive();
  }, [cancelTimer]);

  const clearState = useCallback((): void => {
    cancelTimer();
    activeTextRef.current = null;
    setState(null);
  }, [cancelTimer]);

  // 선택 요소 전환 시 기존 미리보기 복원 + 재선택 요소의 저장된 글자 복원(FR-24 · AC-24)
  const selectedChangeId = options.selectedDraft?.changeId ?? null;
  const pickedElement = options.pickedElement;
  const lastSelectionRef = useRef<{
    readonly changeId: string | null;
    readonly element: Element | null;
  }>({ changeId: selectedChangeId, element: pickedElement });

  useEffect(() => {
    const prev = lastSelectionRef.current;
    if (prev.changeId === selectedChangeId && prev.element === pickedElement) {
      return;
    }
    lastSelectionRef.current = { changeId: selectedChangeId, element: pickedElement };
    cancelTimer();
    activeTextRef.current = null;
    setState(null);
    const { doc, selectedDraft: draft, items } = optionsRef.current;
    revertTextPreview(doc, 'original');
    rawValueRef.current = draft?.styleRequest ?? '';
    previewedRawRef.current = '';

    if (
      draft !== null &&
      pickedElement !== null &&
      pickedElement.isConnected &&
      (draft.styleContext.pseudoState ?? 'default') === 'default'
    ) {
      const orig = readOriginalCoreText(doc, pickedElement);
      const saved = savedTextItemOf(items, draft, orig ?? undefined);
      if (saved?.textChange !== undefined) {
        showSavedTextPreview(doc, {
          element: pickedElement,
          after: saved.textChange.after,
          instanceCount: draft.instanceCount,
        });
      }
    }
  }, [selectedChangeId, pickedElement, cancelTimer]);

  // 저장된 글자 항목이 외부(Undo/Remove/Reset)로 실제 삭제되면 현재 선택 요소만 원복·동기화한다(FR-15 · §7-12)
  const currentSavedAfter =
    options.selectedDraft !== null && options.pickedElement !== null
      ? (savedTextItemOf(
          options.items,
          options.selectedDraft,
          readOriginalCoreText(options.doc, options.pickedElement) ?? undefined,
        )?.textChange?.after ?? null)
      : null;
  const lastSavedRef = useRef<{
    readonly changeId: string | null;
    readonly element: Element | null;
    readonly savedAfter: string | null;
  }>({
    changeId: selectedChangeId,
    element: pickedElement,
    savedAfter: currentSavedAfter,
  });

  useEffect(() => {
    const prev = lastSavedRef.current;
    lastSavedRef.current = {
      changeId: selectedChangeId,
      element: pickedElement,
      savedAfter: currentSavedAfter,
    };
    if (
      prev.changeId !== selectedChangeId ||
      prev.element !== pickedElement ||
      prev.savedAfter === null ||
      currentSavedAfter !== null
    ) {
      return;
    }
    const active = activeTextRef.current;
    if (active === null || active.isRevertToOriginal) {
      revertTextPreview(optionsRef.current.doc, 'original');
      if (active !== null) {
        activeTextRef.current = null;
        setState(null);
      }
      return;
    }
    clearSavedTextPreview(optionsRef.current.doc);
  }, [selectedChangeId, pickedElement, currentSavedAfter]);

  // 상태(pseudoState) 전환 시 확정 전 글자 숨김·복원(FR-24 · AC-26)
  const itemState = options.selectedDraft?.styleContext.pseudoState ?? 'default';
  const lastItemStateRef = useRef(itemState);

  useEffect(() => {
    if (lastItemStateRef.current === itemState) {
      return;
    }
    lastItemStateRef.current = itemState;
    const { doc, selectedDraft: draft, items, pickedElement: el } = optionsRef.current;
    if (draft === null) {
      return;
    }
    const raw = draft.styleRequest ?? rawValueRef.current;
    const parsed = parseTextRequest(raw);
    if (itemState !== 'default') {
      if (activeTextRef.current !== null || parsed.kind === 'change') {
        revertTextPreview(doc, 'cancel');
        activeTextRef.current = null;
        setState({
          active: false,
          status: 'state-blocked',
          message: TEXT_MESSAGES.stateBlocked,
        });
      }
      return;
    }
    if (parsed.kind === 'change') {
      applyTextNow(raw);
    } else if (el !== null && el.isConnected) {
      const orig = readOriginalCoreText(doc, el);
      const saved = savedTextItemOf(items, draft, orig ?? undefined);
      if (saved?.textChange !== undefined) {
        showSavedTextPreview(doc, {
          element: el,
          after: saved.textChange.after,
          instanceCount: draft.instanceCount,
        });
      }
    }
  }, [itemState, applyTextNow]);

  useEffect(
    () => () => {
      cancelTimer();
      revertTextPreview(optionsRef.current.doc, 'original');
    },
    [cancelTimer],
  );

  return {
    state,
    apply,
    schedule,
    requestAi,
    cancel,
    confirm,
    clearActive,
    clearState,
  };
};

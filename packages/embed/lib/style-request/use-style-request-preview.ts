import { useCallback, useEffect, useRef, useState } from 'react';
import type { DocumentTarget } from '@csspicker/shared';
import { isRecord } from '../is-record';
import { parseInlineStylePreviewResult } from '../messages/schemas';
import { FEATURE_MESSAGE_TYPES, type PreviewTargets } from '../messages/types';
import {
  parseStyleRequest,
  type ParsedStyleDeclaration,
  type StyleRequestFailure,
  type StyleRequestPreviewState,
  type StyleRequestPreviewStatus,
} from './parse-style-request';

// INT-20261218-123839 — EditPanel 자연어 스타일 요청 인라인 미리보기 상태·메시지 컨트롤러(FR-03~FR-07).
// 확장 SidePanel·스크립트 embed 모두 같은 embed 내부 메시지 경로를 사용한다.

export type StyleRequestPreviewMessage = {
  readonly type: string;
  readonly tabId: number;
  readonly frameId: number;
  readonly payload: unknown;
};

export type StyleRequestPreviewSendMessage = (message: StyleRequestPreviewMessage) => unknown;

export type StyleRequestPreviewSubscribe = (listener: (message: unknown) => void) => () => void;

export type UseStyleRequestPreviewOptions = {
  readonly changeId: string | null;
  readonly targets?: PreviewTargets;
  readonly documentTarget?: DocumentTarget;
  readonly tabId: number;
  readonly frameId: number;
  readonly sendMessage: StyleRequestPreviewSendMessage;
  readonly subscribe: StyleRequestPreviewSubscribe;
  readonly onConfirmDeclarations: (
    changeId: string,
    declarations: readonly ParsedStyleDeclaration[],
  ) => void;
};

export type StyleRequestPreviewController = {
  readonly state: StyleRequestPreviewState | null;
  apply(value: string): void;
  cancel(): void;
  confirm(): void;
  clearActive(): void;
};

type ActivePreview = {
  readonly changeId: string;
  readonly declarations: readonly ParsedStyleDeclaration[];
  readonly failures: readonly StyleRequestFailure[];
};

export const useStyleRequestPreview = (
  options: UseStyleRequestPreviewOptions,
): StyleRequestPreviewController => {
  const [state, setState] = useState<StyleRequestPreviewState | null>(null);
  const activeRef = useRef<ActivePreview | null>(null);
  const optionsRef = useRef(options);
  const lastChangeIdRef = useRef(options.changeId);

  useEffect(() => {
    optionsRef.current = options;
  });

  const dispatchMessage = useCallback((message: StyleRequestPreviewMessage): void => {
    try {
      void Promise.resolve(optionsRef.current.sendMessage(message)).catch(() => undefined);
    } catch {
      // 확장 컨텍스트 종료 등 — 메시지 전송 실패가 UI 를 막지 않는다.
    }
  }, []);

  const sendClear = useCallback(
    (changeId?: string): void => {
      const current = optionsRef.current;
      dispatchMessage({
        type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_CLEAR,
        tabId: current.tabId,
        frameId: current.frameId,
        payload: {
          tabId: current.tabId,
          ...(changeId === undefined ? {} : { changeId }),
        },
      });
    },
    [dispatchMessage],
  );

  const releaseActive = useCallback((): void => {
    const active = activeRef.current;
    activeRef.current = null;
    if (active !== null) {
      sendClear(active.changeId);
    }
  }, [sendClear]);

  const apply = useCallback(
    (value: string): void => {
      if (value.trim().length === 0) {
        return;
      }
      const parsed = parseStyleRequest(value);
      if (parsed.declarations.length === 0) {
        if (parsed.failures.length === 0) {
          return;
        }
        const previous = activeRef.current;
        activeRef.current = null;
        sendClear(previous?.changeId);
        setState({
          active: false,
          status: 'failed',
          appliedCount: 0,
          failures: parsed.failures,
        });
        return;
      }
      const current = optionsRef.current;
      if (current.changeId === null || current.targets === undefined) {
        return;
      }
      const changeId = current.changeId;
      activeRef.current = {
        changeId,
        declarations: parsed.declarations,
        failures: parsed.failures,
      };
      dispatchMessage({
        type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_SET,
        tabId: current.tabId,
        frameId: current.frameId,
        payload: {
          tabId: current.tabId,
          changeId,
          declarations: parsed.declarations.map((declaration) => ({
            property: declaration.property,
            value: declaration.value,
          })),
          targets: current.targets,
          ...(current.documentTarget === undefined
            ? {}
            : { documentTarget: current.documentTarget }),
        },
      });
      setState({
        active: true,
        status: parsed.failures.length > 0 ? 'partial' : 'applied',
        appliedCount: parsed.declarations.length,
        failures: parsed.failures,
      });
    },
    [dispatchMessage, sendClear],
  );

  const clearActive = useCallback((): void => {
    releaseActive();
    setState(null);
  }, [releaseActive]);

  const cancel = useCallback((): void => {
    const current = optionsRef.current;
    const active = activeRef.current;
    activeRef.current = null;
    sendClear(active?.changeId ?? current.changeId ?? undefined);
    setState(null);
  }, [sendClear]);

  const confirm = useCallback((): void => {
    const active = activeRef.current;
    if (active === null || active.declarations.length === 0) {
      return;
    }
    activeRef.current = null;
    sendClear(active.changeId);
    setState(null);
    optionsRef.current.onConfirmDeclarations(active.changeId, active.declarations);
  }, [sendClear]);

  useEffect(() => {
    if (lastChangeIdRef.current === options.changeId) {
      return;
    }
    lastChangeIdRef.current = options.changeId;
    releaseActive();
    setState(null);
  }, [options.changeId, releaseActive]);

  useEffect(
    () => () => {
      releaseActive();
    },
    [releaseActive],
  );

  const subscribe = options.subscribe;
  useEffect(() => {
    const unsubscribe = subscribe((message) => {
      if (
        !isRecord(message) ||
        message['type'] !== FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_RESULT
      ) {
        return;
      }
      const parsed = parseInlineStylePreviewResult(message['payload']);
      if (!parsed.ok) {
        return;
      }
      const active = activeRef.current;
      if (active === null || active.changeId !== parsed.value.changeId) {
        return;
      }
      if (parsed.value.applied) {
        setState({
          active: true,
          status: active.failures.length > 0 ? 'partial' : 'applied',
          appliedCount: parsed.value.appliedCount,
          failures: active.failures,
        });
        return;
      }
      activeRef.current = null;
      const status: StyleRequestPreviewStatus =
        parsed.value.reason === 'detached'
          ? 'detached'
          : parsed.value.reason === 'ambiguous'
            ? 'ambiguous'
            : 'failed';
      setState({
        active: false,
        status,
        appliedCount: 0,
        failures: active.failures,
      });
    });
    return unsubscribe;
  }, [subscribe]);

  return { state, apply, cancel, confirm, clearActive };
};

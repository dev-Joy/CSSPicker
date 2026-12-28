import { useEffect, useRef, useState } from 'react';
import type { DocumentTarget } from '@csspicker/shared';
import { isRecord } from '../is-record';
import { fireAndForget } from '../messages/runtime';
import { parseLayoutStateResult } from '../messages/schemas';
import {
  FEATURE_MESSAGE_TYPES,
  type LayoutState,
  type LayoutStateResultPayload,
  type PreviewTargets,
  type SavedLayout,
} from '../messages/types';
import type { LayoutAnswers } from './layout-intent';

// INT-20261225-011033 FR-12 — 지금 배치에서 쓸 수 없는 컨트롤을 누르기 전에 알려 준다. 페이지는 읽기만 한다.

export type UseLayoutStateOptions = {
  readonly changeId: string | null;
  readonly targets?: PreviewTargets;
  readonly documentTarget?: DocumentTarget;
  readonly tabId: number;
  readonly frameId: number;
  readonly sendMessage: (message: unknown) => unknown;
  readonly subscribe: (listener: (message: unknown) => void) => () => void;
  readonly saved?: SavedLayout;
  readonly getAnswers: () => LayoutAnswers;
  /** 화면의 배치가 바뀌었을 수 있을 때마다 달라지는 값들. */
  readonly pageRevision: string;
  readonly previewState: unknown;
};

export const useLayoutState = (options: UseLayoutStateOptions): LayoutState | null => {
  const [result, setResult] = useState<LayoutStateResultPayload | null>(null);
  const optionsRef = useRef(options);
  const { changeId, subscribe, pageRevision, previewState } = options;

  useEffect(() => {
    optionsRef.current = options;
  });

  useEffect(
    () =>
      subscribe((message) => {
        if (!isRecord(message) || message['type'] !== FEATURE_MESSAGE_TYPES.LAYOUT_STATE_RESULT) {
          return;
        }
        const parsed = parseLayoutStateResult(message['payload']);
        if (parsed.ok) {
          setResult(parsed.value);
        }
      }),
    [subscribe],
  );

  useEffect(() => {
    const { targets, documentTarget, tabId, frameId, sendMessage, getAnswers, saved } =
      optionsRef.current;
    if (changeId === null || targets === undefined) {
      return;
    }
    fireAndForget(() =>
      sendMessage({
        type: FEATURE_MESSAGE_TYPES.LAYOUT_STATE_REQUEST,
        tabId,
        frameId,
        payload: {
          tabId,
          changeId,
          targets,
          ...(documentTarget === undefined ? {} : { documentTarget }),
          ...(saved === undefined ? {} : { saved }),
          answers: getAnswers(),
        },
      }),
    );
  }, [changeId, pageRevision, previewState]);

  return result?.changeId === changeId ? result.layout : null;
};

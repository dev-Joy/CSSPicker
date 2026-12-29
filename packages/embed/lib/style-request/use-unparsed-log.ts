import { useCallback, useEffect, useRef, useState } from 'react';
import {
  MAX_UNPARSED_REQUESTS_PER_POST,
  type UnparsedRequestInput,
  type UnparsedRequestsState,
} from '@csspicker/shared';
import type { DaemonAdapter } from '../edit-store/daemon-adapter';
import { defaultTimers, type TimerApi } from '../messages/runtime';
import { readFollowUp } from './follow-up';
import { loggableTextOf } from './loggable-text';
import {
  parseStyleRequest,
  type StyleRequestFailureReason,
  type Variables,
} from './parse-style-request';
import { STYLE_REQUEST_DEBOUNCE_MS } from './use-style-request-preview';

// INT-20261225-011036 — 바로 미리보기하지 못한 구절과 이유를, 사용자가 켰을 때만 데몬 파일에 모은다.
// 자동 저장 실패는 조용히 버리고 사용자가 누른 켜기·보기·지우기 실패만 알린다(FR-9).

/** 자동 해석 뒤 이 시간 동안 입력이 없으면 저장한다. */
const IDLE_MS = 5_000;

/** 문장은 읽었지만 화면에 맞는 것이 없던 이유. */
type UnloggedReason = 'no-border' | 'token-not-found' | 'not-color';

const isUnlogged = (reason: StyleRequestFailureReason): reason is UnloggedReason =>
  reason === 'no-border' || reason === 'token-not-found' || reason === 'not-color';

/** 상태·조건을 정하지 못한 말은 데몬 기록에서 애매한 표현으로 센다. */
const loggedReasonOf = (
  reason: Exclude<StyleRequestFailureReason, 'safety-rejected' | UnloggedReason>,
): UnparsedRequestInput['reason'] =>
  reason === 'state-unclear' || reason === 'condition-unclear' || reason === 'transition-alone'
    ? 'relative-or-ambiguous'
    : reason;

const entriesOf = (value: string, cssVariables: Variables): readonly UnparsedRequestInput[] => {
  const text = loggableTextOf(value, cssVariables);
  if (text === null) {
    return [];
  }
  const entries: UnparsedRequestInput[] = [];
  for (const { input, reason } of parseStyleRequest(text, { cssVariables }).failures) {
    if (reason === 'safety-rejected') {
      return [];
    }
    // 실행하지 않고 앞 문장 뒤에 남겨 둔 `조금 더` 도 모으지 않는다.
    if (!isUnlogged(reason) && readFollowUp(input, cssVariables) === null) {
      entries.push({ text: input, reason: loggedReasonOf(reason) });
    }
  }
  return entries.slice(0, MAX_UNPARSED_REQUESTS_PER_POST);
};

export type UseUnparsedLogOptions = {
  readonly daemon: Pick<
    DaemonAdapter,
    'getUnparsed' | 'setUnparsedEnabled' | 'postUnparsed' | 'clearUnparsed'
  >;
  readonly changeId: string | null;
  readonly connected: boolean;
  /** 패널이 열려 있는지. */
  readonly open: boolean;
  readonly timers?: TimerApi;
  /** 색 이름으로 읽은 말을 실패로 모으지 않게 한다. */
  readonly cssVariables?: Variables;
};

export type UnparsedLogController = UnparsedRequestsState & {
  /** 사용자가 누른 켜기·보기·지우기가 실패했다. */
  readonly error: boolean;
  /** 입력이 바뀔 때마다 부른다. 이전 후보를 버리고 다시 기다린다. */
  schedule(value: string): void;
  /** Enter·적용·AI·전송 때 바로 저장한다. */
  commit(value: string): void;
  setEnabled(enabled: boolean): void;
  reload(): void;
  clear(): void;
};

export const useUnparsedLog = ({
  daemon,
  changeId,
  connected,
  open,
  timers = defaultTimers,
  cssVariables,
}: UseUnparsedLogOptions): UnparsedLogController => {
  const [log, setLog] = useState<UnparsedRequestsState>({ enabled: false, entries: [] });
  const [error, setError] = useState(false);
  /** 데몬이 마지막으로 알려 준 켜기 상태. */
  const enabledRef = useRef(false);
  /** 응답을 기다리는 켜기·끄기·지우기 수. 0 이 아니면 저장하지 않는다. */
  const pausedRef = useRef(0);
  const timerRef = useRef<unknown>(null);
  /** 마지막으로 확정한 문장. 다른 문장을 거치기 전에는 다시 세지 않는다. */
  const lastValueRef = useRef<string | null>(null);
  /** 요청을 누른 순서대로 하나씩 보낸다. 늦은 응답이 새 상태를 덮거나 저장이 삭제를 앞지르지 않는다. */
  const queueRef = useRef<Promise<void>>(Promise.resolve());

  const discard = useCallback((): void => timers.clearTimeout(timerRef.current), [timers]);

  const request = useCallback(
    (task: () => Promise<UnparsedRequestsState | null>, notify = true): Promise<void> => {
      setError(false); // 같은 실패가 반복돼도 다시 낭독되게 한다.
      queueRef.current = queueRef.current.then(task).then((next) => {
        if (next !== null) {
          enabledRef.current = next.enabled;
          setLog(next);
        } else if (notify) {
          setError(true);
        }
      });
      return queueRef.current;
    },
    [],
  );

  useEffect(() => {
    if (open && connected) {
      void request(() => daemon.getUnparsed(), false);
    }
    return discard;
  }, [daemon, open, connected, request, discard]);

  useEffect(
    () => () => {
      discard();
      lastValueRef.current = null;
    },
    [changeId, discard],
  );

  const change = (task: () => Promise<UnparsedRequestsState | null>): void => {
    discard();
    pausedRef.current += 1;
    void request(task).then(() => {
      pausedRef.current -= 1;
    });
  };

  const commit = (value: string): void => {
    discard();
    const text = value.trim();
    const recording = connected && enabledRef.current && pausedRef.current === 0;
    if (!recording || text === lastValueRef.current) {
      return;
    }
    lastValueRef.current = text;
    const entries = entriesOf(text, cssVariables);
    if (entries.length > 0) {
      queueRef.current = queueRef.current.then(() =>
        pausedRef.current === 0 ? daemon.postUnparsed(entries) : undefined,
      );
    }
  };

  return {
    ...log,
    error,
    commit,
    schedule: (value) => {
      discard();
      if (value.trim() !== lastValueRef.current) {
        lastValueRef.current = null;
      }
      if (connected && enabledRef.current) {
        timerRef.current = timers.setTimeout(
          () => commit(value),
          STYLE_REQUEST_DEBOUNCE_MS + IDLE_MS,
        );
      }
    },
    setEnabled: (enabled) => change(() => daemon.setUnparsedEnabled(enabled)),
    reload: () => void request(() => daemon.getUnparsed()),
    clear: () => change(() => daemon.clearUnparsed()),
  };
};

import { act } from 'react';
import {
  STYLE_PREVIEW_CLIENT_TIMEOUT_MS,
  type UnparsedRequestInput,
  type UnparsedRequestsState,
} from '@csspicker/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDaemonAdapter } from '../edit-store/daemon-adapter';
import { cleanupDom, render } from '../testing/render';
import { useUnparsedLog, type UnparsedLogController } from './use-unparsed-log';

type State = UnparsedRequestsState | null;

const ON: UnparsedRequestsState = { enabled: true, entries: [] };
const OFF: UnparsedRequestsState = { enabled: false, entries: [] };
const FAILED = '예쁘게 해줘';
/** 자동 해석 대기 0.7초 + 입력 없음 5초. */
const IDLE_MS = 5_700;

let latest: UnparsedLogController;

type Props = {
  readonly changeId?: string | null;
  readonly connected?: boolean;
  readonly open?: boolean;
};

const setup = async (initial: State = ON, props: Props = {}) => {
  const daemon = {
    getUnparsed: vi.fn(async (): Promise<State> => initial),
    setUnparsedEnabled: vi.fn(async (enabled: boolean): Promise<State> => ({
      enabled,
      entries: [],
    })),
    postUnparsed: vi.fn(
      async (_entries: readonly UnparsedRequestInput[]): Promise<void> => undefined,
    ),
    clearUnparsed: vi.fn(async (): Promise<State> => ON),
  };
  const Harness = ({ changeId = 'change-1', connected = true, open = true }: Props) => {
    latest = useUnparsedLog({ daemon, changeId, connected, open });
    return null;
  };
  const view = render(<Harness {...props} />);
  await act(async () => undefined);
  const rerender = async (next: Props): Promise<void> => {
    await act(async () => view.root.render(<Harness {...next} />));
  };
  const textsOf = async (): Promise<string[][]> => {
    await act(async () => undefined);
    return daemon.postUnparsed.mock.calls.map(([entries]) => entries.map(({ text }) => text));
  };
  return { daemon, view, rerender, textsOf };
};

const idle = (ms = IDLE_MS): void => act(() => void vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanupDom();
  vi.useRealTimers();
});

describe('useUnparsedLog (INT-20261225-011036)', () => {
  it('sends nothing while off (AC-1)', async () => {
    const { textsOf } = await setup(OFF);
    act(() => latest.schedule(FAILED));
    idle();
    act(() => latest.commit(FAILED));
    expect(await textsOf()).toEqual([]);
  });

  it('records phrase and reason after 5 idle seconds (AC-2)', async () => {
    const { daemon } = await setup();
    act(() => latest.schedule(FAILED));
    idle(IDLE_MS - 1);
    await act(async () => undefined);
    expect(daemon.postUnparsed).not.toHaveBeenCalled();
    idle(1);
    await act(async () => undefined);
    expect(daemon.postUnparsed.mock.calls).toEqual([
      [[{ text: FAILED, reason: 'relative-or-ambiguous' }]],
    ]);
  });

  it('keeps only the last sentence when typing continues (AC-3)', async () => {
    const { textsOf } = await setup();
    for (const value of ['예쁘', '예쁘게', FAILED]) {
      act(() => latest.schedule(value));
      idle(4_000);
    }
    expect(await textsOf()).toEqual([]);
    idle();
    expect(await textsOf()).toEqual([[FAILED]]);
  });

  it('counts a sentence once until another one is typed (AC-4)', async () => {
    const { textsOf } = await setup();
    act(() => latest.schedule(FAILED));
    act(() => latest.commit(FAILED));
    expect(await textsOf()).toHaveLength(1);
    idle();
    act(() => latest.commit(` ${FAILED} `));
    act(() => latest.schedule(FAILED));
    idle();
    expect(await textsOf()).toHaveLength(1);

    act(() => latest.schedule('배경색 토마토'));
    act(() => latest.schedule(FAILED));
    idle();
    expect(await textsOf()).toEqual([[FAILED], [FAILED]]);
  });

  it('records only the phrases that failed (AC-5)', async () => {
    const { textsOf } = await setup();
    act(() => latest.commit('배경색 토마토, 예쁘게'));
    act(() => latest.commit('배경색 토마토'));
    expect(await textsOf()).toEqual([['예쁘게']]);
  });

  it.each([
    'color: red; <script>',
    'position: fixed, 예쁘게',
    '글자 "로그인"으로 바꿔줘',
    "글자 '로그인'으로 바꿔줘, 예쁘게",
    '글자 “로그인”으로 바꿔줘',
    '글자 ‘로그인’으로 바꿔줘',
    '글자 「로그인」으로 바꿔줘',
  ])('never records unsafe or quoted input: %s (AC-6)', async (value) => {
    const { textsOf } = await setup();
    act(() => latest.commit(value));
    expect(await textsOf()).toEqual([]);
  });

  it('sends at most 20 phrases at once', async () => {
    const { textsOf } = await setup();
    const phrases = Array.from({ length: 25 }, (_, index) => `알수없는말${'가'.repeat(index + 1)}`);
    act(() => latest.commit(phrases.join(', ')));
    expect((await textsOf())[0]).toHaveLength(20);
  });

  it.each<[string, Props]>([
    ['the element changes', { changeId: 'change-2' }],
    ['the panel closes', { open: false }],
    ['the daemon disconnects', { connected: false }],
  ])('drops the candidate when %s', async (_name, next) => {
    const { rerender, textsOf } = await setup();
    act(() => latest.schedule(FAILED));
    await rerender(next);
    idle();
    expect(await textsOf()).toEqual([]);
  });

  it('drops the candidate on unmount', async () => {
    const { view, textsOf } = await setup();
    act(() => latest.schedule(FAILED));
    act(() => view.root.unmount());
    vi.advanceTimersByTime(IDLE_MS);
    expect(await textsOf()).toEqual([]);
  });

  it('counts the same sentence again on another element', async () => {
    const { rerender, textsOf } = await setup();
    act(() => latest.commit(FAILED));
    await rerender({ changeId: 'change-2' });
    act(() => latest.commit(FAILED));
    expect(await textsOf()).toHaveLength(2);
  });

  it('drops the candidate when turned off and records nothing afterwards (AC-9)', async () => {
    const { daemon, textsOf } = await setup();
    act(() => latest.schedule(FAILED));
    await act(async () => latest.setEnabled(false));
    expect(daemon.setUnparsedEnabled).toHaveBeenCalledWith(false);
    expect(latest.enabled).toBe(false);
    idle();
    act(() => latest.commit(FAILED));
    expect(await textsOf()).toEqual([]);
  });

  it('drops the candidate when everything is deleted and keeps recording later ones (AC-8)', async () => {
    const { daemon, textsOf } = await setup();
    act(() => latest.schedule(FAILED));
    idle(3_000);
    await act(async () => latest.clear());
    expect(daemon.clearUnparsed).toHaveBeenCalledTimes(1);
    idle();
    expect(await textsOf()).toEqual([]);
    act(() => latest.schedule(FAILED));
    idle();
    idle();
    expect(await textsOf()).toEqual([[FAILED]]);
  });

  it('does not save a deleted sentence again until another one is typed (AC-8)', async () => {
    const { textsOf } = await setup();
    await act(async () => latest.commit(FAILED));
    await act(async () => latest.clear());
    act(() => latest.commit(FAILED));
    expect(await textsOf()).toHaveLength(1);
    act(() => latest.schedule('배경색 토마토'));
    act(() => latest.commit(FAILED));
    expect(await textsOf()).toHaveLength(2);
  });

  it('deletes even when an earlier save never ends (AC-8)', async () => {
    const { daemon } = await setup();
    let signal: unknown;
    const stuck = createDaemonAdapter({
      sendMessage: (message) => {
        signal = (message as { signal?: AbortSignal }).signal;
        return new Promise(() => undefined);
      },
    });
    daemon.postUnparsed.mockImplementation(stuck.postUnparsed);
    daemon.clearUnparsed.mockResolvedValue(null);
    await act(async () => latest.commit(FAILED));
    await act(async () => latest.clear());
    expect(daemon.clearUnparsed).not.toHaveBeenCalled();
    await act(async () => vi.advanceTimersByTimeAsync(STYLE_PREVIEW_CLIENT_TIMEOUT_MS));
    expect(signal).toMatchObject({ aborted: true });
    expect(daemon.clearUnparsed).toHaveBeenCalledTimes(1);
    expect(latest.error).toBe(true);
  });

  it('does not send a save still waiting when everything is deleted (AC-8)', async () => {
    const { daemon, textsOf } = await setup();
    let finish: () => void = () => undefined;
    daemon.postUnparsed.mockReturnValueOnce(new Promise<void>((resolve) => (finish = resolve)));
    await act(async () => latest.commit(FAILED));
    await act(async () => latest.commit('멋지게 해줘'));
    await act(async () => latest.clear());
    await act(async () => finish());
    expect(await textsOf()).toEqual([[FAILED]]);
    expect(daemon.clearUnparsed).toHaveBeenCalledTimes(1);
  });

  it.each<[string, () => void, UnparsedRequestsState]>([
    ['viewing', () => latest.reload(), ON],
    ['turning off', () => latest.setEnabled(false), OFF],
  ])('applies the deletion before %s (AC-8)', async (_name, press, expected) => {
    const FULL: UnparsedRequestsState = {
      enabled: true,
      entries: [{ text: FAILED, reason: 'relative-or-ambiguous', count: 1 }],
    };
    const { daemon } = await setup(FULL);
    let stored = FULL;
    let finish: () => void = () => undefined;
    daemon.getUnparsed.mockImplementation(async () => stored);
    daemon.setUnparsedEnabled.mockImplementation(
      async (enabled) => (stored = { ...stored, enabled }),
    );
    daemon.clearUnparsed.mockReturnValue(
      new Promise<State>((resolve) => {
        finish = () => resolve((stored = { ...stored, entries: [] }));
      }),
    );
    await act(async () => latest.clear());
    await act(async () => press());
    await act(async () => finish());
    expect(latest).toMatchObject({ ...expected, error: false });
  });

  it('keeps reporting a failed deletion when a later view succeeds (AC-8)', async () => {
    const { daemon } = await setup();
    daemon.clearUnparsed.mockResolvedValue(null);
    await act(async () => {
      latest.clear();
      latest.reload();
    });
    expect(latest.error).toBe(true);
  });

  it.each<[string, State, number]>([
    ['saves nothing once it is off', OFF, 0],
    ['resumes when turning off fails', null, 1],
  ])('pauses saving as soon as off is pressed and %s (AC-9)', async (_name, answer, saved) => {
    const { daemon, textsOf } = await setup();
    let finish: () => void = () => undefined;
    daemon.setUnparsedEnabled.mockReturnValue(
      new Promise<State>((resolve) => (finish = () => resolve(answer))),
    );
    await act(async () => latest.setEnabled(false));
    act(() => latest.commit(FAILED));
    await act(async () => finish());
    expect(await textsOf()).toEqual([]);
    expect(latest).toMatchObject({ enabled: answer === null, error: answer === null });
    act(() => latest.commit(FAILED));
    expect(await textsOf()).toHaveLength(saved);
  });

  it('does not let an answer from before a reconnect replace the new state', async () => {
    const { daemon, rerender } = await setup();
    let answer: (state: State) => void = () => undefined;
    daemon.getUnparsed
      .mockReturnValueOnce(new Promise<State>((resolve) => (answer = resolve)))
      .mockResolvedValue(OFF);
    await act(async () => latest.reload());
    await rerender({ connected: false });
    await rerender({ connected: true });
    await act(async () => answer(ON));
    expect(latest).toMatchObject({ ...OFF, error: false });
  });

  it('reads the state once when opened and after reconnecting, silently on failure (AC-11)', async () => {
    const { daemon, rerender } = await setup(null, { connected: false });
    expect(daemon.getUnparsed).not.toHaveBeenCalled();
    await rerender({ connected: true });
    expect(daemon.getUnparsed).toHaveBeenCalledTimes(1);
    await rerender({ connected: true });
    expect(daemon.getUnparsed).toHaveBeenCalledTimes(1);
    await rerender({ open: false });
    await rerender({ open: true });
    expect(daemon.getUnparsed).toHaveBeenCalledTimes(2);
    expect(latest).toMatchObject({ enabled: false, entries: [], error: false });
  });

  it('reports only the failures of user actions (AC-11)', async () => {
    const { daemon } = await setup();
    daemon.getUnparsed.mockResolvedValue(null);
    await act(async () => latest.reload());
    expect(latest).toMatchObject({ enabled: true, error: true });
    await act(async () => latest.clear());
    expect(latest.error).toBe(false);
    daemon.clearUnparsed.mockResolvedValue(null);
    await act(async () => latest.clear());
    expect(latest.error).toBe(true);
    daemon.setUnparsedEnabled.mockResolvedValue(null);
    await act(async () => latest.setEnabled(false));
    expect(latest).toMatchObject({ enabled: true, error: true });
  });

  it('ignores an older answer that arrives late', async () => {
    const { daemon } = await setup();
    let answer: (state: State) => void = () => undefined;
    daemon.getUnparsed.mockReturnValue(new Promise<State>((resolve) => (answer = resolve)));
    act(() => latest.reload());
    await act(async () => latest.setEnabled(false));
    await act(async () => answer(ON));
    expect(latest.enabled).toBe(false);
  });
});

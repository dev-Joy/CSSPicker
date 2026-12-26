import { join } from 'node:path';
import {
  MAX_UNPARSED_REQUESTS,
  normalizeStyleRequest,
  UNPARSED_REQUESTS_FILE_NAME,
  UnparsedRequestsStateSchema,
  type UnparsedRequestInput,
  type UnparsedRequestsState,
} from '@csspicker/shared';
import { applyOwnerOnlyAcl } from '../file-permissions.js';
import type { FsDeps } from '../fs-deps.js';
import type { Logger } from '../logger.js';
import { runtimeDirPath, writePrivateFileAtomic } from '../runtime-file.js';

// INT-20261225-011036 — 해석 못 한 구절과 이유(~/.csspicker/unparsed-requests.json, 0600).
// 구절에는 개인정보가 섞일 수 있으므로 로그와 오류에 내용을 넣지 않는다.

export type UnparsedLogStore = {
  read(): Promise<UnparsedRequestsState>;
  setEnabled(enabled: boolean): Promise<UnparsedRequestsState>;
  /** 저장한 구절 수. 꺼져 있으면 파일을 바꾸지 않고 0. */
  append(inputs: readonly UnparsedRequestInput[]): Promise<number>;
  /** 구절만 지우고 켜기 상태는 유지한다. */
  clear(): Promise<UnparsedRequestsState>;
};

export type UnparsedLogStoreOptions = {
  readonly homeDir: string;
  readonly fs: FsDeps;
  readonly logger: Logger;
};

type Entries = UnparsedRequestsState['entries'];

const merge = (entries: Entries, inputs: ReadonlyMap<string, UnparsedRequestInput>): Entries => {
  const last = entries.at(-1);
  // 이어 쓰다 저장된 조각은 완성된 구절로 바꾼다. 같은 요청에 함께 온 구절은 조각이 아니다.
  const isFragment =
    last !== undefined &&
    !inputs.has(last.text) &&
    [...inputs.keys()].some((text) => text.startsWith(last.text));
  const previous = isFragment ? entries.slice(0, -1) : entries;
  const counts = new Map(previous.map(({ text, count }) => [text, count]));
  return [
    ...previous.filter(({ text }) => !inputs.has(text)),
    ...[...inputs.values()].map((input) => ({
      ...input,
      count: (counts.get(input.text) ?? 0) + 1,
    })),
  ].slice(-MAX_UNPARSED_REQUESTS);
};

export const createUnparsedLogStore = (options: UnparsedLogStoreOptions): UnparsedLogStore => {
  const { homeDir, fs, logger } = options;
  const filePath = join(runtimeDirPath(homeDir), UNPARSED_REQUESTS_FILE_NAME);

  // 임시 파일 이름이 프로세스마다 하나라 동시에 쓰면 충돌한다. 읽기와 쓰기를 한 줄로 세운다.
  let tail: Promise<unknown> = Promise.resolve();
  const enqueue = <T>(task: () => Promise<T>): Promise<T> => {
    const result = tail.then(task);
    tail = result.catch(() => undefined);
    return result;
  };

  const load = async (): Promise<{ state: UnparsedRequestsState; corrupted: boolean }> => {
    try {
      if (!(await fs.exists(filePath))) {
        return { state: { enabled: false, entries: [] }, corrupted: false };
      }
      const parsed = UnparsedRequestsStateSchema.safeParse(
        JSON.parse(await fs.readFile(filePath, 'utf8')),
      );
      if (parsed.success) {
        return { state: parsed.data, corrupted: false };
      }
    } catch {
      // JSON.parse 오류 문구에는 파일 내용(구절) 일부가 들어가므로 예외를 로그에 넘기지 않는다.
    }
    logger.warn(`ignoring unreadable or invalid ${UNPARSED_REQUESTS_FILE_NAME}`);
    return { state: { enabled: false, entries: [] }, corrupted: true };
  };

  const save = async (state: UnparsedRequestsState): Promise<UnparsedRequestsState> => {
    let path: string;
    try {
      path = await writePrivateFileAtomic(
        homeDir,
        UNPARSED_REQUESTS_FILE_NAME,
        `${JSON.stringify(state, null, 2)}\n`,
        fs,
      );
    } catch {
      // 처리하지 못한 오류는 server.ts 가 로그에 남기므로 원인을 붙이지 않는다.
      throw new Error(`could not write ${UNPARSED_REQUESTS_FILE_NAME}`);
    }
    const acl = await applyOwnerOnlyAcl(path);
    if (!acl.ok) {
      logger.warn('could not restrict file permissions; run the icacls command manually', {
        command: acl.command,
      });
    }
    return state;
  };

  return {
    read: () => enqueue(async () => (await load()).state),
    setEnabled: (enabled) =>
      enqueue(async () => {
        const { state } = await load();
        return state.enabled === enabled ? state : await save({ ...state, enabled });
      }),
    append: (inputs) =>
      enqueue(async () => {
        const { state } = await load();
        if (!state.enabled) {
          return 0;
        }
        const cleaned = new Map<string, UnparsedRequestInput>();
        for (const { text: raw, reason } of inputs) {
          const text = normalizeStyleRequest(raw);
          if (text !== undefined) {
            cleaned.set(text, { text, reason });
          }
        }
        if (cleaned.size > 0) {
          await save({ ...state, entries: merge(state.entries, cleaned) });
        }
        return cleaned.size;
      }),
    clear: () =>
      enqueue(async () => {
        const { state, corrupted } = await load();
        return state.entries.length > 0 || corrupted
          ? await save({ ...state, entries: [] })
          : state;
      }),
  };
};

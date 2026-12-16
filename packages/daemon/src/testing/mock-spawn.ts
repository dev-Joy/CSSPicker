import type { ChildProcess, SpawnOptions } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import type { SpawnFn } from '../runner/runner-service.js';

// 테스트 전용: 실제 CLI 를 실행하지 않는 모의 spawn. 호출 인자를 기록하고 자식 프로세스를 수동 조작한다.
export type MockChild = {
  readonly process: ChildProcess;
  readonly stdinText: () => string;
  stdout(text: string): void;
  stderr(text: string): void;
  /** exit → close 순으로 발행한다. */
  exit(code: number | null, signal?: NodeJS.Signals | null): void;
  fail(error: Error): void;
};

export type SpawnCall = {
  readonly command: string;
  readonly args: readonly string[];
  readonly options: SpawnOptions;
  readonly child: MockChild;
};

let nextPid = 40_000;

export const createMockChild = (): MockChild => {
  const emitter = new EventEmitter();
  const stdin = new PassThrough();
  const stdout = new PassThrough();
  const stderr = new PassThrough();
  let input = '';
  stdin.on('data', (chunk: Buffer) => {
    input += chunk.toString('utf8');
  });
  const child = Object.assign(emitter, { pid: nextPid++, stdin, stdout, stderr });
  return {
    process: child as unknown as ChildProcess,
    stdinText: () => input,
    stdout: (text) => {
      stdout.write(text);
    },
    stderr: (text) => {
      stderr.write(text);
    },
    exit: (code, signal = null) => {
      emitter.emit('exit', code, signal);
      emitter.emit('close', code, signal);
    },
    fail: (error) => {
      emitter.emit('error', error);
    },
  };
};

export const mockSpawn = (
  onSpawn?: (call: SpawnCall) => void,
): { readonly spawn: SpawnFn; readonly calls: SpawnCall[] } => {
  const calls: SpawnCall[] = [];
  const spawn: SpawnFn = (command, args, options) => {
    const child = createMockChild();
    const call: SpawnCall = { command, args: [...args], options, child };
    calls.push(call);
    onSpawn?.(call);
    return child.process;
  };
  return { spawn, calls };
};

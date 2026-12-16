import { describe, expect, it } from 'vitest';
import type { FsStatsLike } from '../fs-deps.js';
import { errnoError, mockExecFile, type ExecResponder } from '../testing/mock-exec-file.js';
import {
  createAgentDiscovery,
  displayBinaryPath,
  findExecutable,
  resolveSpawnTarget,
  toDetectedAgent,
  type DiscoveryDeps,
} from './discovery.js';

type FakeFile = { readonly mode?: number; readonly dir?: boolean; readonly content?: string };

const fakeFs = (files: Record<string, FakeFile>): DiscoveryDeps['fs'] => ({
  stat: async (path) => {
    const file = files[path];
    if (file === undefined) {
      throw errnoError('ENOENT');
    }
    const stats: FsStatsLike = {
      size: 1,
      mode: file.mode ?? 0o755,
      mtimeMs: 0,
      ino: 0,
      isFile: () => file.dir !== true,
      isDirectory: () => file.dir === true,
    };
    return stats;
  },
  readFile: async (path) => {
    const file = files[path];
    if (file?.content === undefined) {
      throw errnoError('ENOENT');
    }
    return file.content;
  },
  realpath: async (path) => path,
});

const posixDeps = (
  files: Record<string, FakeFile>,
  responder: ExecResponder = () => '1.0.0\n',
  path = '/usr/local/bin:relative/bin:/opt/bin',
) => {
  const exec = mockExecFile(responder);
  const deps: DiscoveryDeps = {
    fs: fakeFs(files),
    execFile: exec.execFile,
    env: { PATH: path },
    platform: 'linux',
    nodeExecPath: '/usr/bin/node',
    homeDir: '/home/me',
  };
  return { deps, calls: exec.calls };
};

describe('findExecutable', () => {
  it('ignores relative PATH entries and non-executable files', async () => {
    const { deps } = posixDeps({
      'relative/bin/claude': {},
      '/usr/local/bin/claude': { mode: 0o644 },
      '/opt/bin/claude': {},
    });
    expect(await findExecutable('claude', deps)).toBe('/opt/bin/claude');
    expect(await findExecutable('codex', deps)).toBeNull();
  });

  it('prefers .exe over PATHEXT order on win32', async () => {
    const deps = {
      fs: fakeFs({ 'C:\\bin\\codex.cmd': {}, 'C:\\bin\\codex.exe': {} }),
      env: { Path: 'C:\\bin', PATHEXT: '.CMD;.EXE' },
      platform: 'win32' as const,
    };
    expect(await findExecutable('codex', deps)).toMatch(/codex\.exe$/);
  });
});

describe('resolveSpawnTarget', () => {
  it('returns the binary itself outside win32 shims', async () => {
    const { deps } = posixDeps({});
    expect(await resolveSpawnTarget('/opt/bin/claude', deps)).toEqual({
      command: '/opt/bin/claude',
      prefixArgs: [],
    });
  });

  it('parses an npm cmd shim into node + script and rejects unknown shims', async () => {
    const shim =
      '@ECHO off\r\n"%_prog%"  "%dp0%\\node_modules\\@google\\gemini-cli\\dist\\index.js" %*\r\n';
    const files: Record<string, FakeFile> = {
      'C:\\npm\\gemini.cmd': { content: shim },
      'C:\\npm\\node_modules\\@google\\gemini-cli\\dist\\index.js': {},
      'C:\\npm\\odd.cmd': { content: 'echo hi' },
    };
    const deps = { fs: fakeFs(files), platform: 'win32' as const, nodeExecPath: 'C:/node.exe' };
    const target = await resolveSpawnTarget('C:\\npm\\gemini.cmd', deps);
    expect(target?.command).toBe('C:/node.exe');
    expect(target?.prefixArgs[0]).toMatch(/gemini-cli[\\/]dist[\\/]index\.js$/);
    expect(await resolveSpawnTarget('C:\\npm\\odd.cmd', deps)).toBeNull();
  });
});

describe('createAgentDiscovery', () => {
  it('probes four agents in parallel and reports versions and reasons', async () => {
    const { deps, calls } = posixDeps(
      {
        '/opt/bin/claude': {},
        '/opt/bin/opencode': {},
        '/home/me/.local/bin/gemini': {},
      },
      (file) => {
        if (file.endsWith('opencode')) {
          return errnoError('ETIMEDOUT');
        }
        return file.endsWith('claude') ? '2.1.0 (Claude Code)\n' : 'gemini 0.9.1\n';
      },
      '/opt/bin:/home/me/.local/bin',
    );
    const agents = await createAgentDiscovery(deps).list();
    expect(agents.map(toDetectedAgent)).toEqual([
      {
        id: 'claude',
        displayName: 'Claude Code',
        available: true,
        version: '2.1.0',
        binaryPath: '/opt/bin/claude',
        reason: null,
      },
      {
        id: 'codex',
        displayName: 'Codex CLI',
        available: false,
        version: null,
        binaryPath: null,
        reason: 'not-found',
      },
      {
        id: 'opencode',
        displayName: 'OpenCode',
        available: false,
        version: null,
        binaryPath: '/opt/bin/opencode',
        reason: 'probe-failed',
      },
      {
        id: 'gemini',
        displayName: 'Gemini CLI',
        available: true,
        version: '0.9.1',
        binaryPath: '~/.local/bin/gemini',
        reason: null,
      },
    ]);
    expect(calls.every((call) => call.args.at(-1) === '--version')).toBe(true);
    expect(calls.every((call) => call.timeout === 5_000)).toBe(true);
  });

  it('caches results, refreshes on demand and shares in-flight probes', async () => {
    const { deps, calls } = posixDeps({ '/opt/bin/claude': {} });
    const discovery = createAgentDiscovery(deps);
    await Promise.all([discovery.list(), discovery.list()]);
    expect(calls).toHaveLength(1);
    await discovery.list();
    expect(calls).toHaveLength(1);
    await discovery.list({ refresh: true });
    expect(calls).toHaveLength(2);
  });
});

describe('displayBinaryPath', () => {
  it('replaces only the home prefix', () => {
    expect(displayBinaryPath('/home/me/bin/x', '/home/me')).toBe('~/bin/x');
    expect(displayBinaryPath('/home/meow/bin/x', '/home/me')).toBe('/home/meow/bin/x');
  });
});

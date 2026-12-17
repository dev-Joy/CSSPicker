import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { SourceMapResolver } from '../sourcemap/sourcemap-resolver.js';
import { nodeFsDeps, type FsDeps } from '../fs-deps.js';
import { createChangePipeline, type ChangePipeline } from './change-pipeline.js';
import { draftInput } from '../testing/fixtures.js';

// AC-01 · FR-01 — 요청 처리 경로에서 동기 fs 호출 0회(비동기 FsDeps 만 사용) 검증.

const BUTTON_TSX = [
  'export function Button() {',
  '  return (',
  '    <div>',
  '      <button className="btn">Save</button>',
  '    </div>',
  '  );',
  '}',
  '',
].join('\n');

type SpyFs = {
  readonly deps: FsDeps;
  syncCalls(): number;
  asyncReads(): number;
};

const createSpyFs = (): SpyFs => {
  let syncCalls = 0;
  let asyncReads = 0;
  const forbidden = (): never => {
    syncCalls += 1;
    throw new Error('synchronous fs must not be used on the request path');
  };
  const deps: FsDeps = {
    ...nodeFsDeps,
    existsSync: forbidden,
    realpathSync: forbidden,
    readFileSync: forbidden,
    statSync: forbidden,
    readlinkSync: forbidden,
    readdirSync: forbidden,
    writeFileSync: forbidden,
    renameSync: forbidden,
    chmodSync: forbidden,
    mkdirSync: forbidden,
    unlinkSync: forbidden,
    readFile: async (path, encoding) => {
      asyncReads += 1;
      return nodeFsDeps.readFile(path, encoding);
    },
  };
  return { deps, syncCalls: () => syncCalls, asyncReads: () => asyncReads };
};

describe('createChangePipeline async fs (AC-01)', () => {
  let base: string;
  let projectRoot: string;

  beforeEach(() => {
    base = realpathSync(mkdtempSync(join(tmpdir(), 'csspicker-pipeline-async-')));
    projectRoot = join(base, 'project');
    const file = join(projectRoot, 'src', 'components', 'Button.tsx');
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(join(projectRoot, 'package.json'), JSON.stringify({ name: 'async-project' }));
    writeFileSync(file, BUTTON_TSX);
  });

  afterEach(() => {
    rmSync(base, { recursive: true, force: true });
  });

  const createPipeline = (fs: FsDeps): ChangePipeline =>
    createChangePipeline({
      randomUUID: () => '11111111-1111-4111-8111-111111111111',
      now: () => 1_700_000_000_000,
      resolution: {
        sourceMap: { resolve: async () => null } as unknown as SourceMapResolver,
        rootResolver: {
          resolve: async () => ({ projectRoot, source: 'manual-binding' }),
          inspect: async () => ({
            resolution: { projectRoot, source: 'manual-binding' },
            candidates: [],
          }),
          invalidate: () => {},
        },
        fs,
        runtime: 'darwin',
      },
    });

  it('never calls sync fs on POST /changes processing (pipeline + anchor + definitionLocation)', async () => {
    const spy = createSpyFs();
    const pipeline = createPipeline(spy.deps);
    const input = draftInput();
    const change = await pipeline.process({
      ...input,
      reactTarget: {
        ...input.reactTarget,
        location: {
          file: 'src/components/Button.tsx',
          line: 4,
          column: 7,
          source: 'debugSource',
        },
        componentChain: [
          {
            name: 'Button',
            isUserCode: true,
            location: {
              file: 'src/components/Button.tsx',
              line: 4,
              column: 7,
              source: 'debugSource',
            },
          },
        ],
        fingerprint: {
          ownerComponentName: 'Button',
          jsxTagHint: 'button',
          staticClassTokens: ['btn'],
          textSnippet: 'Save',
        },
      },
    });

    expect(spy.syncCalls()).toBe(0);
    expect(spy.asyncReads()).toBeGreaterThan(0);
    expect(change.verification).toMatchObject({
      confidence: 'exact',
      projectRoot,
      rootResolutionSource: 'manual-binding',
    });
    expect(change.reactTarget.componentChain[0]?.definitionLocation).toMatchObject({ line: 1 });
  });
});

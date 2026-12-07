import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { startTestDaemon, type TestDaemon, type WsClient } from '../testing/daemon-harness.js';
import { draftInput } from '../testing/fixtures.js';

/**
 * NFR-01 부하 재현 테스트 — 요청 경로 동기 fs·입력 상한·동시성 제어의 개선 전/후 비교 기준.
 *
 * baseline (개선 전, INT-20261206-130548 Step 0):
 * - 측정일: 2026-12-07 (Asia/Seoul)
 * - 환경: macOS darwin arm64, Node v22 계열, vitest 5, 단일 프로세스(127.0.0.1 루프백)
 * - 조건: 아래 세 시나리오를 각각 새 데몬 인스턴스로 실행(캐시·스토어 초기 상태)
 *   ① 소형 항목 100건 `POST /changes` 10회(요청 본문 ≈ 0.5MiB, 개선 전 상한 없음)
 *   ② 80KB 파일 10개를 참조하는 미확정 항목 10건 + `GET /changes/pending` 50회 폴링
 *   ③ `POST /changes` 24건 동시 요청 + WS 연결 40개 동시 수립
 * - 실측(개선 전, 2026-12-07):
 *   ① p50 = 5.4ms, p95 = 13.7ms (n=10, 429 0건)
 *   ② p50 = 57.9ms, p95 = 66.6ms (n=50 — 매 폴링마다 20개 80KB 파일 재읽기 + maskCode)
 *   ③ p50 = 9.1ms, p95 = 17.6ms (n=24, 429 0건) / WS 40개 전부 수립(거절 0건 — 상한 미구현)
 *
 * 개선 후(Step 7) 동일 조건 재실행해 p50/p95 감소와 ③의 429/WS 거절 동작을 비교한다.
 * 상한 도입 이후에는 429 응답이 정상 결과이므로 이 테스트는 5xx·프로토콜 오류만 실패로 간주한다.
 *
 * 개선 후 실측(Step 7 — 2026-12-07, 동일 조건 3회 재실행 · 각 회차 새 데몬 인스턴스):
 * - 환경: macOS 26.7.3 arm64(darwin), Node v22.22.0, vitest 5, 단일 프로세스(127.0.0.1 루프백)
 * - 명령: `pnpm --filter @csspicker/daemon exec vitest run src/routes/changes.load.test.ts`
 *   | 회차 | ① POST 100 items (n=10) | ② pending poll ×50 (n=50) | ③ 동시 POST ×24 + WS 40 (n=24) |
 *   | :--- | :--- | :--- | :--- |
 *   | 1회 | p50 5.5ms / p95 14.2ms | p50 4.4ms / p95 5.5ms | p50 10.4ms / p95 18.4ms · ws-ok 32 / ws-rejected 8 |
 *   | 2회 | p50 5.8ms / p95 16.1ms | p50 4.3ms / p95 5.2ms | p50 10.2ms / p95 17.6ms · ws-ok 32 / ws-rejected 8 |
 *   | 3회 | p50 5.4ms / p95 14.0ms | p50 4.4ms / p95 5.4ms | p50 11.6ms / p95 18.8ms · ws-ok 32 / ws-rejected 8 |
 * - 판정: 캐시 히트 폴링(②) p50 57.9ms → 4.3~4.4ms(약 13배), p95 66.6ms → 5.2~5.5ms(약 12~13배) 감소.
 *   ① 지연은 baseline(5.4ms/13.7ms)과 동등, ③ 지연도 동등하며 WS 는 상한(32) 도입으로 33번째부터 429 거절(정상 동작).
 *   (baseline 대비 모든 회차에서 5xx/err 0건, ①·③ 429 0건 — 큐 미포화 상태)
 */

type Sample = { readonly label: string; readonly ms: number; readonly status: number };

const percentile = (values: readonly number[], ratio: number): number => {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.ceil(sorted.length * ratio) - 1);
  return sorted[index] ?? 0;
};

const summarize = (samples: readonly Sample[]): string => {
  const ok = samples.filter((sample) => sample.status >= 200 && sample.status < 300);
  const tooMany = samples.filter((sample) => sample.status === 429);
  const failed = samples.filter((sample) => sample.status >= 500 || sample.status === 0);
  const durations = samples.map((sample) => sample.ms);
  return [
    `n=${samples.length}`,
    `ok=${ok.length}`,
    `429=${tooMany.length}`,
    `5xx/err=${failed.length}`,
    `p50=${percentile(durations, 0.5).toFixed(1)}ms`,
    `p95=${percentile(durations, 0.95).toFixed(1)}ms`,
    `max=${Math.max(0, ...durations).toFixed(1)}ms`,
  ].join(' ');
};

const time = async (label: string, run: () => Promise<{ status: number }>): Promise<Sample> => {
  const started = performance.now();
  const response = await run();
  return { label, ms: performance.now() - started, status: response.status };
};

const collectionFiller = (bytes: number): string =>
  `const filler = '${'a'.repeat(Math.max(0, bytes))}';`;

const componentSource = (_index: number, fillerBytes: number): string =>
  [
    collectionFiller(fillerBytes),
    'export function BigComponent() {',
    '  return (',
    '    <div className="wrapper">',
    `      <button className="btn">Save</button>`,
    '    </div>',
    '  );',
    '}',
    '',
  ].join('\n');

const writeProjectFile = (root: string, relative: string, content: string): void => {
  const path = join(root, relative);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
};

describe('NFR-01 request-path load baseline', () => {
  let daemon: TestDaemon | undefined;
  let base: string | undefined;
  const clients: WsClient[] = [];

  afterEach(async () => {
    for (const client of clients.splice(0)) {
      client.close();
    }
    await daemon?.stop();
    daemon = undefined;
    if (base !== undefined) {
      rmSync(base, { recursive: true, force: true });
      base = undefined;
    }
  });

  it('scenario 1: POST /changes with 100 small items (body under 1MiB)', async () => {
    daemon = await startTestDaemon();
    const samples: Sample[] = [];
    for (let round = 0; round < 10; round += 1) {
      const items = Array.from({ length: 100 }, (_, index) =>
        draftInput({
          changes: [],
          rawCss: `.c-${round}-${index} { color: red; }`,
          note: 'x'.repeat(5_000),
        }),
      );
      samples.push(await time('post-100', () => daemon!.json('POST', '/changes', { items })));
    }
    const summary = summarize(samples);
    console.log(`[load][baseline] ① POST /changes 100 items: ${summary}`);
    expect(samples.every((sample) => sample.status < 500)).toBe(true);
  }, 120_000);

  it('scenario 2: GET /changes/pending polling with 10 x 80KB duplicate-name candidates', async () => {
    base = realpathSync(mkdtempSync(join(tmpdir(), 'csspicker-load-')));
    const projectRoot = join(base, 'project');
    mkdirSync(projectRoot, { recursive: true });
    writeFileSync(join(projectRoot, 'package.json'), JSON.stringify({ name: 'load-project' }));
    writeFileSync(
      join(projectRoot, 'pnpm-workspace.yaml'),
      "packages:\n  - 'apps/*'\n  - 'packages/*'\n",
    );
    writeProjectFile(projectRoot, 'apps/web/package.json', '{"name":"web"}');
    writeProjectFile(projectRoot, 'packages/ui/package.json', '{"name":"@scope/ui"}');
    // 동명 컴포넌트가 두 워크스페이스 패키지에 존재 → 매 폴링마다 교차 확정이 ambiguous 로 재검증(파일 재읽기)
    const fillerBytes = 80 * 1024;
    const relativeFiles = Array.from(
      { length: 10 },
      (_, index) => `src/components/Big${index}.tsx`,
    );
    for (const packageDir of ['apps/web', 'packages/ui']) {
      relativeFiles.forEach((relative, index) => {
        writeProjectFile(
          projectRoot,
          join(packageDir, relative),
          componentSource(index, fillerBytes),
        );
      });
    }

    daemon = await startTestDaemon();
    const items = relativeFiles.map((relative, index) => {
      const input = draftInput({
        origin: 'http://localhost:4000',
        pageUrl: 'http://localhost:4000/',
      });
      return {
        ...input,
        reactTarget: {
          ...input.reactTarget,
          location: { file: relative, line: 5, column: 7, source: 'debugSource' },
          componentChain: [{ name: 'BigComponent', isUserCode: true }],
          fingerprint: {
            ownerComponentName: 'BigComponent',
            jsxTagHint: 'button',
            staticClassTokens: ['btn'],
            textSnippet: 'Save',
          },
        },
        changes: [
          {
            property: 'padding',
            before: null,
            beforeComputed: '8px',
            after: `${index}px`,
            unit: 'px',
          },
        ],
      };
    });
    expect((await daemon.json('POST', '/changes', { items })).status).toBe(200);

    const query = `/changes/pending?workspaceRoot=${encodeURIComponent(projectRoot)}`;
    const samples: Sample[] = [];
    for (let round = 0; round < 50; round += 1) {
      samples.push(await time('poll', () => daemon!.request({ path: query })));
    }
    const summary = summarize(samples);
    console.log(`[load][baseline] ② GET /changes/pending poll x50: ${summary}`);
    expect(samples.every((sample) => sample.status < 500)).toBe(true);
  }, 180_000);

  it('scenario 3: 24 concurrent POST /changes + 40 concurrent WS connections', async () => {
    daemon = await startTestDaemon();
    const wsResults = await Promise.allSettled(
      Array.from({ length: 40 }, () => daemon!.connectWs()),
    );
    for (const result of wsResults) {
      if (result.status === 'fulfilled') {
        clients.push(result.value);
      }
    }
    const wsRejected = wsResults.filter((result) => result.status === 'rejected').length;

    const samples = await Promise.all(
      Array.from({ length: 24 }, (_, index) =>
        time('concurrent-post', () =>
          daemon!.json('POST', '/changes', {
            items: [
              draftInput({ changes: [], rawCss: `.burst-${index} { color: blue; }` }),
              draftInput({ changes: [], styleRequest: `burst ${index}` }),
            ],
          }),
        ),
      ),
    );
    const summary = summarize(samples);
    console.log(
      `[load][baseline] ③ concurrent POST x24 + WS x40: ${summary} ws-ok=${clients.length} ws-rejected=${wsRejected}`,
    );
    expect(samples.every((sample) => sample.status < 500)).toBe(true);
  }, 120_000);
});

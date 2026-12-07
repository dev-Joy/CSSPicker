import { createServer, type Server } from 'node:http';
import { GenMapping, addMapping, toEncodedMap } from '@jridgewell/gen-mapping';
import { DAEMON_HOST } from '@csspicker/shared';

// 테스트 전용: 127.0.0.1:0 에 번들·.map 을 서빙하는 dev 서버 흉내(Vite /@fs/ 인라인 맵, Next 외부 .map).
export type ServedFile = {
  readonly status?: number;
  readonly body: string;
  readonly delayMs?: number;
  readonly headers?: Readonly<Record<string, string>>;
};

export type SourceMapServer = {
  readonly origin: string;
  readonly requests: string[];
  set(path: string, file: ServedFile): void;
  close(): Promise<void>;
};

export const startSourceMapServer = (): Promise<SourceMapServer> =>
  new Promise((resolve, reject) => {
    const files = new Map<string, ServedFile>();
    const requests: string[] = [];
    const server: Server = createServer((req, res) => {
      const url = req.url ?? '/';
      requests.push(url);
      const file = files.get(url) ?? files.get(url.replace(/\?.*$/, ''));
      const send = (): void => {
        if (file === undefined) {
          res.writeHead(404).end('not found');
          return;
        }
        res
          .writeHead(file.status ?? 200, {
            'content-type': 'application/javascript',
            ...file.headers,
          })
          .end(file.body);
      };
      if (file?.delayMs !== undefined) {
        setTimeout(send, file.delayMs).unref();
      } else {
        send();
      }
    });
    server.once('error', reject);
    server.listen(0, DAEMON_HOST, () => {
      const address = server.address();
      const port = typeof address === 'object' && address !== null ? address.port : 0;
      resolve({
        origin: `http://${DAEMON_HOST}:${port}`,
        requests,
        set: (path, file) => files.set(path, file),
        close: () =>
          new Promise((done) => {
            server.closeAllConnections();
            server.close(() => done());
          }),
      });
    });
  });

export type MappingSpec = {
  readonly source: string;
  /** 1-based 번들 줄 */
  readonly generatedLine: number;
  /** 0-based 번들 열 */
  readonly generatedColumn: number;
  /** 1-based 원본 줄 */
  readonly originalLine: number;
  /** 0-based 원본 열 */
  readonly originalColumn: number;
};

/** gen-mapping 으로 v3 맵 JSON 문자열 생성. */
export const buildSourceMap = (mappings: readonly MappingSpec[], file = 'bundle.js'): string => {
  const map = new GenMapping({ file });
  for (const mapping of mappings) {
    addMapping(map, {
      source: mapping.source,
      generated: { line: mapping.generatedLine, column: mapping.generatedColumn },
      original: { line: mapping.originalLine, column: mapping.originalColumn },
    });
  }
  return JSON.stringify(toEncodedMap(map));
};

export const inlineSourceMapComment = (mapJson: string): string =>
  `//# sourceMappingURL=data:application/json;base64,${Buffer.from(mapJson, 'utf8').toString('base64')}`;

export type EvalModuleSpec = {
  /** `webpack-internal:///(<ns>)/./<path>` */
  readonly sourceUrl: string;
  readonly code: string;
  readonly mapJson: string;
};

/**
 * Next dev(Webpack `eval-source-map`) 청크 흉내 — 모듈별
 * `eval("<code>\n//# sourceMappingURL=data:...\n//# sourceURL=<url>\n");` (문자열 리터럴 안 `\n` 은 이스케이프).
 */
export const buildEvalChunk = (modules: readonly EvalModuleSpec[]): string =>
  modules
    .map(
      (module) =>
        `eval(${JSON.stringify(`${module.code}\n${inlineSourceMapComment(module.mapJson)}\n//# sourceURL=${module.sourceUrl}\n`)});`,
    )
    .join('\n');

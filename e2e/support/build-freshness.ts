import { readdir, stat } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

export type FreshnessTarget = {
  label: string;
  /** 절대 경로. 가장 오래된 mtime 을 기준으로 한다. */
  artifacts: string[];
  /** 파일 또는 디렉터리 절대 경로(디렉터리는 재귀). */
  inputs: string[];
  exclude?: (path: string) => boolean;
  /** 안내할 빌드 명령. */
  build: string;
};

export type StaleEntry = {
  label: string;
  /** 비교에 쓴 가장 오래된 산출물. */
  artifact: string;
  /** 대상의 전체 산출물(메시지 출력용). */
  artifacts: string[];
  artifactMtime: Date;
  newestInput: string;
  newestInputMtime: Date;
  build: string;
};

type Newest = { path: string; mtimeMs: number };

// 빌드 산출물·의존성 디렉터리는 입력이 아니므로 순회하지 않는다(NFR-2).
const SKIP_DIRS = new Set(['node_modules', 'dist', 'output', '.wxt']);

const pickNewer = (a: Newest | undefined, b: Newest | undefined): Newest | undefined => {
  if (a === undefined) {
    return b;
  }
  if (b === undefined) {
    return a;
  }
  return b.mtimeMs > a.mtimeMs ? b : a;
};

/** path(파일/디렉터리) 하위에서 mtime 이 가장 최신인 파일. 부재·제외 시 undefined. */
const newestUnder = async (
  path: string,
  exclude: ((path: string) => boolean) | undefined,
): Promise<Newest | undefined> => {
  if (exclude?.(path) === true) {
    return undefined;
  }
  let info;
  try {
    info = await stat(path);
  } catch {
    return undefined;
  }
  if (info.isFile()) {
    return { path, mtimeMs: info.mtimeMs };
  }
  if (!info.isDirectory()) {
    return undefined;
  }
  let children;
  try {
    children = await readdir(path, { withFileTypes: true });
  } catch {
    return undefined;
  }
  let newest: Newest | undefined;
  for (const child of children) {
    if (child.name.startsWith('.')) {
      continue;
    }
    if (child.isDirectory() && SKIP_DIRS.has(child.name)) {
      continue;
    }
    newest = pickNewer(newest, await newestUnder(join(path, child.name), exclude));
  }
  return newest;
};

/** 산출물(가장 오래된 mtime)보다 최신 입력이 엄격히 새로운 대상을 수집한다. 동일 mtime 은 fresh. */
export async function findStaleArtifacts(targets: FreshnessTarget[]): Promise<StaleEntry[]> {
  const stale: StaleEntry[] = [];
  for (const target of targets) {
    let oldest: Newest | undefined;
    let artifactsOk = true;
    for (const artifact of target.artifacts) {
      try {
        const info = await stat(artifact);
        if (oldest === undefined || info.mtimeMs < oldest.mtimeMs) {
          oldest = { path: artifact, mtimeMs: info.mtimeMs };
        }
      } catch {
        artifactsOk = false;
        break;
      }
    }
    if (!artifactsOk || oldest === undefined) {
      continue;
    }
    let newest: Newest | undefined;
    for (const input of target.inputs) {
      newest = pickNewer(newest, await newestUnder(input, target.exclude));
    }
    if (newest === undefined || newest.mtimeMs <= oldest.mtimeMs) {
      continue;
    }
    stale.push({
      label: target.label,
      artifact: oldest.path,
      artifacts: target.artifacts,
      artifactMtime: new Date(oldest.mtimeMs),
      newestInput: newest.path,
      newestInputMtime: new Date(newest.mtimeMs),
      build: target.build,
    });
  }
  return stale;
}

const pad2 = (value: number): string => String(value).padStart(2, '0');

/** 로컬 시각 `YYYY-MM-DDTHH:mm:ss`. */
const formatLocalIso = (date: Date): string =>
  `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}` +
  `T${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;

const toRepoRelative = (root: string, path: string): string =>
  relative(root, path).split(sep).join('/');

export function formatStaleReport(entries: StaleEntry[], root: string): string {
  const lines = [
    'CSSPicker E2E build artifacts are stale (E2E does not auto-build). Rebuild first:',
  ];
  for (const entry of entries) {
    const artifacts = entry.artifacts.map((path) => toRepoRelative(root, path)).join(', ');
    lines.push(
      `- ${artifacts} — built at ${formatLocalIso(entry.artifactMtime)} (local)`,
      `  newer source: ${toRepoRelative(root, entry.newestInput)} (${formatLocalIso(entry.newestInputMtime)})`,
      `  build: ${entry.build}`,
    );
  }
  if (entries.some((entry) => entry.label === 'shared')) {
    lines.push('', 'Note: shared is stale — run pnpm build (rebuilds shared, then extension).');
  }
  return lines.join('\n');
}

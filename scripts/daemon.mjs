#!/usr/bin/env node
// T-07 — 루트 `pnpm daemon` 1명령: 빌드된 데몬(packages/daemon/dist/bin.js)을 기동한다.
// 경로는 process.cwd() 가 아닌 이 스크립트 위치 기준으로 해석한다.
import { access } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const bin = fileURLToPath(new URL('../packages/daemon/dist/bin.js', import.meta.url));

const exists = async (filePath) => {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
};

if (await exists(bin)) {
  const { runMain } = await import(pathToFileURL(bin).href);
  await runMain();
} else {
  process.stderr.write(
    `[csspicker] daemon is not built yet — run \`pnpm install && pnpm build\` in ${ROOT} first.\n`,
  );
  process.exitCode = 1;
}

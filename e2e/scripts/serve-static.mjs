#!/usr/bin/env node
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';

// INT-20261211-140648 — 단일 HTML Fixture 전용 최소 정적 서버(node 내장 모듈만).
// 사용: node serve-static.mjs --host 127.0.0.1 --port <n> (cwd 기준 서빙, `/` → index.html, `..` 탈출 차단)
const argValue = (name, fallback) => {
  const index = process.argv.indexOf(name);
  return index >= 0 && process.argv[index + 1] !== undefined ? process.argv[index + 1] : fallback;
};

const host = argValue('--host', '127.0.0.1');
const port = Number(argValue('--port', '0'));
const root = resolve(process.cwd());

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

const resolveRequestPath = (url) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(url ?? '/', 'http://localhost').pathname);
  } catch {
    return null;
  }
  if (pathname.split('/').includes('..') || pathname.includes('\0')) {
    return null;
  }
  const relative = pathname.endsWith('/') ? `${pathname}index.html` : pathname;
  const full = resolve(join(root, relative));
  return full === root || full.startsWith(root + sep) ? full : null;
};

const server = createServer((req, res) => {
  const file = resolveRequestPath(req.url);
  if (file === null) {
    res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' }).end('bad request');
    return;
  }
  let isFile = false;
  try {
    isFile = statSync(file).isFile();
  } catch {
    isFile = false;
  }
  if (!isFile) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('not found');
    return;
  }
  res.writeHead(200, {
    'content-type': CONTENT_TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'cache-control': 'no-store',
  });
  createReadStream(file).pipe(res);
});

server.listen(port, host, () => {
  console.log(`[serve-static] http://${host}:${port}/ (root: ${root})`);
});

const shutdown = () => {
  server.close(() => process.exit(0));
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

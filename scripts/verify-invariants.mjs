#!/usr/bin/env node
// 코드 불변식 검사: process.cwd() 금지(§6.8) + shared 스키마/타입 중복 선언 금지.
// Node 내장 모듈만 사용한다(신규 의존성 없음).
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CWD_SCAN_DIRS = [
  'packages/shared/src',
  'packages/daemon/src',
  'packages/mcp-server/src',
  'packages/extension/entrypoints',
  'packages/extension/lib',
];
const DUP_SCAN_DIRS = [
  'packages/daemon/src',
  'packages/mcp-server/src',
  'packages/extension/entrypoints',
  'packages/extension/lib',
];
const SHARED_INDEX = 'packages/shared/src/index.ts';

// 파일 단위 allowlist(현재 비어 있음). CLI 진입점 예외가 필요하면
// `packages/daemon/src/bin.ts`만 사유와 함께 추가한다.
const PROCESS_CWD_ALLOWLIST = new Map();

const PROCESS_CWD_RE = /\bprocess\s*\.\s*cwd\s*\(/;
const SHARED_EXPORT_RE = /^\s{2,}(?:type\s+)?([A-Za-z_$][\w$]*),?\s*$/;

function walk(dirRel) {
  const abs = path.join(ROOT, dirRel);
  const out = [];
  let entries;
  try {
    entries = readdirSync(abs, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const rel = path.posix.join(dirRel, entry.name);
    if (entry.isDirectory()) {
      out.push(...walk(rel));
    } else if (entry.isFile() && /\.tsx?$/.test(entry.name)) {
      out.push(rel);
    }
  }
  return out;
}

function readLines(rel) {
  return readFileSync(path.join(ROOT, rel), 'utf8').split(/\r?\n/);
}

function sharedExportNames() {
  const names = new Set();
  for (const line of readLines(SHARED_INDEX)) {
    const match = SHARED_EXPORT_RE.exec(line);
    if (match) names.add(match[1]);
  }
  return names;
}

const violations = [];

function scanProcessCwd(dirRel) {
  for (const rel of walk(dirRel)) {
    // §6.8 계약: no-process-cwd 는 테스트 파일 제외(중복 스키마 규칙은 테스트 포함 유지).
    if (/\.test\.tsx?$/.test(rel)) continue;
    if (PROCESS_CWD_ALLOWLIST.has(rel)) continue;
    const lines = readLines(rel);
    lines.forEach((line, index) => {
      if (PROCESS_CWD_RE.test(line)) {
        violations.push({
          file: rel,
          line: index + 1,
          rule: 'no-process-cwd',
          detail: 'process.cwd() 금지 — 루트는 런타임 전달/주입으로 해결',
        });
      }
    });
  }
}

function scanDuplicateSharedSchema() {
  const names = sharedExportNames();
  if (names.size === 0) return;
  for (const dirRel of DUP_SCAN_DIRS) {
    for (const rel of walk(dirRel)) {
      const lines = readLines(rel);
      lines.forEach((line, index) => {
        for (const name of names) {
          const declRe = new RegExp(
            `^(?:export\\s+)?(?:const|let|var|type|interface|class|function|enum)\\s+${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`,
          );
          if (declRe.test(line)) {
            violations.push({
              file: rel,
              line: index + 1,
              rule: 'no-duplicate-shared-schema',
              detail: `'${name}'은 @csspicker/shared에서 import해야 함(중복 선언 금지)`,
            });
          }
        }
      });
    }
  }
}

for (const dirRel of CWD_SCAN_DIRS) scanProcessCwd(dirRel);
scanDuplicateSharedSchema();

violations.sort((a, b) => (a.file === b.file ? a.line - b.line : a.file.localeCompare(b.file)));

if (violations.length === 0) {
  process.stdout.write('verify-invariants: OK (위반 0건)\n');
  process.exit(0);
}

for (const v of violations) {
  process.stdout.write(`${v.file}:${v.line} [${v.rule}] ${v.detail}\n`);
}
process.stdout.write(
  `verify-invariants: 위반 ${violations.length}건 — 규칙 위반을 먼저 해소하세요.\n`,
);
process.exit(1);

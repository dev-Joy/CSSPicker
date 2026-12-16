#!/usr/bin/env node
// 코드 불변식 검사: process.cwd() 금지(§6.8) + shared 스키마/타입 중복 선언 금지
// + INT-20261206-145500 정적 보안 가드(요청 경로 *Sync fs·innerHTML·비상수 시간 토큰 비교).
// Node 내장 모듈만 사용한다(신규 의존성 없음).
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CWD_SCAN_DIRS = [
  'packages/shared/src',
  'packages/daemon/src',
  'packages/mcp-server/src',
  'packages/vite-plugin/src',
  'packages/cli/src',
  'packages/extension/entrypoints',
  'packages/extension/lib',
  'packages/extension/embed',
];
const DUP_SCAN_DIRS = [
  'packages/daemon/src',
  'packages/mcp-server/src',
  'packages/vite-plugin/src',
  'packages/cli/src',
  'packages/extension/entrypoints',
  'packages/extension/lib',
  'packages/extension/embed',
];
const SHARED_INDEX = 'packages/shared/src/index.ts';

// 파일 단위 allowlist — CLI 진입점만 프로세스 런타임 cwd를 읽을 수 있다(INT-20261215-140847).
const PROCESS_CWD_ALLOWLIST = new Map([
  [
    'packages/cli/src/bin.ts',
    'CLI 진입점 — 런타임 process.cwd()를 deps.cwd로 주입(INT-20261215-140847 NFR-3)',
  ],
]);

const PROCESS_CWD_RE = /\bprocess\s*\.\s*cwd\s*\(/;
const SHARED_EXPORT_RE = /^\s{2,}(?:type\s+)?([A-Za-z_$][\w$]*),?\s*$/;

// ---- INT-20261206-145500 정적 보안 가드 -------------------------------------------------
// 한계(spec §9 R-2): 라인 단위 정규식이므로 ① 변수 별칭(`const f = fs.readFileSync`),
// ② 호출 이름과 `(` 사이 개행(`readFileSync\n(`), ③ 문자열 리터럴로 조립한 접근자는 미탐한다.
// 주석 처리는 `stripComments`(문자 단위 상태기계)가 담당해 문자열 내부 `//`·`/*` 오탐과
// 인라인 주석 뒤 코드 미탐을 방지한다.

/** no-daemon-request-sync-fs: 요청 경로 동기 fs 호출 금지(테스트·testing 헬퍼 제외). */
const SYNC_FS_SCAN_DIRS = ['packages/daemon/src'];
const SYNC_FS_EXCLUDED_PREFIX = 'packages/daemon/src/testing/';
const SYNC_FS_RE =
  /\b(?:readFile|writeFile|appendFile|readdir|mkdir|mkdtemp|realpath|readlink|lstat|stat|exists|access|open|rename|copyFile|rm|rmdir|unlink|chmod|chown|symlink)Sync\s*\(|\[\s*['"][A-Za-z]+Sync['"]\s*\]/;
// 저장소 전역 공용 지점(초기화·CLI·공용 래퍼·토큰 영속)만 예외. 키: 저장소 상대 posix 경로.
const SYNC_FS_ALLOWLIST = new Map([
  [
    'packages/daemon/src/fs-deps.ts',
    '공통 fs 의존성 어댑터 — 동기 구현을 감싸 비동기 계약으로 노출(INT-20261206-130548 잔여)',
  ],
  [
    'packages/daemon/src/token.ts',
    '토큰 영속 파일 생성·읽기(부팅/CLI 경로, INT-20261206-130548 잔여)',
  ],
  ['packages/daemon/src/pair-cli.ts', 'CLI 페어링 출력 경로(INT-20261206-130548 잔여)'],
  ['packages/daemon/src/server.ts', '데몬 부팅 시 TLS/소켓 준비(INT-20261206-130548 잔여)'],
  ['packages/daemon/src/file-permissions.ts', '권한 0600 설정 래퍼(INT-20261206-130548 잔여)'],
  [
    'packages/daemon/src/path/wsl-path-bridge.ts',
    'WSL 경로 브리지 초기화 폴백(INT-20261206-130548 잔여)',
  ],
]);

/** no-inner-html: 프로덕션 소스 innerHTML/outerHTML 금지(예외 allowlist 현재 없음). */
const INNER_HTML_SCAN_DIRS = [
  'packages/extension/components',
  'packages/extension/entrypoints',
  'packages/extension/lib',
  'packages/extension/embed',
  'packages/shared/src',
  'packages/daemon/src',
  'packages/mcp-server/src',
  'packages/vite-plugin/src',
  'packages/cli/src',
];
const INNER_HTML_EXCLUDED_DIR = 'packages/extension/lib/testing/';
const INNER_HTML_RE =
  /\.\s*(?:innerHTML|outerHTML)\b|\bdangerouslySetInnerHTML\b|\binsertAdjacentHTML\s*\(|\[\s*['"](?:innerHTML|outerHTML)['"]\s*\]/;
// D-04 — innerHTML 계열 예외 허용 경로(현재 없음).
const INNER_HTML_ALLOWLIST = new Set();

/** require-timing-safe-token-compare: 토큰/코드 직접 동등 비교 금지. */
const TOKEN_SCAN_DIRS = ['packages/daemon/src', 'packages/mcp-server/src', 'packages/cli/src'];
const TOKEN_TESTING_SEGMENT = '/src/testing/';
const TOKEN_BARE_CODE_FILES = new Set([
  'packages/daemon/src/pair-code.ts',
  'packages/daemon/src/routes/pair.ts',
]);
// 식별자 끝의 CamelCase 접미(`claimToken`·`accessToken`)는 탐지하고, 뒤에 소문자가 이어지는
// 단어(`tokenizer`·`secretary`)는 비밀값 식별자가 아니므로 제외한다(보수적 차단 허용).
const SECRET_IDENTIFIER_RE = /(?:token|secret|pairCode|pairingCode)(?![a-z])/i;
const TRIVIAL_EXPRESSION_RE = /^(?:null|undefined|true|false|0|''|"")$/;

const isTestFile = (rel) => /\.test\.tsx?$/.test(rel);

/**
 * 문자 단위 상태기계 주석 제거기 — 문자열 리터럴(`'`, `"`, `` ` ``) 내부의 `//`·`/*`는
 * 주석으로 보지 않고(이스케이프 `\\` 고려), 블록 주석 상태는 라인 간 유지한다.
 * `//`는 같은 줄 나머지를, `/* ... *\/`는 해당 구간만 제거하므로 앞뒤 코드는 보존된다
 * (JSX `{/* ... *\/}`도 동일 규칙으로 자연 처리된다).
 * @param {string} line 원본 라인
 * @param {{ inBlock: boolean }} state 라인 간 블록 주석 상태(호출자가 유지)
 * @returns {string} 주석이 제거된 코드 문자열
 */
const stripComments = (line, state) => {
  // JSDoc 본문처럼 `*` 로 시작하는 라인은 블록 주석 연속 라인으로 취급한다(기존 라인 필터 동작 보존).
  // 단, 닫는 토큰 `*/` 가 라인 선두에 오면(블록 주석 종료 직후 같은 줄 코드) 토큰만 소비하고
  // 나머지 구간을 상태기계로 계속 검사해 같은 줄 코드 미탐을 막는다.
  let start = 0;
  if (!state.inBlock) {
    const leadingClose = /^\s*\*\/\s*/.exec(line);
    if (leadingClose !== null) {
      start = leadingClose[0].length;
    } else if (/^\s*\*/.test(line)) {
      return '';
    }
  }
  // 블록 주석이 열려 있으면 아래 상태기계가 `*/` 종료와 뒤 코드 보존을 정확히 처리한다.
  let out = '';
  let quote = null;
  let i = start;
  while (i < line.length) {
    const char = line[i];
    const next = line[i + 1];
    if (state.inBlock) {
      if (char === '*' && next === '/') {
        state.inBlock = false;
        i += 2;
        continue;
      }
      i += 1;
      continue;
    }
    if (quote !== null) {
      out += char;
      if (char === '\\') {
        if (i + 1 < line.length) {
          out += next;
          i += 2;
          continue;
        }
        i += 1;
        continue;
      }
      if (char === quote) {
        quote = null;
      }
      i += 1;
      continue;
    }
    if (char === '/' && next === '/') {
      break;
    }
    if (char === '/' && next === '*') {
      state.inBlock = true;
      i += 2;
      continue;
    }
    if (char === "'" || char === '"' || char === '`') {
      quote = char;
    }
    out += char;
    i += 1;
  }
  return out;
};

const isUnder = (rel, prefix) => rel.startsWith(prefix);
const isUnderAny = (rel, dirs) => dirs.some((dir) => isUnder(rel, `${dir}/`));

/** 주석 제거 후 라인 단위 정규식 매치를 위반 목록으로 변환한다(`re`는 `g` 플래그 없이 전달). */
const scanLinesWithRegex = (rel, lines, re, rule, detail) => {
  const found = [];
  const commentState = { inBlock: false };
  for (const [index, line] of lines.entries()) {
    if (re.test(stripComments(line, commentState))) {
      found.push({ file: rel, line: index + 1, rule, detail });
    }
  }
  return found;
};

/** no-daemon-request-sync-fs — 파일 단위 순수 스캐너(테스트 주입용). */
export function findSyncFsViolations(rel, lines) {
  if (!isUnderAny(rel, SYNC_FS_SCAN_DIRS)) return [];
  if (isUnder(rel, SYNC_FS_EXCLUDED_PREFIX)) return [];
  if (isTestFile(rel)) return [];
  if (SYNC_FS_ALLOWLIST.has(rel)) return [];
  return scanLinesWithRegex(
    rel,
    lines,
    SYNC_FS_RE,
    'no-daemon-request-sync-fs',
    '요청 경로 동기 fs 호출 금지 — 비동기 fs 또는 FsDeps 주입을 사용하세요(INT-20261206-130548)',
  );
}

/** no-inner-html — 파일 단위 순수 스캐너(테스트 주입용). */
export function findInnerHtmlViolations(rel, lines) {
  if (!isUnderAny(rel, INNER_HTML_SCAN_DIRS)) return [];
  if (isTestFile(rel)) return [];
  if (isUnder(rel, INNER_HTML_EXCLUDED_DIR)) return [];
  if (INNER_HTML_ALLOWLIST.has(rel)) return [];
  return scanLinesWithRegex(
    rel,
    lines,
    INNER_HTML_RE,
    'no-inner-html',
    'innerHTML/outerHTML/dangerouslySetInnerHTML/insertAdjacentHTML 금지 — textContent·정제 모듈을 사용하세요(D-04)',
  );
}

const normalizeExpression = (value) => value.replace(/\s+/g, '');

const trailingExpression = (text) => {
  const match = /([A-Za-z_$][\w$]*(?:\s*\.\s*[A-Za-z_$][\w$]*)*)\s*$/.exec(text);
  return match === null ? '' : normalizeExpression(match[1]);
};

const leadingExpression = (text) => {
  const match =
    /^\s*(?:(?:''|""|``)|(?:null|undefined|true|false|0)\b|[A-Za-z_$][\w$]*(?:\s*\.\s*[A-Za-z_$][\w$]*)*)/.exec(
      text,
    );
  return match === null ? '' : normalizeExpression(match[0]);
};

const isTrivialExpression = (expression) =>
  expression === '' ||
  TRIVIAL_EXPRESSION_RE.test(expression) ||
  expression.endsWith('.length') ||
  expression.startsWith('typeof');

const isSecretExpression = (expression, rel) => {
  if (expression === '') return false;
  if (SECRET_IDENTIFIER_RE.test(expression)) return true;
  return TOKEN_BARE_CODE_FILES.has(rel) && /^code$/.test(expression);
};

/** require-timing-safe-token-compare — 파일 단위 순수 스캐너(테스트 주입용). */
export function findTokenCompareViolations(rel, lines) {
  const found = [];
  if (!isUnderAny(rel, TOKEN_SCAN_DIRS)) return found;
  if (rel.includes(TOKEN_TESTING_SEGMENT)) return found;
  if (isTestFile(rel)) return found;
  const commentState = { inBlock: false };
  for (const [index, line] of lines.entries()) {
    const code = stripComments(line, commentState);
    // 라인 단위 면제는 금지한다 — `tokensEqual(`/`timingSafeEqual(` 문자열이 같은 라인에 있으면
    // 별개의 직접 비교까지 전부 면제되어 FR-5/AC-5 가 우회된다. 대신 아래에서 `===`/`!==` 좌우
    // 피연산자만 판정하므로, 래퍼 호출(`tokensEqual(a, b)`)은 `===` 가 없어 자연히 0건이 된다.
    const compareRe = /===|!==/g;
    let match;
    while ((match = compareRe.exec(code)) !== null) {
      const left = trailingExpression(code.slice(0, match.index));
      const right = leadingExpression(code.slice(match.index + match[0].length));
      if (!isSecretExpression(left, rel) && !isSecretExpression(right, rel)) continue;
      if (isTrivialExpression(left) || isTrivialExpression(right)) continue;
      found.push({
        file: rel,
        line: index + 1,
        rule: 'require-timing-safe-token-compare',
        detail:
          '토큰/코드 직접 비교 금지 — tokensEqual 또는 crypto.timingSafeEqual 을 사용하세요(INT-20261206-130548)',
      });
      break;
    }
  }
  return found;
}

// ---- 기존 규칙 -------------------------------------------------------------------------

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

/** no-process-cwd — 파일 단위 순수 스캐너(테스트 주입용). */
export function findProcessCwdViolations(rel, lines) {
  if (!isUnderAny(rel, CWD_SCAN_DIRS)) return [];
  if (isTestFile(rel)) return [];
  if (PROCESS_CWD_ALLOWLIST.has(rel)) return [];
  const found = [];
  for (const [index, line] of lines.entries()) {
    if (PROCESS_CWD_RE.test(line)) {
      found.push({
        file: rel,
        line: index + 1,
        rule: 'no-process-cwd',
        detail: 'process.cwd() 금지 — 루트는 런타임 전달/주입으로 해결',
      });
    }
  }
  return found;
}

function scanProcessCwd(dirRel) {
  for (const rel of walk(dirRel)) {
    // §6.8 계약: no-process-cwd 는 테스트 파일 제외(중복 스키마 규칙은 테스트 포함 유지).
    if (isTestFile(rel)) continue;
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

function scanWith(dirs, finder) {
  for (const dirRel of dirs) {
    for (const rel of walk(dirRel)) {
      violations.push(...finder(rel, readLines(rel)));
    }
  }
}

function main() {
  for (const dirRel of CWD_SCAN_DIRS) scanProcessCwd(dirRel);
  scanDuplicateSharedSchema();
  scanWith(SYNC_FS_SCAN_DIRS, findSyncFsViolations);
  scanWith(INNER_HTML_SCAN_DIRS, findInnerHtmlViolations);
  scanWith(TOKEN_SCAN_DIRS, findTokenCompareViolations);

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
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main();
}

#!/usr/bin/env node
// 문서 정합성 검사(§6.10): updated_at 동기화·금지 패턴·xref·줄번호 참조·엔드포인트 레지스트리·초안 수.
// Node 내장 모듈만 사용한다(신규 의존성 없음).
//
// 스코프: 규칙 1·4·6은 docs/intent/{planned,active,hold}만 검사하고 done/·cancel/은 기본 제외한다.
// done/ 문서를 검사하려면 `--include-done`(규칙 1 한정)을 옵트인한다.
// 위반이 있어도 즉시 우회가 필요하면 `--warn-only` 또는 `CSSPICKER_VERIFY_DOCS_WARN=1`로 Exit 0을 허용한다.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DOCS_REL = 'docs/intent';
const DOCS_ABS = path.join(ROOT, DOCS_REL);
const ALL_STATUSES = ['planned', 'active', 'hold', 'done', 'cancel'];
const TARGET_STATUSES = ['planned', 'active', 'hold'];
const REGISTRY_IDS = ['INT-20261204-014556', 'INT-20261204-014557', 'INT-20261204-014558'];
const DOC_NAMES = ['intent.md', 'spec.md', 'plan.md'];

const HELP_TEXT = `사용법: node scripts/verify-docs.mjs [옵션]

규칙
  r1 updated-at-sync      intent.md updated_at = spec/plan 'Intent updated_at'
  r2 forbidden-pattern    AC-13 엄격 금지 패턴(claim=true·{ pid, port, token } 등) 0건
  r3 xref-exists          <INT-ID> D-n·T-nn·AC-nn 대상 폴더·정의 실존
  r4 no-line-ref          (spec|plan|intent).md:NNN 줄번호 참조 0건
  r5 endpoint-registry    ① §6.4.4 표에 없는 METHOD /path ②③ 사용 0건
  r6 draft-count          파일별 [초안 개수 보고(경고 — 종료 코드 무영향)

스코프
  기본: docs/intent/{planned,active,hold} (done/·cancel/ 제외)
  r2·r5: ID 기준(014556·014557·014558)으로 상태 폴더와 무관하게 검사

옵션
  --include-done   규칙 1에서 done/ 문서도 검사(기본 off)
  --warn-only      위반을 출력하되 Exit 0 (환경변수 CSSPICKER_VERIFY_DOCS_WARN=1 동일)
  --help, -h       이 도움말 출력
`;

// 금지 패턴(AC-13 엄격 집합). ID 단위 allowlist만 허용한다.
const FORBIDDEN_PATTERNS = [
  { name: 'claim=true', re: /claim\s*=\s*true/i },
  { name: '{ pid, port, token }', re: /\{\s*pid\s*,\s*port\s*,\s*token\s*\}/i },
  { name: 'Authorization: Bearer', re: /authorization:\s*bearer/i },
  { name: 'chrome.permissions.request', re: /chrome\.permissions\.request/i },
];
// ID 단위 allowlist: 상태 폴더(planned→done 등) 이동과 무관하게 동일 적용한다.
// 사유: 120552 메타 문서는 위 패턴을 "검사 대상"으로 인용하므로 검사에서 제외한다.
const FORBIDDEN_ALLOWLIST_IDS = new Set(['INT-20261204-120552']);

const XREF_RE = /(INT-\d{8}-\d{6})[`'"”’)\]]*\s*(D|T|AC)-(\d+)/g;
const LINE_REF_RE = /(spec|plan|intent)\.md:\d+/;
const D_DEF_RE = /^[-*]\s*(?:\*\*)?D-(\d+)/;
// done intent의 [-](수행 대상 없이 종료) 표기도 정의로 인정한다.
const T_DEF_RE = /^[-*]\s*\[[ x-]\]\s*T-(\d+)/;
const AC_DEF_RE = /^[-*]\s*(?:\*\*)?AC-(\d+)/;
const REGISTRY_ENTRY_RE = /`(GET|POST|PUT|PATCH|DELETE)\s+([^`]+)`/g;
const ENDPOINT_REF_RE = /\b(GET|POST|PUT|PATCH|DELETE)\s+`?(\/[^\s`'"),|]+)/g;

function listIntentFolders(status) {
  const absDir = path.join(DOCS_ABS, status);
  if (!existsSync(absDir)) return [];
  return readdirSync(absDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && /^INT-\d{8}-\d{6}-/.test(entry.name))
    .map((entry) => ({
      status,
      id: entry.name.slice(0, 19),
      name: entry.name,
      rel: `${DOCS_REL}/${status}/${entry.name}`,
    }));
}

function allFolders() {
  return ALL_STATUSES.flatMap((status) => listIntentFolders(status));
}

function docRel(folder, name) {
  return `${folder.rel}/${name}`;
}

function readLines(rel) {
  return readFileSync(path.join(ROOT, rel), 'utf8').split(/\r?\n/);
}

function tryLines(rel) {
  return existsSync(path.join(ROOT, rel)) ? readLines(rel) : null;
}

function findLineIndex(lines, re) {
  return lines.findIndex((line) => re.test(line));
}

function definitionNumbers(folder, relName, defRe) {
  const lines = tryLines(docRel(folder, relName));
  const numbers = new Set();
  if (!lines) return numbers;
  for (const line of lines) {
    const match = defRe.exec(line);
    if (match) numbers.add(Number.parseInt(match[1], 10));
  }
  return numbers;
}

export function normalizePath(rawPath) {
  let value = rawPath.split('?')[0].trim();
  value = value.replace(/[.,)]+$/, '');
  return value;
}

export function normalizeEndpoint(method, rawPath) {
  return `${method} ${normalizePath(rawPath)}`;
}

export function extractRegisteredEndpoints(lines) {
  const registered = new Set();
  const start = lines.findIndex((line) => /^####\s*6\.4\.4\b/.test(line));
  if (start < 0) return registered;
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^#{1,4}\s/.test(lines[i])) break;
    REGISTRY_ENTRY_RE.lastIndex = 0;
    let match = REGISTRY_ENTRY_RE.exec(lines[i]);
    while (match) {
      registered.add(normalizeEndpoint(match[1], match[2]));
      match = REGISTRY_ENTRY_RE.exec(lines[i]);
    }
  }
  return registered;
}

export function findEndpointViolations(lines, registered, rel) {
  const found = [];
  lines.forEach((line, index) => {
    ENDPOINT_REF_RE.lastIndex = 0;
    let match = ENDPOINT_REF_RE.exec(line);
    while (match) {
      const key = normalizeEndpoint(match[1], match[2]);
      if (!registered.has(key)) {
        found.push({
          rule: 'endpoint-registry',
          rel,
          line: index + 1,
          detail: `'${key}' 미등재(① §6.4.4)`,
        });
      }
      match = ENDPOINT_REF_RE.exec(line);
    }
  });
  return found;
}

/** 문서 검사 테스트용 — T-n 정의 라인 판정(`[ ]`·`[x]`·`[-]`). */
export function isTaskDefinitionLine(line) {
  return T_DEF_RE.test(line);
}

function main() {
  const WARN_ONLY =
    process.argv.includes('--warn-only') || process.env.CSSPICKER_VERIFY_DOCS_WARN === '1';
  const INCLUDE_DONE = process.argv.includes('--include-done');
  const HELP = process.argv.includes('--help') || process.argv.includes('-h');

  if (HELP) {
    process.stdout.write(HELP_TEXT);
    process.exit(0);
  }

  const violations = [];
  const draftCounts = [];

  function addViolation(rule, rel, line, detail) {
    violations.push({ rule, rel, line, detail });
  }

  const targetFolders = TARGET_STATUSES.flatMap((status) => listIntentFolders(status));
  const folders = allFolders();
  // 규칙 1 전용 스코프: 기본은 planned/active/hold만, --include-done 시 done/ 포함.
  const RULE1_STATUSES = INCLUDE_DONE ? [...TARGET_STATUSES, 'done'] : TARGET_STATUSES;
  const rule1Folders = RULE1_STATUSES.flatMap((status) => listIntentFolders(status));

  // 규칙 1: updated_at 동기화 (대상: planned/active/hold, --include-done 시 done 포함)
  for (const folder of rule1Folders) {
    const intentRel = docRel(folder, 'intent.md');
    const intentLines = tryLines(intentRel);
    if (!intentLines) continue;
    const intentIndex = findLineIndex(intentLines, /^updated_at:\s*\S+/);
    if (intentIndex < 0) continue;
    const intentUpdated = /^updated_at:\s*(\S+)/.exec(intentLines[intentIndex])[1];
    for (const name of ['spec.md', 'plan.md']) {
      const rel = docRel(folder, name);
      const lines = tryLines(rel);
      if (!lines) continue;
      const index = findLineIndex(lines, /^- Intent updated_at:\s*\S+/);
      if (index < 0) {
        addViolation(
          'updated-at-sync',
          rel,
          1,
          `'- Intent updated_at:' 헤더 없음(intent: ${intentUpdated})`,
        );
        continue;
      }
      const value = /^- Intent updated_at:\s*(\S+)/.exec(lines[index])[1];
      if (value !== intentUpdated) {
        addViolation(
          'updated-at-sync',
          rel,
          index + 1,
          `Intent updated_at '${value}' ≠ intent.md '${intentUpdated}'`,
        );
      }
    }
  }

  // 규칙 2: 금지 패턴 (대상: planned/active/hold + ①②③ ID, allowlist ID는 상태 무관 제외)
  for (const folder of folders) {
    const inScope = TARGET_STATUSES.includes(folder.status) || REGISTRY_IDS.includes(folder.id);
    if (!inScope || FORBIDDEN_ALLOWLIST_IDS.has(folder.id)) continue;
    for (const name of ['spec.md', 'plan.md']) {
      const rel = docRel(folder, name);
      const lines = tryLines(rel);
      if (!lines) continue;
      lines.forEach((line, index) => {
        for (const pattern of FORBIDDEN_PATTERNS) {
          if (pattern.re.test(line)) {
            addViolation('forbidden-pattern', rel, index + 1, `'${pattern.name}' 잔존`);
          }
        }
      });
    }
  }

  // 규칙 3: xref 대상 폴더·정의 실존 확인 (대상: planned/active/hold 전체 문서)
  const definitionCache = new Map();
  function definitionsFor(folder, kind) {
    const key = `${folder.rel}:${kind}`;
    if (definitionCache.has(key)) return definitionCache.get(key);
    const numbers =
      kind === 'AC'
        ? definitionNumbers(folder, 'spec.md', AC_DEF_RE)
        : definitionNumbers(folder, 'intent.md', kind === 'T' ? T_DEF_RE : D_DEF_RE);
    definitionCache.set(key, numbers);
    return numbers;
  }

  for (const folder of targetFolders) {
    for (const name of DOC_NAMES) {
      const rel = docRel(folder, name);
      const lines = tryLines(rel);
      if (!lines) continue;
      lines.forEach((line, index) => {
        XREF_RE.lastIndex = 0;
        let match = XREF_RE.exec(line);
        while (match) {
          const [, id, kind, numberText] = match;
          const target = folders.find((item) => item.id === id);
          const lineNo = index + 1;
          if (!target) {
            addViolation(
              'xref-exists',
              rel,
              lineNo,
              `${id} ${kind}-${numberText}: 대상 intent 폴더 없음`,
            );
          } else if (!definitionsFor(target, kind).has(Number.parseInt(numberText, 10))) {
            addViolation(
              'xref-exists',
              rel,
              lineNo,
              `${id} ${kind}-${numberText}: 대상 문서에 정의 없음`,
            );
          }
          match = XREF_RE.exec(line);
        }
      });
    }
  }

  // 규칙 4: 줄번호 참조 금지 (대상: planned/active/hold)
  for (const folder of targetFolders) {
    for (const name of DOC_NAMES) {
      const rel = docRel(folder, name);
      const lines = tryLines(rel);
      if (!lines) continue;
      lines.forEach((line, index) => {
        const match = LINE_REF_RE.exec(line);
        if (match) {
          addViolation(
            'no-line-ref',
            rel,
            index + 1,
            `'${match[0]}' 줄번호 참조 대신 §n·D-n을 사용`,
          );
        }
      });
    }
  }

  // 규칙 5: endpoint-registry (① §6.4.4 표 ↔ ②③ spec/plan)
  const registryFolder = folders.find((item) => item.id === REGISTRY_IDS[0]);
  const registryLines = registryFolder ? tryLines(docRel(registryFolder, 'spec.md')) : null;
  const registered = registryLines ? extractRegisteredEndpoints(registryLines) : new Set();

  if (registered.size > 0) {
    for (const id of REGISTRY_IDS.slice(1)) {
      const folder = folders.find((item) => item.id === id);
      if (!folder) continue;
      for (const name of ['spec.md', 'plan.md']) {
        const rel = docRel(folder, name);
        const lines = tryLines(rel);
        if (!lines) continue;
        for (const violation of findEndpointViolations(lines, registered, rel)) {
          addViolation(violation.rule, violation.rel, violation.line, violation.detail);
        }
      }
    }
  }

  // 규칙 6: draft-count (경고 전용 — 종료 코드 영향 없음)
  let draftTotal = 0;
  for (const folder of targetFolders) {
    for (const name of DOC_NAMES) {
      const rel = docRel(folder, name);
      const text = tryLines(rel) ? readFileSync(path.join(ROOT, rel), 'utf8') : null;
      if (text === null) continue;
      const count = (text.match(/\[초안/g) ?? []).length;
      if (count > 0) draftCounts.push({ rel, count });
      draftTotal += count;
    }
  }

  const counts = { r1: 0, r2: 0, r3: 0, r4: 0, r5: 0 };
  const ruleToKey = {
    'updated-at-sync': 'r1',
    'forbidden-pattern': 'r2',
    'xref-exists': 'r3',
    'no-line-ref': 'r4',
    'endpoint-registry': 'r5',
  };

  const sorted = violations
    .slice()
    .sort((a, b) => (a.rel === b.rel ? a.line - b.line : a.rel.localeCompare(b.rel)));
  for (const violation of sorted) {
    counts[ruleToKey[violation.rule]] += 1;
    process.stdout.write(
      `${violation.rel}:${violation.line} [${violation.rule}] ${violation.detail}\n`,
    );
  }

  for (const draft of draftCounts) {
    process.stdout.write(`draft ${draft.rel}: ${draft.count}\n`);
  }

  if (WARN_ONLY && violations.length > 0) {
    process.stdout.write('verify-docs: warn-only 모드 — 위반을 출력만 하고 Exit 0\n');
  }

  const scopeLabel = INCLUDE_DONE ? 'planned,active,hold,done' : 'planned,active,hold — done 제외';
  process.stdout.write(
    `summary: r1=${counts.r1} r2=${counts.r2} r3=${counts.r3} r4=${counts.r4} r5=${counts.r5} draft=${draftTotal} (scope=${scopeLabel}; 우회: node scripts/verify-docs.mjs --warn-only)\n`,
  );

  process.exit(violations.length > 0 && !WARN_ONLY ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main();
}

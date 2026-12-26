import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  findInnerHtmlViolations,
  findProcessCwdViolations,
  findSyncFsViolations,
  findTokenCompareViolations,
} from './verify-invariants.mjs';

const lines = (...values) => values;

const assertViolation = (violations, expected) => {
  assert.equal(violations.length, expected.count ?? 1);
  const first = violations[0];
  assert.equal(first.rule, expected.rule);
  if (expected.file !== undefined) {
    assert.equal(first.file, expected.file);
  }
  if (expected.line !== undefined) {
    assert.equal(first.line, expected.line);
  }
  assert.equal(typeof first.detail, 'string');
  assert.ok(first.detail.length > 0);
};

describe('verify-invariants 규칙: no-daemon-request-sync-fs', () => {
  it('요청 경로의 동기 fs 호출을 라인과 함께 차단한다 (양성)', () => {
    const violations = findSyncFsViolations(
      'packages/daemon/src/routes/changes.ts',
      lines(
        "import { readFileSync } from 'node:fs';",
        'const body = readFileSync(target, "utf8");',
      ),
    );
    assertViolation(violations, {
      rule: 'no-daemon-request-sync-fs',
      file: 'packages/daemon/src/routes/changes.ts',
      line: 2,
    });
  });

  it('allowlist 5개 부팅·래퍼 파일은 오탐 0건이다 (음성)', () => {
    const allowlist = [
      'packages/daemon/src/fs-deps.ts',
      'packages/daemon/src/token.ts',
      'packages/daemon/src/server.ts',
      'packages/daemon/src/path/wsl-path-bridge.ts',
      'packages/mcp-server/src/server.ts',
    ];
    for (const rel of allowlist) {
      assert.equal(
        findSyncFsViolations(rel, lines("const x = readFileSync('a', 'utf8');")).length,
        0,
        rel,
      );
    }
  });

  it('allowlist 에서 제외된 runtime-file.ts 의 동기 fs 호출을 차단한다 (양성)', () => {
    const violations = findSyncFsViolations(
      'packages/daemon/src/runtime-file.ts',
      lines('fs.writeFileSync(tmp, c);'),
    );
    assertViolation(violations, {
      rule: 'no-daemon-request-sync-fs',
      file: 'packages/daemon/src/runtime-file.ts',
      line: 1,
    });
  });

  it('비동기로 전환한 파일의 동기 fs 재유입을 차단한다 (양성)', () => {
    for (const file of [
      'packages/daemon/src/file-permissions.ts',
      'packages/daemon/src/pair-cli.ts',
      'packages/mcp-server/src/runtime-discovery.ts',
    ]) {
      assertViolation(findSyncFsViolations(file, lines("readFileSync('a', 'utf8');")), {
        rule: 'no-daemon-request-sync-fs',
        file,
        line: 1,
      });
    }
  });

  it('테스트·testing 헬퍼·주석·비데몬 경로는 오탐 0건이다 (음성)', () => {
    assert.equal(
      findSyncFsViolations('packages/daemon/src/path/x.test.ts', lines("readFileSync('a');"))
        .length,
      0,
    );
    assert.equal(
      findSyncFsViolations('packages/daemon/src/testing/project-tree.ts', lines("mkdirSync('a');"))
        .length,
      0,
    );
    assert.equal(
      findSyncFsViolations(
        'packages/mcp-server/src/testing/mcp-test-utils.ts',
        lines("mkdirSync('a');"),
      ).length,
      0,
    );
    assert.equal(
      findSyncFsViolations('packages/shared/src/a.ts', lines("readFileSync('a');")).length,
      0,
    );
    // 한계: 변수 별칭(`const f = fs.readFileSync`)과 멀티라인 개행은 라인 정규식 특성상 미탐이다(R-2).
    assert.equal(
      findSyncFsViolations(
        'packages/daemon/src/routes/changes.ts',
        lines('// readFileSync(x)', '/* readFileSync(x)', ' * readFileSync(x)', ' */'),
      ).length,
      0,
    );
  });

  it('계산 멤버 접근 fs[`readFileSync`] 도 차단한다 (A-2 양성)', () => {
    assertViolation(
      findSyncFsViolations(
        'packages/daemon/src/routes/changes.ts',
        lines("fs['readFileSync'](p);"),
      ),
      { rule: 'no-daemon-request-sync-fs', file: 'packages/daemon/src/routes/changes.ts' },
    );
    assert.equal(
      findSyncFsViolations('packages/daemon/src/routes/changes.ts', lines('fs["mkdirSync"](p);'))
        .length,
      1,
    );
  });

  it('문자열 리터럴 안의 //·/* 는 주석이 아니고, 인라인 주석 뒤 코드는 미탐하지 않는다 (A-1)', () => {
    const rel = 'packages/daemon/src/routes/changes.ts';
    // 문자열 리터럴 내부의 `//`·`/*` 는 주석이 아니지만 fs 호출도 아니므로 0건.
    assert.equal(findSyncFsViolations(rel, lines("const u = 'http://x/y/*z*/';")).length, 0);
    // `//` 뒤 같은 줄 나머지 코드는 주석이다.
    assert.equal(findSyncFsViolations(rel, lines('const a = 1; // readFileSync(x)')).length, 0);
    // 인라인 블록 주석 뒤 같은 줄 코드는 살아 있으므로 탐지한다.
    assertViolation(findSyncFsViolations(rel, lines('/* note */ readFileSync(x);')), {
      rule: 'no-daemon-request-sync-fs',
      file: rel,
      line: 1,
    });
    // 라인 간 블록 주석 상태 유지: 다음 라인에서 닫히면 그 뒤 코드는 탐지한다.
    assertViolation(findSyncFsViolations(rel, lines('/*', '*/ readFileSync(x);')), {
      rule: 'no-daemon-request-sync-fs',
      file: rel,
      line: 2,
    });
  });
});

describe('verify-invariants 규칙: no-process-cwd', () => {
  it('allowlist의 CLI bin.ts는 허용하고 다른 CLI 파일은 차단한다 (INT-20261215-140847)', () => {
    const line = 'const cwd = process.cwd();';
    assert.equal(findProcessCwdViolations('packages/cli/src/bin.ts', lines(line)).length, 0);
    assertViolation(findProcessCwdViolations('packages/cli/src/cli.ts', lines(line)), {
      rule: 'no-process-cwd',
      file: 'packages/cli/src/cli.ts',
      line: 1,
    });
    assert.equal(findProcessCwdViolations('packages/cli/src/cli.test.ts', lines(line)).length, 0);
  });
});

describe('verify-invariants 규칙: no-inner-html', () => {
  it('프로덕션 소스의 innerHTML 계열 사용을 차단한다 (양성)', () => {
    assertViolation(
      findInnerHtmlViolations(
        'packages/embed/components/Overlay.tsx',
        lines('const el = document.createElement("div");', 'el.innerHTML = html;'),
      ),
      { rule: 'no-inner-html', file: 'packages/embed/components/Overlay.tsx', line: 2 },
    );
    assert.equal(
      findInnerHtmlViolations(
        'packages/shared/src/normalize/style-request.ts',
        lines('<div dangerouslySetInnerHTML={{ __html: value }} />'),
      ).length,
      1,
    );
    assert.equal(
      findInnerHtmlViolations(
        'packages/daemon/src/routes/pair.ts',
        lines('node.insertAdjacentHTML("beforeend", html);'),
      ).length,
      1,
    );
  });

  it('테스트·lib/testing·D-04 예외 경로·주석은 오탐 0건이다 (음성)', () => {
    const clean = [
      ['packages/embed/components/Overlay.test.tsx', 'el.innerHTML = html;'],
      ['packages/embed/lib/testing/render.tsx', 'container.innerHTML = "";'],
      ['packages/embed/lib/testing/synthetic-fiber.ts', 'node.outerHTML = "";'],
      ['packages/embed/components/Overlay.tsx', '// el.innerHTML = html;'],
      ['packages/embed/components/Overlay.tsx', ' * .innerHTML 금지'],
    ];
    for (const [rel, line] of clean) {
      assert.equal(findInnerHtmlViolations(rel, lines(line)).length, 0, `${rel}: ${line}`);
    }
  });

  it('일반 경로의 innerHTML 대입은 no-inner-html 위반으로 차단한다 (F-5)', () => {
    const line = 'el.innerHTML = html;';
    assertViolation(findInnerHtmlViolations('packages/embed/lib/overlay/other.ts', lines(line)), {
      rule: 'no-inner-html',
      file: 'packages/embed/lib/overlay/other.ts',
      line: 1,
    });
  });

  it('extension/embed와 cli 소스의 innerHTML도 차단한다 (INT-20261215-140847)', () => {
    const line = 'el.innerHTML = html;';
    assertViolation(findInnerHtmlViolations('packages/embed/embed/main.ts', lines(line)), {
      rule: 'no-inner-html',
      file: 'packages/embed/embed/main.ts',
      line: 1,
    });
    assertViolation(findInnerHtmlViolations('packages/cli/src/proxy.ts', lines(line)), {
      rule: 'no-inner-html',
      file: 'packages/cli/src/proxy.ts',
      line: 1,
    });
  });

  it('문자열 내부 //·/* 는 주석이 아니고, 인라인 주석 뒤 코드는 미탐하지 않는다 (A-1)', () => {
    const rel = 'packages/embed/components/Overlay.tsx';
    // 검증 예 5건 — 문자열/JSX 주석 오탐 0, 블록 주석 뒤 같은 줄 코드 1건.
    const cases = [
      ['const a = 1; // el.innerHTML = x', 0],
      ['const a = 1; /* el.innerHTML */', 0],
      ['{/* el.innerHTML */}', 0],
      ['/* note */ el.innerHTML = html;', 1],
      ['*/ el.innerHTML = html;', 1],
    ];
    for (const [line, expected] of cases) {
      assert.equal(findInnerHtmlViolations(rel, lines(line)).length, expected, line);
    }
    const continued = findInnerHtmlViolations(rel, lines('/*', '*/ el.innerHTML = html;'));
    assertViolation(continued, { rule: 'no-inner-html', file: rel, line: 2 });
    // 문자열 리터럴 안의 `//` 는 주석 시작이 아니다 — 같은 줄 뒤 코드를 삼키지 않는다.
    assert.equal(
      findInnerHtmlViolations(rel, lines("const u = 'http://x'; el.innerHTML = html;")).length,
      1,
    );
    // 이스케이프된 따옴표(`\'`)는 문자열을 종료시키지 않는다 — 뒤 코드 탐지가 유지된다.
    assert.equal(
      findInnerHtmlViolations(rel, lines("const s = 'a\\'b'; el.innerHTML = html;")).length,
      1,
    );
  });

  it('대괄호 표기 el[`innerHTML`] 도 차단한다 (A-2 양성)', () => {
    assertViolation(
      findInnerHtmlViolations(
        'packages/embed/components/Overlay.tsx',
        lines("el['innerHTML'] = html;"),
      ),
      { rule: 'no-inner-html', file: 'packages/embed/components/Overlay.tsx', line: 1 },
    );
    assert.equal(
      findInnerHtmlViolations(
        'packages/embed/components/Overlay.tsx',
        lines('el["outerHTML"] = html;'),
      ).length,
      1,
    );
  });
});

describe('verify-invariants 규칙: require-timing-safe-token-compare', () => {
  it('토큰/코드 직접 비교를 차단한다 (양성)', () => {
    assertViolation(
      findTokenCompareViolations(
        'packages/daemon/src/pair-code.ts',
        lines('if (active === null) {', '  if (active.code !== code) {'),
      ),
      {
        rule: 'require-timing-safe-token-compare',
        file: 'packages/daemon/src/pair-code.ts',
        line: 2,
      },
    );
    assert.equal(
      findTokenCompareViolations(
        'packages/daemon/src/security.ts',
        lines('if (config.token === provided) {'),
      ).length,
      1,
    );
    assert.equal(
      findTokenCompareViolations(
        'packages/mcp-server/src/client.ts',
        lines('if (options.pairingCode !== expected) {'),
      ).length,
      1,
    );
  });

  it('존재 체크·길이 비교·timingSafeEqual·tokensEqual·테스트·주석은 오탐 0건이다 (음성)', () => {
    const clean = [
      ['packages/daemon/src/pair-code.ts', 'if (active === null) {'],
      ['packages/daemon/src/pair-code.ts', 'if (code.length === 0) {'],
      ['packages/daemon/src/security.ts', 'if (token === null) {'],
      ['packages/daemon/src/security.ts', 'if (token === "") {'],
      ['packages/daemon/src/security.ts', "if (token === '') {"],
      ['packages/daemon/src/security.ts', 'if (token === undefined) {'],
      ['packages/daemon/src/security.ts', 'if (typeof token !== "string") {'],
      ['packages/daemon/src/security.ts', 'if (!tokensEqual(options.token, credentials.token)) {'],
      ['packages/daemon/src/token.ts', 'if (!timingSafeEqual(a, b)) {'],
      [
        'packages/daemon/src/change-store.ts',
        'if (entry.claimToken !== undefined && tokensEqual(x, y)) {',
      ],
      ['packages/daemon/src/routes/pair.ts', 'if (error.code === "EPERM") {'],
      [
        'packages/daemon/src/pipeline/change-pipeline.ts',
        'if (!warnings.some((existing) => existing.code === warning.code)) {',
      ],
      ['packages/daemon/src/pair-code.ts', '// if (active.code !== code) {'],
      ['packages/daemon/src/pair-code.test.ts', 'expect(store.consume(code)).toBe(false);'],
      ['packages/daemon/src/testing/mock-exec-file.ts', 'if (code === "ETIMEDOUT") {'],
    ];
    for (const [rel, line] of clean) {
      assert.equal(findTokenCompareViolations(rel, lines(line)).length, 0, `${rel}: ${line}`);
    }
  });

  it('비밀값이 아닌 부분 문자열(tokenizer·secretary)은 오탐하지 않는다 (A-3 음성)', () => {
    const rel = 'packages/daemon/src/routes/changes.ts';
    const clean = [
      'if (tokenizer === other) {',
      'if (secretary !== value) {',
      'if (counts.tokenCount === limit) {',
      'if (tokensEqual(a, b)) {',
      'if (token === null) {',
      'if (error.code === "EPERM") {',
      'if (!warnings.some((existing) => existing.code === warning.code)) {',
    ];
    for (const line of clean) {
      assert.equal(findTokenCompareViolations(rel, lines(line)).length, 0, line);
    }
  });

  it('CamelCase 접미 토큰 식별자는 계속 차단한다 (A-3 양성)', () => {
    const rel = 'packages/daemon/src/routes/changes.ts';
    for (const line of [
      'if (claimToken !== provided) {',
      'if (accessToken === expected) {',
      'if (pairingCode !== input) {',
      'if (clientSecret === provided) {',
    ]) {
      assert.equal(findTokenCompareViolations(rel, lines(line)).length, 1, line);
    }
  });

  it('같은 라인의 tokensEqual 문자열이 직접 비교 면제로 오용되지 않는다 (FR-5/AC-5)', () => {
    const rel = 'packages/daemon/src/security.ts';
    // tokensEqual 호출과 같은 라인에 있어도 직접 비교는 여전히 차단한다.
    assertViolation(
      findTokenCompareViolations(rel, lines('if (tokensEqual(a, b) && token === other) {')),
      { rule: 'require-timing-safe-token-compare', file: rel, line: 1 },
    );
    // 문자열 리터럴 안의 `tokensEqual(` 도 면제 근거가 되지 않는다.
    assertViolation(
      findTokenCompareViolations(rel, lines('const s = "tokensEqual("; if (token === other) {')),
      { rule: 'require-timing-safe-token-compare', file: rel, line: 1 },
    );
    // tokensEqual 호출 자체는 `===`/`!==` 가 없으므로 자연히 통과한다(음성).
    assert.equal(
      findTokenCompareViolations(
        'packages/daemon/src/pair-code.ts',
        lines('tokensEqual(active.code, code)'),
      ).length,
      0,
    );
    // 존재 체크 음성은 그대로 유지된다.
    assert.equal(findTokenCompareViolations(rel, lines('if (token === null) {')).length, 0);
  });
});

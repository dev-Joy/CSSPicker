import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  buildWindowsCommandLine,
  computeNextVersion,
  parseReleaseArgs,
  resolveSpawnSpec,
  runRelease,
  validateSemver,
} from './release.mjs';

const ROOT = '/repo';

const toKey = (command, args) => `${command} ${args.join(' ')}`;

const createHarness = (options = {}) => {
  const files = new Map(
    Object.entries({
      'package.json': `${JSON.stringify({ name: 'csspicker-monorepo', version: '0.1.185', private: true }, null, 2)}\n`,
      VERSION: '0.1.185\n',
      'packages/cli/package.json': `${JSON.stringify({ name: 'csspicker', version: '0.1.185' }, null, 2)}\n`,
      'CHANGELOG.md':
        '# Changelog\n\n이 파일은 Keep a Changelog 형식을 따릅니다.\n\n## [0.1.185] - 2026-12-16\n\n### Fixed\n\n- old entry\n',
      ...options.files,
    }),
  );
  for (const rel of options.omitFiles ?? []) {
    files.delete(rel);
  }
  const calls = [];
  const events = [];
  const writes = [];
  const stdout = [];
  const stderr = [];
  const handlers = options.handlers ?? {};
  const gitStatus = options.gitStatus ?? '';
  const branch = options.branch === undefined ? 'main' : options.branch;
  const tags = options.tags ?? [];
  const hooks = options.hooks ?? {};

  const exec = async (command, args, execOptions = {}) => {
    const key = toKey(command, args);
    calls.push({ command, args, key, cwd: execOptions.cwd });
    events.push({ type: 'call', key });
    if (Object.hasOwn(handlers, key)) {
      const handler = handlers[key];
      return typeof handler === 'function' ? handler() : handler;
    }
    if (command === 'git' && args[0] === 'rev-parse' && args[1] === '--is-inside-work-tree') {
      return { code: 0, stdout: 'true\n', stderr: '' };
    }
    if (command === 'git' && args[0] === 'status' && args[1] === '--porcelain') {
      return { code: 0, stdout: gitStatus, stderr: '' };
    }
    if (command === 'git' && args[0] === 'symbolic-ref') {
      if (branch === null) {
        return { code: 128, stdout: '', stderr: 'fatal: ref HEAD is not a symbolic ref\n' };
      }
      return { code: 0, stdout: `${branch}\n`, stderr: '' };
    }
    if (command === 'git' && args[0] === 'tag' && args[1] === '--list') {
      return { code: 0, stdout: tags.length ? `${tags.join('\n')}\n` : '', stderr: '' };
    }
    return { code: 0, stdout: '', stderr: '' };
  };

  const deps = {
    exec,
    readFile: async (filePath) => {
      const rel = path.relative(ROOT, filePath).split(path.sep).join('/');
      if (!files.has(rel)) {
        const error = new Error(`ENOENT: no such file, open '${filePath}'`);
        error.code = 'ENOENT';
        throw error;
      }
      return files.get(rel);
    },
    writeFile: async (filePath, content) => {
      if (hooks.writeFile) await hooks.writeFile(filePath, content);
      const rel = path.relative(ROOT, filePath).split(path.sep).join('/');
      writes.push({ rel, content });
      events.push({ type: 'write', rel });
      files.set(rel, content);
    },
    rootDir: ROOT,
    now: () => new Date(2026, 11, 16, 12, 0, 0),
    stdout: (line) => stdout.push(line),
    stderr: (line) => stderr.push(line),
  };

  const calledKeys = () => calls.map((call) => call.key);
  return { deps, calls, events, writes, stdout, stderr, files, calledKeys };
};

describe('release 인자 파싱·semver 검증', () => {
  it('validateSemver는 X.Y.Z만 허용한다', () => {
    assert.equal(validateSemver('0.1.185'), true);
    assert.equal(validateSemver('10.0.0'), true);
    assert.equal(validateSemver('v0.1.185'), false);
    assert.equal(validateSemver('0.1'), false);
    assert.equal(validateSemver('0.1.185-beta.1'), false);
    assert.equal(validateSemver(''), false);
    assert.equal(validateSemver(null), false);
  });

  it('parseReleaseArgs는 patch|minor|major와 X.Y.Z, --dry-run을 파싱한다', () => {
    assert.deepEqual(parseReleaseArgs(['patch']), { target: 'patch', dryRun: false });
    assert.deepEqual(parseReleaseArgs(['minor', '--dry-run']), { target: 'minor', dryRun: true });
    assert.deepEqual(parseReleaseArgs(['--dry-run', 'major']), { target: 'major', dryRun: true });
    assert.deepEqual(parseReleaseArgs(['0.2.0']), {
      target: 'explicit',
      version: '0.2.0',
      dryRun: false,
    });
  });

  it('parseReleaseArgs는 누락·복수·잘못된 값·v prefix·prerelease·미지 옵션을 거부한다', () => {
    const invalidCases = [
      [],
      ['patch', 'minor'],
      ['bogus'],
      ['v0.2.0'],
      ['0.2.0-beta.1'],
      ['1.2'],
      ['1.2.3.4'],
      ['patch', '--unknown'],
      ['--dry-run'],
    ];
    for (const argv of invalidCases) {
      assert.throws(() => parseReleaseArgs(argv), `거부되어야 함: ${JSON.stringify(argv)}`);
    }
  });

  it('computeNextVersion은 patch/minor/major/explicit을 계산한다', () => {
    assert.equal(computeNextVersion('0.1.185', 'patch'), '0.1.186');
    assert.equal(computeNextVersion('0.1.185', 'minor'), '0.2.0');
    assert.equal(computeNextVersion('0.1.185', 'major'), '1.0.0');
    assert.equal(computeNextVersion('0.1.185', 'explicit', '0.2.0'), '0.2.0');
    assert.equal(computeNextVersion('0.1.185', 'explicit', '1.0.0'), '1.0.0');
  });

  it('computeNextVersion은 현재 이하·동일 explicit과 잘못된 값을 거부한다', () => {
    assert.throws(() => computeNextVersion('0.1.185', 'explicit', '0.1.185'));
    assert.throws(() => computeNextVersion('0.1.185', 'explicit', '0.1.184'));
    assert.throws(() => computeNextVersion('0.1.185', 'explicit', 'v0.2.0'));
    assert.throws(() => computeNextVersion('0.1.185', 'explicit', '0.2.0-beta.1'));
    assert.throws(() => computeNextVersion('0.1.185', 'bogus'));
    assert.throws(() => computeNextVersion('bad', 'patch'));
  });
});

describe('runRelease 인자 오류 (exit 2)', () => {
  it('인자가 없거나 잘못되면 usage를 stderr에 출력하고 exit 2, 아무 단계도 실행하지 않는다', async () => {
    for (const argv of [[], ['bogus'], ['patch', 'minor'], ['v0.1.186'], ['0.2.0-rc.1']]) {
      const harness = createHarness();
      const code = await runRelease(argv, harness.deps);
      assert.equal(code, 2, JSON.stringify(argv));
      assert.equal(harness.calls.length, 0);
      assert.equal(harness.writes.length, 0);
      assert.match(
        harness.stderr.join('\n'),
        /Usage: pnpm release <patch\|minor\|major\|X\.Y\.Z> \[--dry-run\]/,
      );
    }
  });

  it('명시 버전이 현재 이하이면 usage와 exit 2로 중단한다', async () => {
    for (const explicit of ['0.1.185', '0.1.100']) {
      const harness = createHarness();
      const code = await runRelease([explicit], harness.deps);
      assert.equal(code, 2);
      assert.equal(harness.writes.length, 0);
      assert.match(harness.stderr.join('\n'), /Usage: pnpm release/);
      assert.equal(
        harness.calledKeys().some((key) => key.startsWith('pnpm ')),
        false,
      );
    }
  });
});

describe('runRelease 전제 검사', () => {
  it('dirty worktree면 exit 1로 중단하고 검증·파일 변경을 수행하지 않는다', async () => {
    const harness = createHarness({ gitStatus: ' M package.json\n' });
    const code = await runRelease(['patch'], harness.deps);
    assert.equal(code, 1);
    assert.equal(harness.writes.length, 0);
    assert.equal(
      harness.calledKeys().some((key) => key.startsWith('pnpm ')),
      false,
    );
    assert.equal(
      harness.calledKeys().some((key) => key.startsWith('git add')),
      false,
    );
    const err = harness.stderr.join('\n');
    assert.match(err, /working tree is not clean/);
    assert.match(err, /FAILED at stage: preflight/);
  });

  it('분리 HEAD면 exit 1로 거부한다', async () => {
    const harness = createHarness({ branch: null });
    const code = await runRelease(['patch'], harness.deps);
    assert.equal(code, 1);
    assert.equal(harness.writes.length, 0);
    assert.equal(
      harness.calledKeys().some((key) => key.startsWith('pnpm ')),
      false,
    );
    assert.match(harness.stderr.join('\n'), /detached HEAD|FAILED at stage: preflight/);
  });

  it('main/master가 아닌 브랜치는 경고 1줄 후 진행한다', async () => {
    const harness = createHarness({ branch: 'feature/release' });
    const code = await runRelease(['patch', '--dry-run'], harness.deps);
    assert.equal(code, 0);
    const warnings = harness.stderr.filter((line) =>
      line.includes('current branch "feature/release"'),
    );
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /not main\/master/);
  });

  it('기존 태그(v<next> 또는 <next>)가 있으면 exit 1로 거부한다', async () => {
    for (const tags of [['v0.1.186'], ['0.1.186']]) {
      const harness = createHarness({ tags });
      const code = await runRelease(['patch'], harness.deps);
      assert.equal(code, 1);
      assert.equal(harness.writes.length, 0);
      assert.match(harness.stderr.join('\n'), /tag v0\.1\.186 already exists/);
      assert.equal(
        harness.calledKeys().some((key) => key.startsWith('pnpm ')),
        false,
      );
    }
  });

  it('버전 불일치를 감지하면 경고하고 루트 package.json 기준으로 계산해 3자 동기화한다', async () => {
    const harness = createHarness({
      files: {
        'packages/cli/package.json': `${JSON.stringify({ name: 'csspicker', version: '0.1.0' }, null, 2)}\n`,
      },
    });
    const code = await runRelease(['patch'], harness.deps);
    assert.equal(code, 0);
    assert.match(harness.stderr.join('\n'), /version mismatch/);
    const written = Object.fromEntries(harness.writes.map((entry) => [entry.rel, entry.content]));
    assert.equal(JSON.parse(written['package.json']).version, '0.1.186');
    assert.equal(JSON.parse(written['packages/cli/package.json']).version, '0.1.186');
    assert.equal(written.VERSION, '0.1.186\n');
  });
});

describe('runRelease dry-run', () => {
  it('검증 순서를 지키고 파일·git commit/tag·npm publish를 변경하지 않으며 예정 내역만 출력한다', async () => {
    const harness = createHarness();
    const code = await runRelease(['patch', '--dry-run'], harness.deps);
    assert.equal(code, 0);
    assert.equal(harness.writes.length, 0);
    assert.equal(
      harness.events.some((event) => event.type === 'write'),
      false,
    );
    const verifyKeys = harness
      .calledKeys()
      .filter((key) => ['pnpm lint', 'pnpm typecheck', 'pnpm test', 'pnpm build'].includes(key));
    assert.deepEqual(verifyKeys, ['pnpm lint', 'pnpm typecheck', 'pnpm test']);
    assert.equal(harness.calledKeys().includes('pnpm build'), false);
    const keys = harness.calledKeys();
    assert.equal(
      keys.some((key) => key.startsWith('git add')),
      false,
    );
    assert.equal(
      keys.some((key) => key.startsWith('git commit')),
      false,
    );
    assert.equal(
      keys.some((key) => key === 'git tag v0.1.186'),
      false,
    );
    assert.equal(
      keys.some((key) => key.startsWith('npm publish')),
      false,
    );
    assert.equal(
      keys.some((key) => key.startsWith('git push')),
      false,
    );

    const out = harness.stdout.join('\n');
    assert.match(out, /current version: 0\.1\.185/);
    assert.match(out, /next version: 0\.1\.186/);
    assert.match(
      out,
      /planned file updates: package\.json, VERSION, packages\/cli\/package\.json, CHANGELOG\.md/,
    );
    assert.match(out, /planned build: pnpm build \(after version updates\)/);
    assert.match(out, /planned git commit: chore\(release\): v0\.1\.186/);
    assert.match(out, /planned git tag: v0\.1\.186/);
    assert.match(out, /planned npm publish: csspicker@0\.1\.186/);
  });

  it('검증 실패 시 dry-run도 exit 1로 중단한다', async () => {
    const harness = createHarness({
      handlers: {
        'pnpm lint': { code: 1, stdout: '', stderr: 'lint failed\n' },
      },
    });
    const code = await runRelease(['patch', '--dry-run'], harness.deps);
    assert.equal(code, 1);
    assert.equal(harness.writes.length, 0);
    assert.match(harness.stderr.join('\n'), /FAILED at stage: verify \(exit 1\)/);
  });
});

describe('runRelease 전체 파이프라인', () => {
  it('검증 → 버전/CHANGELOG 갱신 → commit → tag → npm publish 순서로 실행하고 git push는 호출하지 않는다', async () => {
    const harness = createHarness();
    const code = await runRelease(['patch'], harness.deps);
    assert.equal(code, 0);

    const keys = harness.calledKeys();
    const expectedSequence = [
      'pnpm lint',
      'pnpm typecheck',
      'pnpm test',
      'pnpm build',
      'git add package.json VERSION packages/cli/package.json CHANGELOG.md',
      'git commit -m chore(release): v0.1.186',
      'git tag v0.1.186',
      'npm publish --access public',
    ];
    const idx = expectedSequence.map((key) => keys.indexOf(key));
    for (const [i, position] of idx.entries()) {
      assert.notEqual(position, -1, `호출 누락: ${expectedSequence[i]}`);
    }
    assert.deepEqual(
      [...idx].sort((a, b) => a - b),
      idx,
    );
    assert.equal(keys.includes('git push'), false);
    assert.equal(
      keys.some((key) => key.startsWith('git push ')),
      false,
    );

    const publishCall = harness.calls.find((call) => call.key === 'npm publish --access public');
    assert.equal(publishCall.cwd, path.join(ROOT, 'packages/cli'));

    const written = Object.fromEntries(harness.writes.map((entry) => [entry.rel, entry.content]));
    assert.equal(JSON.parse(written['package.json']).version, '0.1.186');
    assert.equal(JSON.parse(written['package.json']).private, true);
    assert.equal(written.VERSION, '0.1.186\n');
    assert.equal(JSON.parse(written['packages/cli/package.json']).version, '0.1.186');

    const changelog = written['CHANGELOG.md'];
    const newEntry = '## [0.1.186] - 2026-12-16\n\n### Changed\n\n- Release v0.1.186\n\n';
    assert.ok(changelog.includes(newEntry));
    assert.ok(changelog.indexOf(newEntry) < changelog.indexOf('## [0.1.185]'));
    assert.ok(changelog.startsWith('# Changelog\n\n'));
  });

  it('CHANGELOG.md가 없으면 새로 생성한다', async () => {
    const harness = createHarness({ omitFiles: ['CHANGELOG.md'] });
    const code = await runRelease(['minor'], harness.deps);
    assert.equal(code, 0);
    const written = Object.fromEntries(harness.writes.map((entry) => [entry.rel, entry.content]));
    assert.equal(written.VERSION, '0.2.0\n');
    assert.match(
      written['CHANGELOG.md'],
      /^# Changelog\n\n## \[0\.2\.0\] - 2026-12-16\n\n### Changed\n\n- Release v0\.2\.0\n/,
    );
  });

  it('explicit 버전으로 릴리스한다', async () => {
    const harness = createHarness();
    const code = await runRelease(['0.3.0'], harness.deps);
    assert.equal(code, 0);
    assert.ok(harness.calledKeys().includes('git tag v0.3.0'));
    assert.ok(harness.calledKeys().includes('git commit -m chore(release): v0.3.0'));
    assert.equal(
      harness.stdout.some((line) => line.includes('csspicker@0.3.0')),
      true,
    );
  });

  it('버전 4파일 갱신 후 pnpm build 를 실행해 새 버전 번들이 빌드된다', async () => {
    let observedVersion = null;
    let observedCliVersion = null;
    let observedVersionFile = null;
    const harness = createHarness({
      handlers: {
        'pnpm build': () => {
          observedVersion = JSON.parse(harness.files.get('package.json')).version;
          observedCliVersion = JSON.parse(harness.files.get('packages/cli/package.json')).version;
          observedVersionFile = harness.files.get('VERSION').trim();
          return { code: 0, stdout: '[csspicker:build] mcp.js: 123 bytes\n', stderr: '' };
        },
      },
    });
    const code = await runRelease(['patch'], harness.deps);
    assert.equal(code, 0);
    assert.equal(observedVersion, '0.1.186');
    assert.equal(observedCliVersion, '0.1.186');
    assert.equal(observedVersionFile, '0.1.186');

    const lastWriteIndex = Math.max(
      ...harness.events.map((event, index) =>
        event.type === 'write' &&
        ['package.json', 'VERSION', 'packages/cli/package.json', 'CHANGELOG.md'].includes(event.rel)
          ? index
          : -1,
      ),
    );
    const buildIndex = harness.events.findIndex(
      (event) => event.type === 'call' && event.key === 'pnpm build',
    );
    const gitAddIndex = harness.events.findIndex(
      (event) => event.type === 'call' && event.key.startsWith('git add '),
    );
    assert.ok(lastWriteIndex >= 0);
    assert.ok(buildIndex > lastWriteIndex, 'pnpm build must run after version file updates');
    assert.ok(gitAddIndex > buildIndex, 'git add must run after pnpm build');
  });
});

describe('runRelease 단계 실패 시 즉시 중단', () => {
  it('검증 실패 시 파일 변경·commit·tag·publish를 수행하지 않는다', async () => {
    const harness = createHarness({
      handlers: {
        'pnpm test': { code: 1, stdout: '', stderr: 'test failed\n' },
      },
    });
    const code = await runRelease(['patch'], harness.deps);
    assert.equal(code, 1);
    const keys = harness.calledKeys();
    assert.ok(keys.includes('pnpm test'));
    assert.equal(keys.includes('pnpm build'), false);
    assert.equal(harness.writes.length, 0);
    assert.equal(
      keys.some((key) => key.startsWith('git add')),
      false,
    );
    assert.equal(
      keys.some((key) => key.startsWith('git commit')),
      false,
    );
    assert.equal(
      keys.some((key) => key.startsWith('npm publish')),
      false,
    );
    const err = harness.stderr.join('\n');
    assert.match(err, /FAILED at stage: verify \(exit 1\) — no automatic rollback/);
  });

  it('버전 파일 갱신 실패 시 commit·tag·publish를 호출하지 않는다', async () => {
    const harness = createHarness({
      hooks: {
        writeFile: async () => {
          const error = new Error('disk full');
          throw error;
        },
      },
    });
    const code = await runRelease(['patch'], harness.deps);
    assert.equal(code, 1);
    const keys = harness.calledKeys();
    assert.equal(
      keys.some((key) => key.startsWith('git add')),
      false,
    );
    assert.equal(
      keys.some((key) => key.startsWith('git commit')),
      false,
    );
    assert.equal(
      keys.some((key) => key.startsWith('npm publish')),
      false,
    );
    assert.match(harness.stderr.join('\n'), /FAILED at stage: versions \(exit 1\)/);
  });

  it('pnpm build 실패 시 git add/commit/tag·npm publish를 호출하지 않는다', async () => {
    const harness = createHarness({
      handlers: {
        'pnpm build': { code: 1, stdout: '', stderr: 'build failed\n' },
      },
    });
    const code = await runRelease(['patch'], harness.deps);
    assert.equal(code, 1);
    const keys = harness.calledKeys();
    assert.ok(keys.includes('pnpm build'));
    assert.equal(
      keys.some((key) => key.startsWith('git add')),
      false,
    );
    assert.equal(
      keys.some((key) => key.startsWith('git commit')),
      false,
    );
    assert.equal(keys.includes('git tag v0.1.186'), false);
    assert.equal(
      keys.some((key) => key.startsWith('npm publish')),
      false,
    );
    assert.equal(
      keys.some((key) => key.startsWith('git push')),
      false,
    );
    assert.equal(harness.writes.length, 4);
    const err = harness.stderr.join('\n');
    assert.match(err, /build failed/);
    assert.match(err, /FAILED at stage: build \(exit 1\) — no automatic rollback/);
  });

  it('git commit 실패(hook 등) 시 tag·publish를 호출하지 않는다', async () => {
    const harness = createHarness({
      handlers: {
        'git commit -m chore(release): v0.1.186': {
          code: 1,
          stdout: '',
          stderr: 'husky hook failed\n',
        },
      },
    });
    const code = await runRelease(['patch'], harness.deps);
    assert.equal(code, 1);
    const keys = harness.calledKeys();
    assert.ok(keys.includes('git add package.json VERSION packages/cli/package.json CHANGELOG.md'));
    assert.equal(keys.includes('git tag v0.1.186'), false);
    assert.equal(
      keys.some((key) => key.startsWith('npm publish')),
      false,
    );
    assert.equal(
      keys.some((key) => key.startsWith('git push')),
      false,
    );
    assert.equal(harness.writes.length, 4);
    assert.match(harness.stderr.join('\n'), /FAILED at stage: git \(exit 1\)/);
  });

  it('git tag 실패 시 npm publish를 호출하지 않는다', async () => {
    const harness = createHarness({
      handlers: {
        'git tag v0.1.186': { code: 1, stdout: '', stderr: 'tag exists\n' },
      },
    });
    const code = await runRelease(['patch'], harness.deps);
    assert.equal(code, 1);
    const keys = harness.calledKeys();
    assert.equal(
      keys.some((key) => key.startsWith('npm publish')),
      false,
    );
    assert.equal(
      keys.some((key) => key.startsWith('git push')),
      false,
    );
    assert.match(harness.stderr.join('\n'), /FAILED at stage: git \(exit 1\)/);
  });

  it('npm publish 실패 시 ENEEDAUTH 원문을 안내하고 자동 롤백 없이 종료한다', async () => {
    const harness = createHarness({
      handlers: {
        'npm publish --access public': {
          code: 1,
          stdout: '',
          stderr:
            'npm error code ENEEDAUTH\nnpm error need auth This command requires you to be logged in.\n',
        },
      },
    });
    const code = await runRelease(['patch'], harness.deps);
    assert.equal(code, 1);
    const keys = harness.calledKeys();
    assert.ok(keys.includes('git commit -m chore(release): v0.1.186'));
    assert.ok(keys.includes('git tag v0.1.186'));
    assert.equal(
      keys.some((key) => key.startsWith('git push')),
      false,
    );
    assert.equal(keys.includes('git reset'), false);
    assert.equal(keys.includes('git tag -d v0.1.186'), false);
    const err = harness.stderr.join('\n');
    assert.match(err, /ENEEDAUTH/);
    assert.match(
      err,
      /FAILED at stage: publish \(exit 1\) — no automatic rollback; local changes\/commit\/tag may remain\./,
    );
  });
});

describe('크로스 플랫폼 spawn 인자 조립', () => {
  it('POSIX 에서는 shell:false 로 원본 명령·인자를 그대로 전달한다', () => {
    const spec = resolveSpawnSpec('git', ['commit', '-m', 'chore(release): v0.1.186'], {
      platform: 'darwin',
    });
    assert.equal(spec.command, 'git');
    assert.deepEqual(spec.args, ['commit', '-m', 'chore(release): v0.1.186']);
    assert.deepEqual(spec.spawnOptions, { shell: false });
  });

  it('win32 git commit 메시지를 cmd.exe /s /c 단일 인자로 quote/escape 한다', () => {
    const spec = resolveSpawnSpec('git', ['commit', '-m', 'chore(release): v0.1.186'], {
      platform: 'win32',
      comspec: 'cmd.exe',
    });
    assert.equal(spec.command, 'cmd.exe');
    assert.deepEqual(spec.args.slice(0, 5), ['/d', '/e:on', '/v:off', '/s', '/c']);
    assert.equal(spec.args[5], '""git" ^"commit^" ^"-m^" ^"chore^(release^):^ v0.1.186^""');
    assert.deepEqual(spec.spawnOptions, { shell: false, windowsVerbatimArguments: true });
  });

  it('win32 batch(pnpm) 인자는 공백을 보존하고 % 확장·줄바꿈을 차단한다', () => {
    const spec = resolveSpawnSpec('pnpm', ['run', 'build', 'a b', '%PATH%'], {
      platform: 'win32',
      comspec: 'C:\\Windows\\System32\\cmd.exe',
    });
    assert.equal(spec.command, 'C:\\Windows\\System32\\cmd.exe');
    assert.deepEqual(spec.args.slice(0, 5), ['/d', '/e:on', '/v:off', '/s', '/c']);
    assert.equal(spec.args[5], '""pnpm" "run" "build" "a b" "%%cd:~,%PATH%%cd:~,%""');
    assert.equal(spec.spawnOptions.shell, false);
    assert.equal(spec.spawnOptions.windowsVerbatimArguments, true);
    assert.throws(() => buildWindowsCommandLine('git', ['commit', '-m', 'a\nb']), /줄바꿈/);
  });
});

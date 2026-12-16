#!/usr/bin/env node
// T-07 — 루트 `pnpm release <patch|minor|major|X.Y.Z> [--dry-run]` 원커맨드 릴리스.
// 순서: 전제 검사 → 검증(lint/typecheck/test) → 버전·CHANGELOG 갱신 → build
//      → 로컬 git commit + tag(v<version>) → npm publish(packages/cli).
// --dry-run 은 검증(lint/typecheck/test)만 실행하고 어떤 파일도 변경하지 않는다.
// git push·자동 롤백 없음. 단계 실패 시 해당 단계에서 즉시 중단한다.
import { spawn } from 'node:child_process';
import { readFile as fsReadFile, writeFile as fsWriteFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const RELEASE_USAGE = 'Usage: pnpm release <patch|minor|major|X.Y.Z> [--dry-run]';

const SEMVER_RE = /^\d+\.\d+\.\d+$/;
const TARGETS = new Set(['patch', 'minor', 'major']);

export const validateSemver = (value) => typeof value === 'string' && SEMVER_RE.test(value);

const parseSemver = (value) => value.split('.').map(Number);

const compareSemver = (a, b) => {
  const [aMajor, aMinor, aPatch] = parseSemver(a);
  const [bMajor, bMinor, bPatch] = parseSemver(b);
  if (aMajor !== bMajor) return aMajor - bMajor;
  if (aMinor !== bMinor) return aMinor - bMinor;
  return aPatch - bPatch;
};

export const parseReleaseArgs = (argv) => {
  if (!Array.isArray(argv)) {
    throw new Error('Arguments must be an array.');
  }
  let dryRun = false;
  const positionals = [];
  for (const arg of argv) {
    if (arg === '--dry-run') {
      dryRun = true;
      continue;
    }
    if (typeof arg === 'string' && arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}`);
    }
    positionals.push(arg);
  }
  if (positionals.length === 0) {
    throw new Error('Missing release target.');
  }
  if (positionals.length > 1) {
    throw new Error(`Expected exactly one release target, got ${positionals.length}.`);
  }
  const value = positionals[0];
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error('Release target must be patch, minor, major, or X.Y.Z.');
  }
  if (TARGETS.has(value)) {
    return { target: value, dryRun };
  }
  if (value.startsWith('v') || value.startsWith('V')) {
    throw new Error(`Do not use a "v" prefix: ${value}`);
  }
  if (validateSemver(value)) {
    return { target: 'explicit', version: value, dryRun };
  }
  if (/^\d+\.\d+\.\d+-/.test(value)) {
    throw new Error(`Prerelease versions are not supported: ${value}`);
  }
  throw new Error(`Invalid release target: ${value}`);
};

export const computeNextVersion = (current, target, explicitVersion) => {
  if (!validateSemver(current)) {
    throw new Error(`Invalid current version: ${current}`);
  }
  if (target === 'patch' || target === 'minor' || target === 'major') {
    const [major, minor, patch] = parseSemver(current);
    if (target === 'patch') return `${major}.${minor}.${patch + 1}`;
    if (target === 'minor') return `${major}.${minor + 1}.0`;
    return `${major + 1}.0.0`;
  }
  if (target === 'explicit') {
    if (!validateSemver(explicitVersion)) {
      throw new Error(`Invalid explicit version: ${explicitVersion}`);
    }
    if (compareSemver(explicitVersion, current) <= 0) {
      throw new Error(
        `Explicit version ${explicitVersion} must be greater than current version ${current}.`,
      );
    }
    return explicitVersion;
  }
  throw new Error(`Invalid release target: ${target}`);
};

const formatLocalDate = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const buildChangelogEntry = (nextVersion, now) =>
  `## [${nextVersion}] - ${formatLocalDate(now)}\n\n### Changed\n\n- Release v${nextVersion}\n\n`;

const updateChangelog = (existing, nextVersion, now) => {
  const entry = buildChangelogEntry(nextVersion, now);
  if (existing === null || existing === undefined) {
    return `# Changelog\n\n${entry}`;
  }
  const marker = existing.indexOf('## [');
  if (marker === -1) {
    const trimmed = existing.replace(/\s+$/, '');
    return trimmed.length > 0 ? `${trimmed}\n\n${entry}` : `# Changelog\n\n${entry}`;
  }
  return `${existing.slice(0, marker)}${entry}${existing.slice(marker)}`;
};

const WINDOWS_META_RE = /([()\][!^"`<>&|;, *?])/g;
const WINDOWS_BATCH_COMMAND_RE = /(?:^|[\\/])(?:pnpm|npm|npx|yarn)(?:\.cmd)?$/i;

const assertNoLineBreaks = (value) => {
  if (/[\r\n]/.test(value)) {
    throw new TypeError('Windows 명령 인자에는 줄바꿈을 포함할 수 없습니다.');
  }
};

// cmd.exe 는 ^ 이스케이프 후에도 %VAR% 를 확장하므로 빈 substring(%cd:~,%)으로 차단한다.
const escapeWindowsPercent = (value) => value.replace(/%/g, '%%cd:~,%');

const quoteWindowsArgument = (value, escapedQuote) => {
  let quoted = '"';
  let backslashes = 0;
  for (const char of value) {
    if (char === '\\') {
      backslashes += 1;
      continue;
    }
    if (char === '"') {
      quoted += `${'\\'.repeat(backslashes * 2)}${escapedQuote}`;
    } else {
      quoted += `${'\\'.repeat(backslashes)}${char}`;
    }
    backslashes = 0;
  }
  return `${quoted}${'\\'.repeat(backslashes * 2)}"`;
};

const isWindowsBatchCommand = (command) =>
  /\.(?:cmd|bat)$/i.test(command) || WINDOWS_BATCH_COMMAND_RE.test(command);

/** Windows cmd.exe /c 명령줄을 인자별로 안전하게 quote/escape한다. */
export const buildWindowsCommandLine = (command, args) => {
  const batch = isWindowsBatchCommand(command);
  const commandValue = String(command);
  assertNoLineBreaks(commandValue);
  const commandPart = `"${escapeWindowsPercent(commandValue)}"`;
  const argParts = args.map((part) => {
    const value = String(part);
    assertNoLineBreaks(value);
    if (batch) {
      // 배치(.cmd)는 인자를 재파싱하므로 ^ 대신 인용부호 내부 "" 이중화를 사용한다.
      return escapeWindowsPercent(quoteWindowsArgument(value, '""'));
    }
    const quoted = quoteWindowsArgument(value, '\\"');
    return escapeWindowsPercent(quoted.replace(WINDOWS_META_RE, '^$1'));
  });
  return `"${[commandPart, ...argParts].join(' ')}"`;
};

/**
 * 크로스 플랫폼 spawn 사양을 만든다.
 * Windows 는 shell:true 대신 `cmd.exe /d /e:on /v:off /s /c "<quoted>"` + windowsVerbatimArguments 로
 * 공백·괄호 포함 인자가 cmd.exe 에서 쪼개지지 않도록 한다.
 */
export const resolveSpawnSpec = (command, args, options = {}) => {
  const platform = options.platform ?? process.platform;
  if (platform !== 'win32') {
    return { command, args: [...args], spawnOptions: { shell: false } };
  }
  const comspec = options.comspec ?? process.env.ComSpec ?? process.env.COMSPEC ?? 'cmd.exe';
  return {
    command: comspec,
    args: ['/d', '/e:on', '/v:off', '/s', '/c', buildWindowsCommandLine(command, args)],
    spawnOptions: { shell: false, windowsVerbatimArguments: true },
  };
};

const spawnExec = (command, args, options = {}) =>
  new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let settled = false;
    const done = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    let child;
    try {
      const spec = resolveSpawnSpec(command, args, { platform: options.platform });
      child = spawn(spec.command, spec.args, {
        cwd: options.cwd,
        env: options.env ?? process.env,
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
        ...spec.spawnOptions,
      });
    } catch (error) {
      done({ code: 1, stdout: '', stderr: error instanceof Error ? error.message : String(error) });
      return;
    }
    child.stdout?.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr?.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    child.on('error', (error) => {
      done({ code: 127, stdout, stderr: `${stderr}${error.message}` });
    });
    child.on('close', (code, signal) => {
      done({ code: code ?? (signal ? 1 : 0), stdout, stderr });
    });
  });

const defaultDeps = () => ({
  exec: spawnExec,
  readFile: (filePath) => fsReadFile(filePath, 'utf8'),
  writeFile: (filePath, content) => fsWriteFile(filePath, content, 'utf8'),
  rootDir: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'),
  now: () => new Date(),
  stdout: (line) => process.stdout.write(`${line}\n`),
  stderr: (line) => process.stderr.write(`${line}\n`),
});

export const runRelease = async (argv, overrides = {}) => {
  const deps = { ...defaultDeps(), ...overrides };
  const { rootDir, stdout, stderr } = deps;

  const writeOut = (line) => stdout(line);
  const writeErr = (line) => stderr(line);
  const failStage = (stage, code) => {
    const safeCode = typeof code === 'number' && code !== 0 ? code : 1;
    writeErr(
      `[release] FAILED at stage: ${stage} (exit ${safeCode}) — no automatic rollback; local changes/commit/tag may remain.`,
    );
    return safeCode;
  };

  let parsed;
  try {
    parsed = parseReleaseArgs(argv);
  } catch (error) {
    writeErr(error instanceof Error ? error.message : String(error));
    writeErr(RELEASE_USAGE);
    return 2;
  }

  const readText = (relPath) => deps.readFile(path.join(rootDir, relPath));
  const writeText = (relPath, content) => deps.writeFile(path.join(rootDir, relPath), content);
  const exec = async (command, args, options = {}) => {
    try {
      const result = await deps.exec(command, args, { cwd: options.cwd ?? rootDir });
      return {
        code: typeof result?.code === 'number' ? result.code : 1,
        stdout: typeof result?.stdout === 'string' ? result.stdout : '',
        stderr: typeof result?.stderr === 'string' ? result.stderr : '',
      };
    } catch (error) {
      return {
        code: 1,
        stdout: '',
        stderr: error instanceof Error ? error.message : String(error),
      };
    }
  };
  const reportChildError = (result) => {
    if (result.stderr.trim()) {
      writeErr(result.stderr.replace(/\s+$/, ''));
    } else if (result.stdout.trim()) {
      writeErr(result.stdout.replace(/\s+$/, ''));
    }
  };

  // 1. 전제 검사
  const insideRepo = await exec('git', ['rev-parse', '--is-inside-work-tree']);
  if (insideRepo.code !== 0 || insideRepo.stdout.trim() !== 'true') {
    if (insideRepo.stderr.trim()) writeErr(insideRepo.stderr.replace(/\s+$/, ''));
    writeErr('[release] not inside a git repository.');
    return failStage('preflight', insideRepo.code !== 0 ? insideRepo.code : 1);
  }

  const status = await exec('git', ['status', '--porcelain']);
  if (status.code !== 0) {
    reportChildError(status);
    return failStage('preflight', status.code);
  }
  if (status.stdout.trim() !== '') {
    writeErr('[release] git working tree is not clean; commit or stash changes before releasing.');
    return failStage('preflight', 1);
  }

  const symbolic = await exec('git', ['symbolic-ref', '--short', 'HEAD']);
  if (symbolic.code !== 0) {
    writeErr('[release] detached HEAD is not allowed; checkout main or master first.');
    return failStage('preflight', 1);
  }
  const branch = symbolic.stdout.trim();
  if (branch !== 'main' && branch !== 'master') {
    writeErr(`[release] warning: current branch "${branch}" is not main/master; continuing.`);
  }

  let rootPkgText;
  let versionFileText;
  let cliPkgText;
  try {
    [rootPkgText, versionFileText, cliPkgText] = await Promise.all([
      readText('package.json'),
      readText('VERSION'),
      readText('packages/cli/package.json'),
    ]);
  } catch (error) {
    writeErr(
      `[release] failed to read version files: ${error instanceof Error ? error.message : String(error)}`,
    );
    return failStage('preflight', 1);
  }

  let rootPkg;
  let cliPkg;
  try {
    rootPkg = JSON.parse(rootPkgText);
    cliPkg = JSON.parse(cliPkgText);
  } catch (error) {
    writeErr(
      `[release] failed to parse package.json: ${error instanceof Error ? error.message : String(error)}`,
    );
    return failStage('preflight', 1);
  }

  const currentVersion = rootPkg?.version;
  const versionFileVersion = versionFileText.trim();
  const cliVersion = cliPkg?.version;
  if (!validateSemver(currentVersion)) {
    writeErr(`[release] invalid version in package.json: ${String(currentVersion)}`);
    return failStage('preflight', 1);
  }

  let nextVersion;
  try {
    nextVersion = computeNextVersion(currentVersion, parsed.target, parsed.version);
  } catch (error) {
    writeErr(error instanceof Error ? error.message : String(error));
    writeErr(RELEASE_USAGE);
    return 2;
  }

  if (versionFileVersion !== currentVersion || cliVersion !== currentVersion) {
    writeErr(
      `[release] warning: version mismatch (package.json=${currentVersion}, VERSION=${versionFileVersion}, packages/cli/package.json=${String(cliVersion)}); using ${currentVersion} and syncing all three to ${nextVersion}.`,
    );
  }

  const tagName = `v${nextVersion}`;
  const existingTags = await exec('git', ['tag', '--list']);
  if (existingTags.code !== 0) {
    reportChildError(existingTags);
    return failStage('preflight', existingTags.code);
  }
  const tags = existingTags.stdout
    .split(/\r?\n/)
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (tags.includes(tagName) || tags.includes(nextVersion)) {
    writeErr(`[release] tag ${tagName} already exists.`);
    return failStage('preflight', 1);
  }

  // 2. 검증 실행 (--dry-run 포함, build 는 파일을 재작성하므로 제외)
  for (const scriptName of ['lint', 'typecheck', 'test']) {
    const result = await exec('pnpm', [scriptName]);
    if (result.code !== 0) {
      reportChildError(result);
      return failStage('verify', result.code);
    }
  }

  const updatedRootPkg = { ...rootPkg, version: nextVersion };
  const updatedCliPkg = { ...cliPkg, version: nextVersion };
  const rootPkgOut = `${JSON.stringify(updatedRootPkg, null, 2)}\n`;
  const cliPkgOut = `${JSON.stringify(updatedCliPkg, null, 2)}\n`;
  const versionOut = `${nextVersion}\n`;
  const updatedFiles = ['package.json', 'VERSION', 'packages/cli/package.json', 'CHANGELOG.md'];
  const commitMessage = `chore(release): ${tagName}`;

  if (parsed.dryRun) {
    writeOut('[release] dry-run: no files, git refs, or npm packages will be changed.');
    writeOut(`[release] current version: ${currentVersion}`);
    writeOut(`[release] next version: ${nextVersion}`);
    writeOut(`[release] planned file updates: ${updatedFiles.join(', ')}`);
    writeOut('[release] planned build: pnpm build (after version updates)');
    writeOut(`[release] planned git commit: ${commitMessage}`);
    writeOut(`[release] planned git tag: ${tagName}`);
    writeOut(
      `[release] planned npm publish: ${String(cliPkg.name ?? 'csspicker')}@${nextVersion} (cwd: packages/cli, --access public)`,
    );
    return 0;
  }

  // 3. 버전·CHANGELOG 갱신
  try {
    let existingChangelog = null;
    try {
      existingChangelog = await readText('CHANGELOG.md');
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
    const changelogOut = updateChangelog(existingChangelog, nextVersion, deps.now());
    await writeText('package.json', rootPkgOut);
    await writeText('VERSION', versionOut);
    await writeText('packages/cli/package.json', cliPkgOut);
    await writeText('CHANGELOG.md', changelogOut);
  } catch (error) {
    writeErr(
      `[release] failed to update files: ${error instanceof Error ? error.message : String(error)}`,
    );
    return failStage('versions', 1);
  }

  // 4. 빌드 (버전 갱신 후 실행해 dist/mcp.js 등 산출물에 새 버전을 반영)
  const buildResult = await exec('pnpm', ['build']);
  if (buildResult.code !== 0) {
    reportChildError(buildResult);
    return failStage('build', buildResult.code);
  }

  // 5. 로컬 git commit + tag (git push 없음)
  const addResult = await exec('git', ['add', ...updatedFiles]);
  if (addResult.code !== 0) {
    reportChildError(addResult);
    return failStage('git', addResult.code);
  }
  const commitResult = await exec('git', ['commit', '-m', commitMessage]);
  if (commitResult.code !== 0) {
    reportChildError(commitResult);
    return failStage('git', commitResult.code);
  }
  const tagResult = await exec('git', ['tag', tagName]);
  if (tagResult.code !== 0) {
    reportChildError(tagResult);
    return failStage('git', tagResult.code);
  }

  // 6. npm publish (자동 롤백·재시도·push 없음)
  const publishResult = await exec('npm', ['publish', '--access', 'public'], {
    cwd: path.join(rootDir, 'packages/cli'),
  });
  if (publishResult.code !== 0) {
    if (publishResult.stderr.trim()) {
      writeErr(publishResult.stderr.replace(/\s+$/, ''));
    }
    return failStage('publish', publishResult.code);
  }

  writeOut(`[release] published ${String(cliPkg.name ?? 'csspicker')}@${nextVersion}`);
  writeOut(`[release] commit: ${commitMessage}`);
  writeOut(`[release] tag: ${tagName}`);
  writeOut('[release] git push was not performed; push manually if needed.');
  return 0;
};

const isMain = (() => {
  if (!process.argv[1]) return false;
  try {
    return path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
})();

if (isMain) {
  const exitCode = await runRelease(process.argv.slice(2));
  process.exitCode = exitCode;
}

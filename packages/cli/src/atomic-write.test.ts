import { chmod, mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { formatBackupTimestamp, writeFileAtomic } from './atomic-write.js';

const tempDirs: string[] = [];
const makeTemp = async (): Promise<string> => {
  const dir = await mkdtemp(join(tmpdir(), 'csspicker-atomic-write-'));
  tempDirs.push(dir);
  return dir;
};

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe('formatBackupTimestamp', () => {
  it('formats local time as YYYYMMDD_HHMMSS', () => {
    expect(formatBackupTimestamp(new Date(2026, 11, 17, 8, 5, 9))).toBe('20261217_080509');
  });
});

describe('writeFileAtomic', () => {
  it('replaces an existing file atomically without backup by default', async () => {
    const dir = await makeTemp();
    const file = join(dir, 'opencode.json');
    await writeFile(file, '{"old":true}\n', 'utf8');
    const result = await writeFileAtomic(file, '{"new":true}\n');
    expect(result).toEqual({});
    expect(await readFile(file, 'utf8')).toBe('{"new":true}\n');
    const entries = await readdir(dir);
    expect(entries).toEqual(['opencode.json']);
  });

  it('creates a timestamped backup with the same mode for home scope when requested', async () => {
    const dir = await makeTemp();
    const file = join(dir, 'mcp_config.json');
    await writeFile(file, '{"old":true}\n', 'utf8');
    await chmod(file, 0o600);
    const now = () => new Date(2026, 11, 17, 8, 5, 9);
    const result = await writeFileAtomic(file, '{"new":true}\n', { backup: true, now });
    expect(result).toEqual({ backupPath: `${file}.bak_20261217_080509` });
    expect(await readFile(file, 'utf8')).toBe('{"new":true}\n');
    expect(await readFile(`${file}.bak_20261217_080509`, 'utf8')).toBe('{"old":true}\n');
    if (process.platform !== 'win32') {
      expect((await stat(file)).mode & 0o777).toBe(0o600);
      expect((await stat(`${file}.bak_20261217_080509`)).mode & 0o777).toBe(0o600);
    }
    const entries = (await readdir(dir)).sort();
    expect(entries).toEqual(['mcp_config.json', 'mcp_config.json.bak_20261217_080509']);
  });

  it('uses a new timestamp on a subsequent backup run with injected now', async () => {
    const dir = await makeTemp();
    const file = join(dir, 'config.json');
    await writeFile(file, 'one', 'utf8');
    const first = await writeFileAtomic(file, 'two', {
      backup: true,
      now: () => new Date(2026, 0, 1, 0, 0, 1),
    });
    const second = await writeFileAtomic(file, 'three', {
      backup: true,
      now: () => new Date(2026, 0, 1, 0, 0, 2),
    });
    expect(first.backupPath).toBe(`${file}.bak_20260101_000001`);
    expect(second.backupPath).toBe(`${file}.bak_20260101_000002`);
    expect(await readFile(`${file}.bak_20260101_000001`, 'utf8')).toBe('one');
    expect(await readFile(`${file}.bak_20260101_000002`, 'utf8')).toBe('two');
    expect(await readFile(file, 'utf8')).toBe('three');
  });

  it('creates parent directories only when createParent is true', async () => {
    const dir = await makeTemp();
    const nested = join(dir, '.codex', 'config.toml');
    const result = await writeFileAtomic(nested, 'a = 1\n', { createParent: true });
    expect(result).toEqual({});
    expect(await readFile(nested, 'utf8')).toBe('a = 1\n');
  });

  it('preserves CRLF content on atomic replace', async () => {
    const dir = await makeTemp();
    const file = join(dir, 'config.json');
    await writeFile(file, 'old\r\n', 'utf8');
    await writeFileAtomic(file, 'new\r\nline\r\n');
    expect(await readFile(file, 'utf8')).toBe('new\r\nline\r\n');
    expect(await readdir(dir)).toEqual(['config.json']);
  });

  it('cleans up the temporary file and keeps the original intact when rename fails', async () => {
    const dir = await makeTemp();
    const target = join(dir, 'target.json');
    await mkdir(target);
    await expect(writeFileAtomic(target, 'data')).rejects.toThrow();
    const entries = await readdir(dir);
    expect(entries.some((entry) => entry.endsWith('.tmp'))).toBe(false);
    expect(entries).toEqual(['target.json']);
    expect((await stat(target)).isDirectory()).toBe(true);
  });

  it('keeps the original intact when backup creation fails', async () => {
    const dir = await makeTemp();
    const file = join(dir, 'mcp_config.json');
    await writeFile(file, 'original\n', 'utf8');
    const fixed = new Date(2026, 11, 17, 8, 5, 9);
    const backupPath = `${file}.bak_${formatBackupTimestamp(fixed)}`;
    await mkdir(backupPath);
    await expect(
      writeFileAtomic(file, 'updated\n', { backup: true, now: () => fixed }),
    ).rejects.toThrow();
    expect(await readFile(file, 'utf8')).toBe('original\n');
    expect((await readdir(dir)).some((entry) => entry.endsWith('.tmp'))).toBe(false);
  });

  it('applies an explicit fileMode for newly created files', async () => {
    const dir = await makeTemp();
    const file = join(dir, 'new.txt');
    await writeFileAtomic(file, 'x', { fileMode: 0o640 });
    if (process.platform !== 'win32') {
      expect((await stat(file)).mode & 0o777).toBe(0o640);
    }
    expect(await readFile(file, 'utf8')).toBe('x');
  });
});

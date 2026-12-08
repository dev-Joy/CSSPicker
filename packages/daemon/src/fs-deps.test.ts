import { mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { nodeFsDeps } from './fs-deps.js';

describe('nodeFsDeps', () => {
  const dirs: string[] = [];
  afterEach(() => {
    dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
  });

  it('delegates to node:fs', () => {
    const dir = mkdtempSync(join(tmpdir(), 'csspicker-fs-'));
    dirs.push(dir);
    const file = join(dir, 'a.txt');
    nodeFsDeps.writeFileSync(file, 'hi', { encoding: 'utf8', mode: 0o600 });
    expect(nodeFsDeps.existsSync(file)).toBe(true);
    expect(nodeFsDeps.readFileSync(file, 'utf8')).toBe('hi');
    expect(nodeFsDeps.statSync(file).isFile()).toBe(true);
    nodeFsDeps.chmodSync(file, 0o644);
    expect(nodeFsDeps.statSync(file).mode & 0o777).toBe(0o644);
    const link = join(dir, 'link');
    symlinkSync(file, link);
    expect(nodeFsDeps.readlinkSync(link)).toBe(file);
    expect(nodeFsDeps.realpathSync(link)).toBe(nodeFsDeps.realpathSync(file));
    nodeFsDeps.mkdirSync(join(dir, 'x', 'y'), { recursive: true });
    expect(nodeFsDeps.statSync(join(dir, 'x', 'y')).isDirectory()).toBe(true);
    nodeFsDeps.renameSync(file, join(dir, 'b.txt'));
    nodeFsDeps.unlinkSync(join(dir, 'b.txt'));
    expect(nodeFsDeps.existsSync(join(dir, 'b.txt'))).toBe(false);
  });

  it('exposes async fs/promises methods for the request path', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'csspicker-fs-async-'));
    dirs.push(dir);
    const file = join(dir, 'a.txt');
    nodeFsDeps.writeFileSync(file, 'async', { encoding: 'utf8', mode: 0o600 });
    expect(await nodeFsDeps.exists(file)).toBe(true);
    expect(await nodeFsDeps.exists(join(dir, 'missing.txt'))).toBe(false);
    expect(await nodeFsDeps.readFile(file, 'utf8')).toBe('async');
    const stat = await nodeFsDeps.stat(file);
    expect(stat.isFile()).toBe(true);
    expect(stat.size).toBe(5);
    expect(typeof stat.mtimeMs).toBe('number');
    expect(typeof stat.ino).toBe('number');
    expect(await nodeFsDeps.realpath(file)).toBe(nodeFsDeps.realpathSync(file));
    expect(await nodeFsDeps.readdir(dir)).toEqual(['a.txt']);
    symlinkSync(file, join(dir, 'link'));
    expect(await nodeFsDeps.readlink(join(dir, 'link'))).toBe(file);
  });
});

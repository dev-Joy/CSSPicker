// @vitest-environment node
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { stubZod } from './zod-stubs.mjs';

// 축소한 zod로 묶은 공유 스키마가 원본 zod로 묶은 것과 같은 입력을 받고 거부하는지 비교한다.

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sharedIndex = path.resolve(packageRoot, '..', 'shared', 'src', 'index.ts');

let workDir;

const bundle = async (entry, plugins) => {
  const result = await build({
    configFile: false,
    root: packageRoot,
    logLevel: 'silent',
    plugins,
    build: {
      write: false,
      minify: true,
      target: 'es2023',
      lib: { entry, formats: ['es'], fileName: 'out' },
    },
  });
  return (Array.isArray(result) ? result[0] : result).output[0].code;
};

const load = async (name, plugins) => {
  const file = path.join(workDir, `${name}.mjs`);
  await writeFile(file, await bundle(sharedIndex, plugins));
  return import(/* @vite-ignore */ pathToFileURL(file).href);
};

const isSchema = (value) => typeof value?.safeParse === 'function';

const UUID = '3f2b8c1e-9d4a-4b6f-8a7c-1e2d3c4b5a69';
const DATETIME = '2026-12-27T00:00:00.000Z';
const STRINGS = [
  '',
  'x',
  'div',
  'color',
  'red',
  '/abs/a.tsx',
  'http://localhost:5173',
  UUID,
  UUID.slice(1),
  DATETIME,
  '2026-12-27T00:00:00+09:00',
  '2026-12-27',
  '2026-02-30T00:00:00Z',
  'a'.repeat(64),
  'x'.repeat(100_000),
];
const JUNK = [undefined, null, true, 0, 1, -1, 1.5, Number.NaN, 1e12, [], {}, ...STRINGS];

/** 스키마 정의를 따라가 통과할 법한 입력을 만든다. full이 아니면 선택 필드를 뺀다. */
const sample = (schema, full) => {
  const next = (child) => sample(child, full);
  const { def } = schema._zod;
  switch (def.type) {
    case 'optional':
      return full ? next(def.innerType) : undefined;
    case 'object':
      return Object.fromEntries(
        Object.entries(def.shape).map(([key, value]) => [key, next(value)]),
      );
    case 'array':
      return [next(def.element)];
    case 'tuple':
      return def.items.map(next);
    case 'record':
      return { [next(def.keyType)]: next(def.valueType) };
    case 'union':
      return next(def.options[0]);
    case 'intersection':
      return { ...next(def.left), ...next(def.right) };
    case 'literal':
      return def.values[0];
    case 'enum':
      return Object.values(def.entries)[0];
    case 'boolean':
      return true;
    case 'pipe':
      return next(def.in);
    case 'lazy':
      return next(def.getter());
    case 'null':
      return null;
    case 'number':
    case 'string':
      return (def.type === 'number' ? [1, 0, 60_000] : [UUID, DATETIME, ...STRINGS]).find(
        (value) => schema.safeParse(value).success,
      );
    default:
      return def.innerType ? next(def.innerType) : 'x';
  }
};

/** 입력의 모든 위치를 하나씩 비정상 값으로 바꾸거나 지운 변형. */
const mutations = function* (value) {
  yield* JUNK;
  if (typeof value !== 'object' || value === null) {
    return;
  }
  for (const key of Object.keys(value)) {
    for (const child of mutations(value[key])) {
      const copy = Array.isArray(value) ? [...value] : { ...value };
      copy[key] = child;
      yield copy;
    }
  }
  if (!Array.isArray(value)) {
    yield { ...value, unknownKey: 1 };
  }
};

// 기본 영어 문구만 달라질 수 있다. 스키마가 직접 정한 문구(custom)는 같아야 한다.
const comparable = (result) =>
  JSON.stringify(
    result.success
      ? result.data
      : result.error.issues.map((issue) =>
          issue.code === 'custom' ? issue : { ...issue, message: '' },
        ),
    (_key, value) => (value instanceof RegExp ? String(value) : value),
  );

describe('stubZod', () => {
  beforeAll(async () => {
    workDir = await mkdtemp(path.join(tmpdir(), 'csspicker-zod-stubs-'));
  });

  afterAll(async () => {
    await rm(workDir, { recursive: true, force: true });
  });

  it('공유 스키마가 축소 전과 같은 입력을 받고 거부한다', async () => {
    const original = await load('original', []);
    const stubbed = await load('stubbed', [stubZod()]);
    const names = Object.keys(original).filter((name) => isSchema(original[name]));
    expect(names.length).toBeGreaterThan(50);
    expect(Object.keys(stubbed).filter((name) => isSchema(stubbed[name]))).toEqual(names);

    const differences = [];
    const oneSided = [];
    for (const name of names) {
      const samples = [sample(original[name], true), sample(original[name], false)];
      let accepted = 0;
      let rejected = 0;
      for (const input of samples.flatMap((value) => [value, ...mutations(value)])) {
        const before = original[name].safeParse(input);
        const after = stubbed[name].safeParse(input);
        if (before.success) accepted += 1;
        else rejected += 1;
        if (before.success !== after.success || comparable(before) !== comparable(after)) {
          differences.push(`${name}: ${JSON.stringify(input)?.slice(0, 200)}`);
        }
      }
      if (accepted === 0 || rejected === 0) oneSided.push(name);
    }
    expect(differences).toEqual([]);
    // 정상·비정상 입력이 모두 있어야 비교가 의미 있다.
    expect(oneSided).toEqual([]);
  }, 120_000);

  it('제거한 문자열 형식을 쓰면 빌드가 실패한다', async () => {
    const entry = path.join(packageRoot, 'virtual-entry.ts');
    const virtual = (code) => ({
      name: 'virtual-entry',
      enforce: 'pre',
      resolveId: (id) => (id === entry ? entry : null),
      load: (id) => (id === entry ? code : null),
    });
    const source = (call) =>
      `export { BootstrapTokenResponseSchema } from ${JSON.stringify(sharedIndex)};\n` +
      `export const check = (schema) => schema${call};`;
    await expect(bundle(entry, [virtual(source('.email()')), stubZod()])).rejects.toThrow(
      /add 'email' to KEPT_STRING_FORMATS/,
    );
    await expect(bundle(entry, [virtual(source('.uuid()')), stubZod()])).resolves.toBeTypeOf(
      'string',
    );
  }, 120_000);
});

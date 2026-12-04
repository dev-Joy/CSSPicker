import { Readable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { HttpError, readJson } from './json.js';

const stream = (...chunks: string[]): Readable => Readable.from(chunks.map((c) => Buffer.from(c)));

describe('readJson', () => {
  it('parses a JSON body', async () => {
    await expect(readJson(stream('{"a":', '1}'), 100)).resolves.toEqual({ a: 1 });
  });

  it('rejects bodies larger than the limit with 400 invalid-request', async () => {
    const error = await readJson(stream('x'.repeat(60), 'y'.repeat(60)), 100).catch(
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(HttpError);
    expect(error).toMatchObject({ status: 400, body: { error: 'invalid-request' } });
  });

  it('rejects empty and malformed bodies', async () => {
    await expect(readJson(stream(''), 100)).rejects.toMatchObject({ status: 400 });
    await expect(readJson(stream('{oops'), 100)).rejects.toMatchObject({
      status: 400,
      body: { error: 'invalid-request', issues: [{ code: 'invalid_json' }] },
    });
  });
});

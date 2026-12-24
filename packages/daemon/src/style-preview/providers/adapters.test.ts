import { describe, expect, it } from 'vitest';
import { LLM_PROVIDER_ADAPTERS } from '../provider.js';

// AC-21 — 회사별 요청이 spec §6.5 표와 정확히 일치하는지 본문 전체를 비교한다.
const schema = { type: 'object' };
const input = {
  apiKey: 'fake-key-for-request',
  system: 'SYSTEM',
  user: 'USER',
  jsonSchema: schema,
  maxOutputTokens: 2_048,
};

describe('LLM provider adapters buildRequest (AC-21)', () => {
  it('builds the Anthropic Messages request', () => {
    const adapter = LLM_PROVIDER_ADAPTERS.anthropic;
    const request = adapter.buildRequest(input);
    expect(`${adapter.baseUrl}${request.path}`).toBe('https://api.anthropic.com/v1/messages');
    // x-api-key·temperature·top_p·top_k 가 없다는 것까지 전체 비교로 확인한다.
    expect(request.headers).toEqual({
      authorization: 'Bearer fake-key-for-request',
      'anthropic-version': '2026-10-21',
    });
    expect(request.body).toEqual({
      model: 'claude-haiku-5-5',
      max_tokens: 2_048,
      thinking: { type: 'disabled' },
      output_config: { effort: 'low', format: { type: 'json_schema', schema } },
      system: 'SYSTEM',
      messages: [{ role: 'user', content: 'USER' }],
    });
  });

  it('builds the Google Interactions request with store: false', () => {
    const adapter = LLM_PROVIDER_ADAPTERS.google;
    const request = adapter.buildRequest(input);
    expect(`${adapter.baseUrl}${request.path}`).toBe(
      'https://generativelanguage.googleapis.com/v1beta/interactions',
    );
    expect(request.headers).toEqual({
      'x-goog-api-key': 'fake-key-for-request',
      'Api-Revision': '2026-05-20',
    });
    expect(request.body).toEqual({
      model: 'gemini-3.5-flash-lite',
      system_instruction: 'SYSTEM',
      input: 'USER',
      generation_config: { max_output_tokens: 2_048, thinking_level: 'minimal' },
      response_format: { type: 'text', mime_type: 'application/json', schema },
      store: false,
    });
  });

  it('builds the OpenAI Responses request with store: false', () => {
    const adapter = LLM_PROVIDER_ADAPTERS.openai;
    const request = adapter.buildRequest(input);
    expect(`${adapter.baseUrl}${request.path}`).toBe('https://api.openai.com/v1/responses');
    expect(request.headers).toEqual({ authorization: 'Bearer fake-key-for-request' });
    expect(request.body).toEqual({
      model: 'gpt-6-luna',
      input: [
        { role: 'system', content: 'SYSTEM' },
        { role: 'user', content: 'USER' },
      ],
      max_output_tokens: 2_048,
      reasoning: { effort: 'none' },
      text: { format: { type: 'json_schema', name: 'style_preview', schema, strict: true } },
      store: false,
    });
  });
});

describe('LLM provider adapters extractText', () => {
  it.each(Object.values(LLM_PROVIDER_ADAPTERS))(
    'returns invalid-model-output for unexpected payload shapes ($id)',
    (adapter) => {
      for (const payload of [
        undefined,
        null,
        1,
        'x',
        [],
        {},
        { content: 1, steps: 1, output: 1 },
      ]) {
        expect(adapter.extractText(payload)).toEqual({ ok: false, code: 'invalid-model-output' });
      }
    },
  );
});

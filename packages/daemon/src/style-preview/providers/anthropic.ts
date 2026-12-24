import { asRecord, asRecords, joinText } from '../payload.js';
import type { LlmProviderAdapter } from '../provider.js';

// 워크스페이스 범위 키만 지원한다(조직 범위 키는 workspace 헤더가 없어 상위 400).
const MODEL = 'claude-haiku-5-5';

export const anthropicAdapter: LlmProviderAdapter = {
  id: 'anthropic',
  displayName: 'Anthropic',
  model: MODEL,
  baseUrl: 'https://api.anthropic.com',
  buildRequest: (input) => ({
    path: '/v1/messages',
    headers: {
      authorization: `Bearer ${input.apiKey}`,
      'anthropic-version': '2026-10-21',
    },
    body: {
      model: MODEL,
      max_tokens: input.maxOutputTokens,
      thinking: { type: 'disabled' },
      output_config: {
        effort: 'low',
        format: { type: 'json_schema', schema: input.jsonSchema },
      },
      system: input.system,
      messages: [{ role: 'user', content: input.user }],
    },
  }),
  extractText(payload) {
    const message = asRecord(payload);
    if (message.stop_reason === 'refusal') {
      return { ok: false, code: 'model-refused' };
    }
    const text = joinText(asRecords(message.content), 'text');
    return message.stop_reason === 'end_turn' && text !== ''
      ? { ok: true, text }
      : { ok: false, code: 'invalid-model-output' };
  },
};

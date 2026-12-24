import { asRecord, asRecords, joinText } from '../payload.js';
import type { LlmProviderAdapter } from '../provider.js';

const MODEL = 'gemini-3.5-flash-lite';

export const googleAdapter: LlmProviderAdapter = {
  id: 'google',
  displayName: 'Google',
  model: MODEL,
  baseUrl: 'https://generativelanguage.googleapis.com',
  buildRequest: (input) => ({
    path: '/v1beta/interactions',
    headers: {
      'x-goog-api-key': input.apiKey,
      // 미확인: 문서 예제에 있으나 필수 여부는 확인하지 못했다.
      'Api-Revision': '2026-05-20',
    },
    body: {
      model: MODEL,
      system_instruction: input.system,
      input: input.user,
      // 미확인: 두 값이 generation_config 안에 있다는 것은 참조 문서 순서로 추론했다.
      generation_config: {
        max_output_tokens: input.maxOutputTokens,
        thinking_level: 'minimal',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: input.jsonSchema,
      },
      store: false,
    },
  }),
  extractText(payload) {
    const interaction = asRecord(payload);
    const text = asRecords(interaction.steps)
      .filter((step) => step.type === 'model_output')
      .map((step) => joinText(asRecords(step.content), 'text'))
      .join('');
    // 미확인: 안전 차단 표시를 확인하지 못해 model-refused 로 구분하지 않는다.
    return interaction.status === 'completed' && text !== ''
      ? { ok: true, text }
      : { ok: false, code: 'invalid-model-output' };
  },
};

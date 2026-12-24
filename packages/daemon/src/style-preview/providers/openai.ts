import { asRecord, asRecords, joinText } from '../payload.js';
import type { LlmProviderAdapter } from '../provider.js';

const MODEL = 'gpt-6-luna';

export const openaiAdapter: LlmProviderAdapter = {
  id: 'openai',
  displayName: 'OpenAI',
  model: MODEL,
  baseUrl: 'https://api.openai.com',
  buildRequest: (input) => ({
    path: '/v1/responses',
    headers: { authorization: `Bearer ${input.apiKey}` },
    body: {
      model: MODEL,
      input: [
        { role: 'system', content: input.system },
        { role: 'user', content: input.user },
      ],
      max_output_tokens: input.maxOutputTokens,
      reasoning: { effort: 'none' },
      text: {
        format: {
          type: 'json_schema',
          name: 'style_preview',
          schema: input.jsonSchema,
          strict: true,
        },
      },
      store: false,
    },
  }),
  extractText(payload) {
    const response = asRecord(payload);
    const content = asRecords(response.output)
      .filter((item) => item.type === 'message')
      .flatMap((item) => asRecords(item.content));
    if (content.some((block) => block.type === 'refusal')) {
      return { ok: false, code: 'model-refused' };
    }
    const text = joinText(content, 'output_text');
    return response.status === 'completed' && text !== ''
      ? { ok: true, text }
      : { ok: false, code: 'invalid-model-output' };
  },
};

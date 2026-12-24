import { STYLE_PREVIEW_PATCH_TARGETS, type LlmProviderId } from '@csspicker/shared';
import { anthropicAdapter } from './providers/anthropic.js';
import { googleAdapter } from './providers/google.js';
import { openaiAdapter } from './providers/openai.js';

// INT-20261224-123630 FR-9 · §6.5 — 어댑터는 네트워크를 호출하지 않는 순수 변환만 맡는다.
export type LlmRequestInput = {
  readonly apiKey: string;
  readonly system: string;
  readonly user: string;
  readonly jsonSchema: Readonly<Record<string, unknown>>;
  readonly maxOutputTokens: number;
};

export type LlmHttpRequest = {
  /** baseUrl 뒤에 붙는 경로. */
  readonly path: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: Readonly<Record<string, unknown>>;
};

export type LlmTextResult =
  | { readonly ok: true; readonly text: string }
  | { readonly ok: false; readonly code: 'invalid-model-output' | 'model-refused' };

export type LlmProviderAdapter = {
  readonly id: LlmProviderId;
  /** 고지·상태 문구용 회사 이름. */
  readonly displayName: string;
  readonly model: string;
  readonly baseUrl: string;
  buildRequest(input: LlmRequestInput): LlmHttpRequest;
  extractText(payload: unknown): LlmTextResult;
};

export const LLM_PROVIDER_ADAPTERS: Readonly<Record<LlmProviderId, LlmProviderAdapter>> = {
  anthropic: anthropicAdapter,
  google: googleAdapter,
  openai: openaiAdapter,
};

/** 세 회사 구조화 출력의 교집합만 쓴다(길이·개수 제약과 anyOf 없음). 상한은 수신 후 검증한다. */
export const STYLE_PREVIEW_JSON_SCHEMA: Readonly<Record<string, unknown>> = {
  type: 'object',
  additionalProperties: false,
  required: ['patches'],
  properties: {
    patches: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['target', 'declarations'],
        properties: {
          target: { type: 'string', enum: [...STYLE_PREVIEW_PATCH_TARGETS] },
          declarations: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['property', 'value'],
              properties: { property: { type: 'string' }, value: { type: 'string' } },
            },
          },
        },
      },
    },
  },
};

import type { LlmProviderId, PostStylePreviewGenerateRequest } from '@csspicker/shared';

// 테스트 전용: 스타일 미리보기 요청·회사별 가짜 응답.
export const FAKE_LLM_KEYS: Readonly<Record<LlmProviderId, string>> = {
  anthropic: 'fake-anthropic-key-0001',
  google: 'fake-google-key-000002',
  openai: 'fake-openai-key-000003',
};

export const stylePreviewRequest = (
  context: Partial<PostStylePreviewGenerateRequest['context']> = {},
): PostStylePreviewGenerateRequest => ({
  request: '버튼 왼쪽으로 3*3 배열로 해줘',
  appliedDeclarations: [],
  context: {
    viewport: { width: 1280, height: 720 },
    self: { tagName: 'button', width: 80, height: 32, styles: { display: 'inline-block' } },
    parent: { tagName: 'div', width: 600, height: 200, styles: { display: 'block' } },
    parentAllowed: true,
    childCount: 1,
    children: [{ tagName: 'span', width: 40, height: 16, styles: {} }],
    ...context,
  },
});

export const GRID_PATCHES = {
  patches: [
    {
      target: 'parent',
      declarations: [
        { property: 'display', value: 'grid' },
        { property: 'grid-template-columns', value: 'repeat(3, 1fr)' },
      ],
    },
  ],
};

export type FakeOutcome = 'ok' | 'truncated' | 'refused';

/** 회사별 응답 봉투. text 가 null 이면 텍스트 블록이 없다. */
export const providerPayload = (
  provider: LlmProviderId,
  text: string | null,
  outcome: FakeOutcome = 'ok',
): unknown => {
  const blocks = (type: string): unknown[] => (text === null ? [] : [{ type, text }]);
  switch (provider) {
    case 'anthropic':
      return {
        stop_reason: { ok: 'end_turn', truncated: 'max_tokens', refused: 'refusal' }[outcome],
        content: outcome === 'refused' ? [] : blocks('text'),
      };
    case 'google':
      return {
        status: outcome === 'truncated' ? 'incomplete' : 'completed',
        steps: [
          { type: 'thought', content: null },
          { type: 'model_output', content: outcome === 'refused' ? [] : blocks('text') },
        ],
      };
    case 'openai':
      return {
        status: outcome === 'truncated' ? 'incomplete' : 'completed',
        output: [
          { type: 'reasoning', summary: [] },
          {
            type: 'message',
            content:
              outcome === 'refused'
                ? [{ type: 'refusal', refusal: 'cannot help' }]
                : blocks('output_text'),
          },
        ],
      };
  }
};

export const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

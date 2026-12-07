import type { ChangeScope } from '@csspicker/shared';

// FR-1·FR-5 — scope 3종을 CSS 비전문가용 쉬운 말로 표시한다(ScopeSelector·QueueItemRow 공유).
export const SCOPE_LABELS: Readonly<Record<ChangeScope, string>> = {
  instance: '이 요소만',
  component: '같은 컴포넌트 전부',
  slot: '안쪽 세부 영역',
};

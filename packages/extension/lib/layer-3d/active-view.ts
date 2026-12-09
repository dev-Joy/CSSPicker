// INT-20261209-165952 — 3D 스냅샷은 별도 3D 창만 소비한다. 창은 URL 바인딩 tabId 의 결과만 적용한다.
export const shouldConsumeSnapshot = (
  msgTabId: number | null | undefined,
  boundTabId: number,
): boolean => msgTabId !== null && msgTabId !== undefined && msgTabId === boundTabId;

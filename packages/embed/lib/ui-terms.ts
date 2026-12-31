/** 화면 문구에 쓰는 공용 용어. 프로토콜 값·프롬프트 본문에는 쓰지 않는다. */
export const UI_TERMS = {
  pick: '요소 선택',
  move: '순서 바꾸기',
  undo: '되돌리기',
  redo: '다시 실행',
  reset: '초기화',
  hoverPin: '마우스 올림 상태 고정',
  preview: '미리보기',
  rawCss: '직접 CSS 입력',
  sendAll: '초안 모두 전송',
  sendSingle: '이 항목만 전송',
  projectFolder: '프로젝트 폴더',
  daemonCommand: 'pnpm daemon',
} as const;

export const formatSendSelectedLabel = (count: number, verb = '전송'): string =>
  `선택한 ${count}건 ${verb}`;

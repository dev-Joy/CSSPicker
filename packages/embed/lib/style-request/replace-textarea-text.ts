/** 두 문장이 앞에서부터 같은 길이. */
const commonPrefixLength = (a: string, b: string): number => {
  let index = 0;
  while (index < a.length && a[index] === b[index]) {
    index += 1;
  }
  return index;
};

/**
 * 입력란의 문장을 `next` 로 바꾸고 포커스를 둔다. 값을 직접 쓰면 브라우저의 실행 취소 기록과 어긋나
 * Ctrl+Z 가 문장을 섞으므로, 달라진 뒷부분만 편집 명령으로 바꾼다(INT-20261225-011041).
 * 성공하면 input 이벤트가 이 호출 안에서 한 번 온다. false 면 부른 쪽이 값을 직접 바꿔야 한다.
 */
export const replaceTextareaText = (textarea: HTMLTextAreaElement, next: string): boolean => {
  const { value, ownerDocument } = textarea;
  const start = commonPrefixLength(value, next);
  textarea.focus();
  // 선택을 옮겨 앞서 친 글자와 실행 취소 단위를 나눈다.
  textarea.setSelectionRange(0, 0);
  textarea.setSelectionRange(start, value.length);
  // 폐기 예정이지만 실행 취소 기록에 남기는 표준 대안이 없다. 테스트 DOM 에는 없을 수 있다.
  return ownerDocument.execCommand?.('insertText', false, next.slice(start)) === true;
};

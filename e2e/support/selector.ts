/**
 * 큰따옴표로 감싼 CSS 속성 선택자 값([attr="…"])에 넣을 문자열을 이스케이프한다.
 * 선택자는 Node(Playwright 테스트) 측에서 조립하므로 브라우저 전역 escape API 대신 `\`·`"`만 처리한다.
 * Windows 경로(D:\…)의 백슬래시가 CSS 16진 이스케이프(\e2e 등)로 해석되는 것을 막는다.
 * 개행 등 제어 문자는 대상 밖(경로·fixture 값에 없음). POSIX 경로는 항등 변환.
 */
export const escapeCssAttrValue = (value: string): string =>
  value.replace(/["\\]/g, (char) => `\\${char}`);

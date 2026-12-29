import type { StyleRequestFailureReason } from './parse-style-request';

// INT-20261225-011029 — 스타일 요청 입력란에 보이는 예시와 실패 안내.

export const STYLE_REQUEST_PLACEHOLDER = '예: 글자색 파란색, 배경색 초록색, 글자 크게';

/** 이유별 고쳐 쓰기 안내. 따옴표 안의 예시는 모두 파서가 해석해야 한다(테스트로 고정). */
export const STYLE_REQUEST_FAILURE_GUIDES: Readonly<Record<StyleRequestFailureReason, string>> = {
  'unresolved-value':
    '이 표현은 바로 미리보기할 수 없어요. 쉼표로 나눠 "글자 크게"처럼 짧게 적어보세요',
  'relative-or-ambiguous':
    '어떻게 바꿀지 정하기 어려워요. "모서리 둥글게"처럼 바꿀 부분을 적어보세요',
  'unsupported-property':
    '아직 바로 미리보기할 수 없는 표현이에요. "배경색 초록색"처럼 색·크기·여백을 적어보세요',
  'invalid-value': '쓸 수 없는 값이에요. "투명도 0.5"나 "모서리 8px"처럼 적어보세요',
  'safety-rejected':
    '안전을 위해 미리보기하지 않았어요. 따옴표나 특수 기호를 빼고 "글자색 파란색"처럼 적어보세요',
  'no-border':
    '테두리가 없는 부분이 있어요. "테두리 1px 실선 빨강"처럼 두께와 모양을 함께 적어보세요',
  'state-unclear':
    '어느 상태에서 바꿀지 정하기 어려워요. "마우스 올리면 배경 파란색"처럼 적어보세요',
  'condition-unclear':
    '어느 화면에서 어떻게 바꿀지 정하기 어려워요. "모바일에서는 글자 14px"처럼 적어보세요',
  'transition-alone':
    '어떤 변화에 쓸지 함께 적어 주세요. "마우스 올리면 배경 파란색, 부드럽게 바뀌게"처럼 적어보세요',
  'token-not-found':
    '맞는 색 변수를 찾지 못했어요. "배경색 초록색"처럼 색 이름이나 색값을 적어보세요',
  'not-color': '색이 아닌 변수예요. "배경색 초록색"처럼 적어보세요',
};

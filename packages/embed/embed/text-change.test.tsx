import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isTextChangePendingChangeDraftInput } from '@csspicker/shared';
import { resendOf } from '../lib/edit-store/resend-item';
import { UNCONFIRMED_TEXT_BLOCK_REASON } from '../lib/edit-store/selectors';
import { deriveStateItem } from '../lib/edit-store/state-items';
import { rememberPickedElement } from '../lib/pick/picked-element';
import { STYLE_REQUEST_DEBOUNCE_MS } from '../lib/style-request/use-style-request-preview';
import { stubCanvasColors } from '../lib/testing/canvas-colors';
import { cleanupPanel, settle, setup } from './testing/state-panel';

// INT-20261225-011038 — 글자 내용 변경 요청 패널 통합 테스트.
// 한 번에 넣기 + 한 글자씩 넣기, 700ms 타이머, Chrome AI·외부 LLM 차단,
// 생성 중 확정, 대비 경고 겹침(FR-32), 다중 인스턴스 확인, 재전송을 검증한다.

type Panel = Awaited<ReturnType<typeof setup>>;

beforeEach(stubCanvasColors);
afterEach(() => {
  cleanupPanel();
});

const flushMicrotasks = async (turns = 8): Promise<void> => {
  for (let i = 0; i < turns; i += 1) {
    await settle(() => undefined);
  }
};

const typeCharByChar = async (panel: Panel, text: string): Promise<void> => {
  for (let i = 1; i <= text.length; i += 1) {
    await panel.type(text.slice(0, i));
  }
};

const stubChromeAi = (
  promptImpl: (input: string) => Promise<string>,
  availability: 'available' | 'downloadable' = 'available',
) => {
  let currentAvailability = availability;
  const promptSpy = vi.fn(promptImpl);
  const createSession = () => ({
    prompt: promptSpy,
    clone: async () => createSession(),
    destroy: () => undefined,
  });
  vi.stubGlobal('LanguageModel', {
    availability: async () => currentAvailability,
    create: async () => {
      currentAvailability = 'available';
      return createSession();
    },
  });
  return { promptSpy };
};

const pressEnter = async (panel: Panel, options: KeyboardEventInit = {}): Promise<void> => {
  await settle(() => {
    panel
      .textarea()
      .dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ...options }),
      );
  });
};

describe('글자 내용 변경 요청 패널 통합 (INT-20261225-011038)', () => {
  it('버튼 순서를 유지하고 안내 줄에 따옴표 글자 예시를 포함한다 (NFR-5 · FR-28)', async () => {
    const panel = await setup();
    const actions = Array.from(
      document.querySelectorAll<HTMLButtonElement>('[data-style-request-preview-action]'),
    ).map((button) => button.getAttribute('data-style-request-preview-action'));
    expect(actions).toEqual(['apply', 'cancel', 'confirm']);
    expect(document.querySelector('#edit-style-request-hint')?.textContent).toContain('"시작하기"');
    expect(panel.find('미리보기 취소')?.disabled).toBe(true);
    expect(panel.find('확정')?.disabled).toBe(true);
  });

  it('700ms 디바운스·Enter 즉시 실행·AI 미호출 및 글자만 고칠 때 AI 재호출 0건 (AC-42 · AC-33)', async () => {
    vi.useFakeTimers();
    const { promptSpy } = stubChromeAi(async () =>
      JSON.stringify({
        patches: [{ target: 'self', declarations: [{ property: 'opacity', value: '0.5' }] }],
      }),
    );
    const panel = await setup();
    await flushMicrotasks();

    // 문장 전체가 글자 구절이면 700ms 전에는 바뀌지 않고, 지난 뒤 바뀌며 AI 호출 0건
    await panel.type('"시작"으로 바꿔줘');
    expect(panel.one.textContent).toBe('가');
    await settle(() => {
      vi.advanceTimersByTime(STYLE_REQUEST_DEBOUNCE_MS - 1);
    });
    expect(panel.one.textContent).toBe('가');
    await settle(() => {
      vi.advanceTimersByTime(1);
    });
    expect(panel.one.textContent).toBe('시작');
    expect(promptSpy).not.toHaveBeenCalled();
    expect(panel.generated).toHaveLength(0);

    // Enter 로 즉시 반영
    await panel.type('"즉시"로 바꿔줘');
    expect(panel.one.textContent).toBe('시작');
    await pressEnter(panel);
    expect(panel.one.textContent).toBe('즉시');
    expect(promptSpy).not.toHaveBeenCalled();

    // 섞인 문장: Chrome AI 입력에 따옴표 속 글자가 없고, 글자만 고치면 AI 호출이 늘지 않는다
    await panel.type('"첫글자"로 바꿔줘, 살짝 흐리게');
    await settle(() => {
      vi.advanceTimersByTime(STYLE_REQUEST_DEBOUNCE_MS);
    });
    await flushMicrotasks();
    expect(panel.one.textContent).toBe('첫글자');
    expect(promptSpy).toHaveBeenCalledTimes(1);
    const firstPrompt = String(promptSpy.mock.calls[0]?.[0] ?? '');
    expect(firstPrompt).toContain('살짝 흐리게');
    expect(firstPrompt).not.toContain('첫글자');

    await panel.type('"둘째글자"로 바꿔줘, 살짝 흐리게');
    await settle(() => {
      vi.advanceTimersByTime(STYLE_REQUEST_DEBOUNCE_MS);
    });
    await flushMicrotasks();
    expect(panel.one.textContent).toBe('둘째글자');
    expect(promptSpy).toHaveBeenCalledTimes(1);
  });

  it('인정하지 못한 따옴표 문장과 외부 AI 버튼·모델 다운로드 후 실행 모두 따옴표 속 글자를 AI에 보내지 않는다 (AC-33 · §7-16)', async () => {
    const { promptSpy } = stubChromeAi(
      async () =>
        JSON.stringify({
          patches: [{ target: 'self', declarations: [{ property: 'opacity', value: '0.5' }] }],
        }),
      'downloadable',
    );
    const panel = await setup();
    await flushMicrotasks();

    // 1. 인정하지 못한 둥근·곧은 따옴표 문장은 Chrome AI·외부 LLM 모두 호출 0건
    for (const sentence of ['“가, 나, 다” 느낌으로', '"가, 나, 다" 느낌으로']) {
      await panel.preview(sentence);
      await flushMicrotasks();
      expect(promptSpy).not.toHaveBeenCalled();
      expect(panel.generated).toHaveLength(0);
    }

    // 2. 모델 내려받기 중 섞인 문장을 적어 두면 내려받기 완료 후 나머지 문장만 AI로 간다
    await panel.preview('"비밀문구"로 바꿔줘, 배경 흐리게');
    await flushMicrotasks();
    expect(panel.one.textContent).toBe('비밀문구');
    const chipBtn = document.querySelector<HTMLButtonElement>(
      '[data-chrome-ai-chip="downloadable"]',
    );
    expect(chipBtn).not.toBeNull();
    await settle(() => chipBtn?.click());
    const prepareBtn = document.querySelector<HTMLButtonElement>('[data-chrome-ai-prepare="true"]');
    expect(prepareBtn).not.toBeNull();
    await settle(() => prepareBtn?.click());
    await flushMicrotasks(12);
    expect(promptSpy).toHaveBeenCalledTimes(1);
    const promptInput = String(promptSpy.mock.calls[0]?.[0] ?? '');
    expect(promptInput).toContain('배경 흐리게');
    expect(promptInput).not.toContain('비밀문구');

    // 3. 외부 AI 요청 본문에도 따옴표 속 글자가 없다
    cleanupPanel();
    stubCanvasColors();
    const daemonPanel = await setup();
    await daemonPanel.preview('"외부비밀"로 바꿔줘, 살짝 흐리게');
    await flushMicrotasks();
    await daemonPanel.click('AI로 미리보기');
    await flushMicrotasks();
    expect(daemonPanel.generated).toHaveLength(1);
    const bodyText = JSON.stringify(daemonPanel.generated[0]);
    expect(bodyText).toContain('살짝 흐리게');
    expect(bodyText).not.toContain('외부비밀');
  });

  it('확정·재확정·원래 글자 복원·취소·재선택 시 보이는 글자와 항목을 정확히 유지한다 (AC-24 · AC-25 · AC-29)', async () => {
    const panel = await setup();
    await panel.confirm('"가"을 "시작하기"로 바꿔줘');

    // 글자 항목이 생성되고 요약이 `글자: "가" → "시작하기"`이며 미리보기 토글이 없다
    const textItem = panel.items().find((item) => item.kind === 'text_change');
    expect(textItem?.textChange).toEqual({ before: '가', after: '시작하기', origin: 'unknown' });
    const row = document.querySelector(`[data-change-id="${textItem?.changeId}"]`);
    expect(row?.textContent).toContain('글자: "가" → "시작하기"');
    expect(
      row?.querySelector('input[type="checkbox"]:not([data-action="select-draft"])'),
    ).toBeNull();
    expect(panel.textarea().value).toBe('');
    expect(panel.one.textContent).toBe('시작하기');

    // 재확정하면 항목은 1건 유지, before 는 처음 글자('가'), after 는 '완료'
    await panel.confirm('"완료"로 바꿔줘');
    expect(panel.items().filter((item) => item.kind === 'text_change')).toHaveLength(1);
    expect(panel.items().find((item) => item.kind === 'text_change')?.textChange).toEqual({
      before: '가',
      after: '완료',
      origin: 'unknown',
    });
    expect(panel.one.textContent).toBe('완료');

    // 확정 전 미리보기 후 취소 → 저장한 글자('완료')로 복원
    await panel.preview('"임시"로 바꿔줘');
    expect(panel.one.textContent).toBe('임시');
    await panel.click('미리보기 취소');
    expect(panel.one.textContent).toBe('완료');

    // 다른 요소 선택 → 원래 글자('가')로 복원, 다시 선택 → 저장한 글자('완료') 재표시
    await panel.pick('two');
    expect(panel.one.textContent).toBe('가');
    await panel.pick('one');
    expect(panel.one.textContent).toBe('완료');

    // 원래 글자('가')로 확정 → 항목 삭제
    await panel.confirm('"가"로 바꿔줘');
    expect(panel.items().filter((item) => item.kind === 'text_change')).toHaveLength(0);
    expect(panel.one.textContent).toBe('가');

    // 글자만 확정해 기본 초안이 비어도 편집 패널의 전송 버튼이 켜진다
    await panel.confirm('"시작하기"로 바꿔줘');
    const editSend = Array.from(
      document.querySelectorAll<HTMLButtonElement>('[aria-label="편집 패널"] button'),
    ).find((button) => button.textContent?.includes('전송'));
    expect(editSend?.disabled).toBe(false);
    await settle(() => editSend?.click());
    expect(panel.sent).toHaveLength(1);
    expect(panel.sent[0] !== undefined && isTextChangePendingChangeDraftInput(panel.sent[0])).toBe(
      true,
    );
    expect(panel.one.textContent).toBe('가');
  });

  it('미확정 글자 구절은 입력 직후·취소 뒤·조건 오류에서도 전송을 차단하고, 다른 초안만 있으면 나머지만 전송한다 (AC-28 · AC-35 · AC-40)', async () => {
    const panel = await setup();

    // 1. 입력 직후(700ms 전) 지금 고른 항목에 미확정 구절 → 전송 0건
    await panel.type('"시작"으로 바꿔줘');
    await panel.sendAll();
    expect(panel.sent).toHaveLength(0);
    expect(panel.text()).toContain(UNCONFIRMED_TEXT_BLOCK_REASON);

    // 2. 미리보기 후 취소해도 입력란에 구절이 있으면 전송 0건 (AC-35)
    await panel.click('미리보기 적용');
    await panel.click('미리보기 취소');
    await panel.sendAll();
    expect(panel.sent).toHaveLength(0);

    // 3. 조건 오류 구절도 전송 차단 (AC-40)
    await panel.preview('"시작"으로 바꿔줘 모바일에서만');
    expect(panel.status()).toContain('글자에는 조건을 붙일 수 없어요');
    await panel.sendAll();
    expect(panel.sent).toHaveLength(0);

    // 4. 다른 초안(one)에 미확정 구절이 남고, 현재 초안(two)에 스타일이 있으면 two 만 전송 (AC-28)
    await panel.pick('two');
    await panel.confirm('color: red');
    await panel.sendAll();
    expect(panel.sent).toHaveLength(1);
    expect(panel.text()).toContain(UNCONFIRMED_TEXT_BLOCK_REASON);
  });

  it('기존 확정값(CSS·AI·배치·부모·hover 상태·메모)을 한 글자씩 덮어써도 보존한다 (AC-30 · AC-41)', async () => {
    const panel = await setup();
    await panel.confirm('color: red');
    await panel.preview('흐리게');
    await flushMicrotasks();
    await panel.click('AI로 미리보기');
    await flushMicrotasks();
    await panel.click('확정');
    const baseDraft = panel.items()[0];
    expect(baseDraft).toBeDefined();
    if (baseDraft !== undefined) {
      const hoverId = '00000000-0000-4000-8000-000000000001';
      await settle(() => {
        panel
          .store()
          .dispatch({ type: 'draft/add', item: deriveStateItem(baseDraft, 'hover', hoverId) });
        panel.store().updateDraft(hoverId, { edits: { 'background-color': 'blue' } });
        panel.store().updateDraft(baseDraft.changeId, {
          edits: { 'margin-left': 'auto' },
          placed: { 'margin-left': 'horizontal' },
          appendEdits: true,
          parent: { declarations: [{ property: 'gap', value: '12px' }], affectedCount: 2 },
          note: '유지 메모',
        });
      });
    }

    // 한 글자씩 덮어쓰기 → 확정 → 전송
    await typeCharByChar(panel, '"시작"으로 바꿔줘');
    await panel.click('미리보기 적용');
    await panel.click('확정');
    const draftAfterConfirm = panel.items().find((item) => item.changeId === baseDraft?.changeId);
    expect(draftAfterConfirm?.placed).toEqual({ 'margin-left': 'horizontal' });
    expect(draftAfterConfirm?.parentChange?.changes).toEqual(
      expect.arrayContaining([expect.objectContaining({ property: 'gap', after: '12px' })]),
    );
    await panel.sendAll();

    const styleSent = panel.sent.filter(
      (item) => item.kind !== 'text_change' && item.kind !== 'dom_move',
    );
    const textSent = panel.sent.filter(isTextChangePendingChangeDraftInput);
    expect(textSent).toHaveLength(1);
    expect(textSent[0]?.textChange).toEqual({ before: '가', after: '시작', origin: 'unknown' });
    expect(styleSent.length).toBeGreaterThanOrEqual(2);
    const defaultStyle = styleSent.find(
      (item) => (item.styleContext.pseudoState ?? 'default') === 'default',
    );
    expect(defaultStyle?.note).toBe('유지 메모');
    expect(defaultStyle?.changes.map((c) => c.property)).toEqual(
      expect.arrayContaining(['color', 'opacity', 'margin-left']),
    );
    expect(defaultStyle?.parentChange?.changes).toEqual(
      expect.arrayContaining([expect.objectContaining({ property: 'gap', after: '12px' })]),
    );
    const hoverStyle = styleSent.find((item) => item.styleContext.pseudoState === 'hover');
    expect(hoverStyle?.changes.map((c) => c.property)).toContain('background-color');
  });

  it('비기본 상태에서는 글자를 숨기고 저장하지 않으며 기본 복귀 시 다시 보인다 (AC-26)', async () => {
    const panel = await setup();
    await panel.preview('"시작"으로 바꿔줘');
    expect(panel.one.textContent).toBe('시작');

    await panel.setState('hover');
    expect(panel.one.textContent).toBe('가');
    expect(panel.status()).toContain('기본 상태에서만 글자를 바꿀 수 있습니다');
    await panel.click('확정');
    expect(panel.items().filter((item) => item.kind === 'text_change')).toHaveLength(0);

    await panel.setState('default');
    expect(panel.one.textContent).toBe('시작');
  });

  it('미리 본 것과 다른 문장의 첫 확정은 저장하지 않고 미리보기만 하며, 조합 중 확정·풀림 뒤 확정도 저장하지 않는다 (AC-27)', async () => {
    vi.useFakeTimers();
    const panel = await setup();
    await panel.preview('"시작"으로 바꿔줘');
    expect(panel.one.textContent).toBe('시작');

    // 문장을 바꾼 직후 첫 확정 → 미리보기만, 저장 0건
    await panel.type('"완료"로 바꿔줘');
    await panel.click('확정');
    expect(panel.one.textContent).toBe('완료');
    expect(panel.items().filter((item) => item.kind === 'text_change')).toHaveLength(0);
    expect(document.querySelector('[data-preview-unsaved]')).not.toBeNull();

    // 한글 조합 중 확정 클릭 → 저장 안 함
    await settle(() => {
      panel.textarea().dispatchEvent(new Event('compositionstart', { bubbles: true }));
    });
    await panel.click('확정');
    expect(panel.items().filter((item) => item.kind === 'text_change')).toHaveLength(0);
    await settle(() => {
      panel.textarea().dispatchEvent(new Event('compositionend', { bubbles: true }));
    });

    // 두 번째 확정 → 저장됨
    await panel.click('확정');
    expect(panel.items().filter((item) => item.kind === 'text_change')).toHaveLength(1);
  });

  it('AI가 스타일을 만드는 중에 확정하면 글자만 저장되고 AI 결과는 뒤에 이어져 표시된다 (AC-43)', async () => {
    const panel = await setup();
    const releaseAi = panel.holdAi();
    await panel.preview('"시작"으로 바꿔줘, 살짝 흐리게');
    await flushMicrotasks();
    await panel.click('AI로 미리보기');
    await flushMicrotasks();
    expect(document.querySelector('[data-style-preview-llm="generating"]')).not.toBeNull();

    // 생성 중 확정 → 글자만 저장, 입력란에서 글자 구절 제거, 안내 표시, AI 계속 진행
    await panel.click('확정');
    expect(panel.items().filter((item) => item.kind === 'text_change')).toHaveLength(1);
    expect(panel.textarea().value).toBe('살짝 흐리게');
    expect(document.querySelector('[data-text-preview-notice]')).not.toBeNull();
    expect(panel.status()).toContain('글자만 저장했어요. 스타일은 결과가 나온 뒤 확정하세요');

    // AI 응답 도착 → 스타일만 적용되고 글자 항목은 그대로
    await releaseAi();
    await flushMicrotasks();
    expect(panel.one.style.opacity).toBe('0.5');
    expect(panel.one.textContent).toBe('시작');

    // 2차 확정 → 스타일이 확정되고 잔류 안내([data-text-preview-notice])가 사라진다
    await panel.click('확정');
    expect(panel.items().filter((item) => item.kind === 'text_change')).toHaveLength(1);
    expect(panel.items().find((item) => item.kind !== 'text_change')?.changes).toEqual(
      expect.arrayContaining([expect.objectContaining({ property: 'opacity', after: '0.5' })]),
    );
    expect(document.querySelector('[data-text-preview-notice]')).toBeNull();
    expect(panel.status()).not.toContain('글자만 저장했어요. 스타일은 결과가 나온 뒤 확정하세요');
    expect(panel.find('확정')?.disabled).toBe(true);
  });

  it('글자만 바꾸면 대비 경고가 없고, 글자+색은 색 경고 1회만 나오며 취소해도 확정 색 경고는 남는다 (FR-32 · AC-44)', async () => {
    const panel = await setup();
    panel.one.style.cssText = 'color: black; background-color: white; font-size: 16px';

    // 글자만 변경 → 대비 경고 0건
    await panel.preview('"시작"으로 바꿔줘');
    expect(document.querySelectorAll('[data-contrast-warning]')).toHaveLength(0);
    await panel.click('확정');
    expect(document.querySelectorAll('[data-contrast-warning]')).toHaveLength(0);

    // 글자 + 노란색 동시 변경 → 대비 경고 1건, 확정·전송 정상
    await panel.preview('"완료"로 바꿔줘, color: yellow');
    expect(document.querySelectorAll('[data-contrast-warning]')).toHaveLength(1);
    await panel.click('확정');
    expect(document.querySelectorAll('[data-contrast-warning]')).toHaveLength(1);

    // 새 글자 미리보기 후 취소해도 이미 확정한 노란색 경고는 유지된다
    await panel.preview('"다시"로 바꿔줘');
    await panel.click('미리보기 취소');
    expect(document.querySelectorAll('[data-contrast-warning]')).toHaveLength(1);

    // 입력란에 미확정 글자 구절이 남아 있으면 전송이 차단되고(AC-35), 비운 뒤 전송하면 스타일+글자 2건이 전송된다
    await panel.sendAll();
    expect(panel.sent).toHaveLength(0);
    await panel.type('');
    await panel.sendAll();
    expect(panel.sent).toHaveLength(2);
  });

  it('다중 인스턴스 확인 체크와 unknownAfterSync 재전송이 text_change 를 보존한다 (AC-16 · AC-29)', async () => {
    const panel = await setup({ instanceCount: 3 });
    await panel.confirm('"시작"으로 바꿔줘');
    const textItem = panel.items().find((item) => item.kind === 'text_change');
    expect(textItem?.textChange?.origin).toBe('list-data');
    expect(textItem?.instanceConfirmed).toBe(false);

    // 미확인 상태에서 전송 차단 → 체크 후 전송 성공
    await panel.sendAll();
    expect(panel.sent).toHaveLength(0);
    const checkbox = panel.instanceCheck();
    expect(checkbox).not.toBeNull();
    await settle(() => checkbox?.click());
    await panel.sendAll();
    expect(panel.sent).toHaveLength(1);

    // 재전송(resendOf)이 textChange 를 그대로 복사하고 textPhrase 는 복사하지 않는다
    const sentItem = panel.items().find((item) => item.kind === 'text_change');
    expect(sentItem).toBeDefined();
    if (sentItem !== undefined) {
      const cloned = resendOf({ ...sentItem, textPhrase: 'stale' });
      expect(cloned.kind).toBe('text_change');
      expect(cloned.textChange).toEqual(sentItem.textChange);
      expect(cloned.textPhrase).toBeUndefined();
    }
  });

  it('고른 요소를 알 수 없으면 적용 0건과 "요소를 다시 선택하세요"를 보인다 (FR-23 · AC-21)', async () => {
    const panel = await setup();
    // 분리된 요소로 교체해 pickedElement 가 연결 해제된 상황 재현
    const detached = document.createElement('button');
    detached.textContent = '가';
    rememberPickedElement(document, { pickId: 'pick-999', element: detached });
    panel.one.remove();
    await panel.preview('"시작"으로 바꿔줘');
    expect(panel.status()).toContain('요소를 다시 선택하세요');
  });

  it('취소한 미리보기의 글자를 A로 적으면 현재 글자와 달라 0건이다 (FR-7 · AC-7)', async () => {
    const panel = await setup();
    await panel.preview('"가"을 "시작"으로 바꿔줘');
    expect(panel.one.textContent).toBe('시작');
    await panel.click('미리보기 취소');
    expect(panel.one.textContent).toBe('가');

    await panel.preview('"시작"을 "완료"로 바꿔줘');
    expect(panel.one.textContent).toBe('가');
    expect(panel.status()).toContain('현재 글자("가")와 달라');
  });

  it('그대로 두기 구절은 글자 변경 없이 나머지 문장만 스타일로 넘긴다 (FR-5 · AC-5)', async () => {
    const panel = await setup();
    await panel.preview('"가"은 그대로 두고, color: red');
    expect(panel.one.textContent).toBe('가');
    expect(panel.one.style.color).toBe('red');
    await panel.click('확정');
    expect(panel.items().filter((item) => item.kind === 'text_change')).toHaveLength(0);
    expect(panel.items()[0]?.changes).toEqual(
      expect.arrayContaining([expect.objectContaining({ property: 'color', after: 'red' })]),
    );
  });

  it('다른 요소의 text_change 항목을 Undo/Remove 해도 현재 선택 요소의 활성 미리보기와 상태가 유지되고, 자신 항목 제거 시에만 원복된다 (FR-15 · FR-17 · AC-13)', async () => {
    const panel = await setup();
    const two = panel.page.querySelector('[data-cp-mount="i-two"]') as HTMLElement;
    const clickRowButton = async (changeId: string, label: string): Promise<void> => {
      const row = document.querySelector(`[data-change-id="${changeId}"]`);
      const button = Array.from(row?.querySelectorAll<HTMLButtonElement>('button') ?? []).find(
        (btn) => btn.textContent?.trim() === label,
      );
      expect(button).toBeDefined();
      await settle(() => button?.click());
      await flushMicrotasks();
    };

    // 1. 요소 A(one)에 글자 변경 저장 후, 요소 B(two)에서 글자 미리보기 활성화
    await panel.confirm('"저장A"로 바꿔줘');
    const itemA = panel.items().find((item) => item.kind === 'text_change');
    expect(itemA).toBeDefined();
    await panel.pick('two');
    await panel.preview('"임시B"로 바꿔줘');
    expect(two.textContent).toBe('임시B');
    expect(panel.status()).toContain('글자 미리보기 적용됨');

    // 2. 요소 A의 text_change 항목에 onUndo 실행 → 요소 B의 DOM 미리보기·상태 유지 및 확정 정상 저장
    await clickRowButton(itemA!.changeId, '되돌리기');
    expect(panel.items().some((item) => item.changeId === itemA!.changeId)).toBe(false);
    expect(two.textContent).toBe('임시B');
    expect(panel.status()).toContain('글자 미리보기 적용됨');
    await panel.click('확정');
    const itemB = panel.items().find((item) => item.kind === 'text_change');
    expect(itemB?.textChange).toEqual({ before: '나', after: '임시B', origin: 'unknown' });
    expect(two.textContent).toBe('임시B');

    // 3. 요소 A에 완료(terminal) text_change 항목이 있을 때 요소 B 미리보기 중 onRemove('닫기') 실행 → 요소 B 유지
    await panel.pick('one');
    await panel.confirm('"닫기대상A"로 바꿔줘');
    const itemA2 = panel
      .items()
      .find((item) => item.kind === 'text_change' && item.textChange?.before === '가');
    expect(itemA2).toBeDefined();
    await settle(() => {
      panel.store().dispatch({
        type: 'draft/add',
        item: { ...itemA2!, status: 'applied' },
      });
    });
    await panel.pick('two');
    expect(two.textContent).toBe('임시B');
    await panel.preview('"새미리보기B"로 바꿔줘');
    expect(two.textContent).toBe('새미리보기B');
    await clickRowButton(itemA2!.changeId, '닫기');
    expect(panel.items().some((item) => item.changeId === itemA2!.changeId)).toBe(false);
    expect(two.textContent).toBe('새미리보기B');
    expect(panel.status()).toContain('글자 미리보기 적용됨');

    // 4. 요소 B의 활성 미리보기 중 요소 B의 저장 항목을 Undo 하면 활성 미리보기는 유지되고, 이후 취소 시 삭제된 저장값이 아닌 원래 글자('나')로 돌아간다
    await clickRowButton(itemB!.changeId, '되돌리기');
    expect(panel.items().some((item) => item.changeId === itemB!.changeId)).toBe(false);
    expect(two.textContent).toBe('새미리보기B');
    await panel.click('미리보기 취소');
    expect(two.textContent).toBe('나');

    // 5. 요소 B 자신의 저장 항목만 있는 상태에서 Undo 하면 요소 B DOM 이 원래 글자('나')로 원복된다
    await panel.confirm('"저장B"로 바꿔줘');
    const itemB2 = panel.items().find((item) => item.kind === 'text_change');
    expect(itemB2).toBeDefined();
    expect(two.textContent).toBe('저장B');
    await clickRowButton(itemB2!.changeId, '되돌리기');
    expect(panel.items().some((item) => item.changeId === itemB2!.changeId)).toBe(false);
    expect(two.textContent).toBe('나');
  });

  it('전송된 text_change 항목의 비동기 Undo 가 409/실패해도 현재 선택 요소의 활성 미리보기를 원복하지 않는다 (FR-15)', async () => {
    const panel = await setup({
      deleteResult: { kind: 'error', status: 409, data: { error: 'claimed' } },
    });
    await panel.confirm('"전송됨"로 바꿔줘');
    await panel.sendAll();
    const pendingText = panel.items().find((item) => item.kind === 'text_change');
    expect(pendingText?.status).toBe('pending');
    expect(panel.one.textContent).toBe('가');

    // 같은 요소에서 새 활성 미리보기 진행 중 전송된 항목에 Undo 시도(409 실패)
    await panel.pick('one');
    await panel.preview('"유지할미리보기"로 바꿔줘');
    expect(panel.one.textContent).toBe('유지할미리보기');
    const row = document.querySelector(`[data-change-id="${pendingText!.changeId}"]`);
    const undoBtn = Array.from(row?.querySelectorAll<HTMLButtonElement>('button') ?? []).find(
      (btn) => btn.textContent?.trim() === '되돌리기',
    );
    expect(undoBtn).toBeDefined();
    await settle(() => undoBtn?.click());
    await flushMicrotasks();

    // 409 로 claimed 처리되며 활성 미리보기 DOM·상태는 그대로 유지된다
    expect(panel.items().find((item) => item.changeId === pendingText!.changeId)?.status).toBe(
      'claimed',
    );
    expect(panel.one.textContent).toBe('유지할미리보기');
    expect(panel.status()).toContain('글자 미리보기 적용됨');
  });

  it('상위 조상 언마운트 또는 동기 텍스트 변경 직후 confirm() 호출 시 저장하지 않고 풀림 안내를 표시한다 (FR-16 · AC-14 · AC-27)', async () => {
    // 1. 동기 textNode.data 변경 직후(마이크로태스크 전) 확정 클릭 → 저장 0건 & 앱 글자 보존
    const panel1 = await setup();
    await panel1.preview('"시작"으로 바꿔줘');
    expect(panel1.one.textContent).toBe('시작');
    const textNode = panel1.one.firstChild as Text;
    await settle(() => {
      textNode.data = '외부변경';
      panel1.find('확정')?.click();
    });
    expect(panel1.items().filter((item) => item.kind === 'text_change')).toHaveLength(0);
    expect(textNode.data).toBe('외부변경');
    expect(panel1.status()).toContain('화면이 다시 그려져 미리보기가 풀렸습니다');

    // 2. 상위 조상(<main>, panel.one 의 조부모) 언마운트 직후 확정 클릭 → 저장 0건 & 풀림 안내
    cleanupPanel();
    stubCanvasColors();
    const panel2 = await setup();
    await panel2.preview('"시작"으로 바꿔줘');
    expect(panel2.one.textContent).toBe('시작');
    await settle(() => {
      panel2.page.remove();
      panel2.find('확정')?.click();
    });
    expect(panel2.items().filter((item) => item.kind === 'text_change')).toHaveLength(0);
    expect(panel2.status()).toContain('화면이 다시 그려져 미리보기가 풀렸습니다');

    // 3. 상위 조상 언마운트 후 마이크로태스크 경과 시에도 MutationObserver 로 풀림 안내 발화 및 확정 차단
    cleanupPanel();
    stubCanvasColors();
    const panel3 = await setup();
    await panel3.preview('"시작"으로 바꿔줘');
    await flushMicrotasks();
    await settle(() => {
      panel3.page.remove();
    });
    await flushMicrotasks();
    expect(panel3.status()).toContain('화면이 다시 그려져 미리보기가 풀렸습니다');
    await panel3.click('확정');
    expect(panel3.items().filter((item) => item.kind === 'text_change')).toHaveLength(0);
  });
});

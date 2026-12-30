import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applyTextPreview,
  inspectTextTarget,
  isTextPreviewActive,
  isTextPreviewIntact,
  readOriginalCoreText,
  revertTextPreview,
  showSavedTextPreview,
} from './text-preview';

afterEach(() => {
  revertTextPreview(document, 'original');
  document.body.replaceChildren();
});

const flushMicrotasks = async (): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, 0));
};

describe('text-preview (INT-20261225-011038 Step 6)', () => {
  it('rejects input/textarea/select without reading value or placeholder (FR-9 · AC-9)', () => {
    for (const tag of ['input', 'textarea', 'select'] as const) {
      const el = document.createElement(tag);
      const valueSpy = vi.fn(() => 'secret');
      const placeholderSpy = vi.fn(() => 'secret-ph');
      Object.defineProperty(el, 'value', { get: valueSpy, configurable: true });
      Object.defineProperty(el, 'placeholder', { get: placeholderSpy, configurable: true });
      document.body.append(el);

      const result = inspectTextTarget(el);
      expect(result).toEqual({
        ok: false,
        reason: 'input-not-supported',
        message: '입력란의 글자는 바꿀 수 없습니다',
      });
      expect(valueSpy).not.toHaveBeenCalled();
      expect(placeholderSpy).not.toHaveBeenCalled();
    }
  });

  it('skips SVG text nodes and preserves the exact SVG icon node identity (FR-8 · FR-14 · AC-8)', () => {
    const button = document.createElement('button');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
    title.append(document.createTextNode('아이콘 설명'));
    svg.append(title);
    const label = document.createTextNode('  로그인  ');
    button.append(svg, label);
    document.body.append(button);

    const applied = applyTextPreview(document, { element: button, after: '시작하기' });
    expect(applied).toEqual({ ok: true, before: '로그인', after: '시작하기', origin: 'unknown' });
    expect(button.firstElementChild).toBe(svg);
    expect(label.data).toBe('  시작하기  ');
    expect(readOriginalCoreText(document, button)).toBe('로그인');

    expect(revertTextPreview(document, 'cancel')).toBe(true);
    expect(button.firstElementChild).toBe(svg);
    expect(label.data).toBe('  로그인  ');
  });

  it('rejects elements with 0 or 2+ non-whitespace text nodes and >500-char text (FR-8 · FR-11 · AC-8)', () => {
    const empty = document.createElement('div');
    empty.append(document.createTextNode('   '));
    document.body.append(empty);
    expect(inspectTextTarget(empty)).toMatchObject({ ok: false, reason: 'no-text-node' });

    const multi = document.createElement('p');
    multi.append(document.createTextNode('안녕 '), document.createElement('strong'));
    (multi.lastChild as HTMLElement).append(document.createTextNode('홍길동'));
    multi.append(document.createTextNode('님'));
    document.body.append(multi);
    expect(inspectTextTarget(multi)).toMatchObject({ ok: false, reason: 'multiple-text-nodes' });

    const long = document.createElement('p');
    long.append(document.createTextNode('가'.repeat(501)));
    document.body.append(long);
    expect(inspectTextTarget(long)).toMatchObject({ ok: false, reason: 'too-long' });
  });

  it('renders tag-like strings purely as text without creating child elements (FR-13 · AC-12)', () => {
    const button = document.createElement('button');
    button.append(document.createTextNode('로그인'));
    document.body.append(button);

    const applied = applyTextPreview(document, { element: button, after: '<b>로그인</b>' });
    expect(applied).toMatchObject({ ok: true, after: '<b>로그인</b>' });
    expect(button.children).toHaveLength(0);
    expect(button.textContent).toBe('<b>로그인</b>');
  });

  it('detects list-data origin via instanceCount >= 2 or React fiber key within 4 levels (FR-18 · AC-15)', () => {
    const plain = document.createElement('button');
    plain.append(document.createTextNode('항목'));
    document.body.append(plain);
    expect(inspectTextTarget(plain)).toMatchObject({ ok: true, origin: 'unknown' });
    expect(inspectTextTarget(plain, { instanceCount: 2 })).toMatchObject({
      ok: true,
      origin: 'list-data',
    });

    const keyed = document.createElement('span');
    keyed.append(document.createTextNode('사과'));
    (keyed as unknown as Record<string, unknown>)['__reactFiber$test'] = {
      key: null,
      return: { key: 'item-1', return: null },
    };
    document.body.append(keyed);
    expect(inspectTextTarget(keyed)).toMatchObject({ ok: true, origin: 'list-data' });
  });

  it('restores saved text on cancel and original text on original mode (FR-15 · FR-24 · AC-24)', () => {
    const button = document.createElement('button');
    button.append(document.createTextNode('로그인'));
    document.body.append(button);

    showSavedTextPreview(document, { element: button, after: '시작하기' });
    expect(button.textContent).toBe('시작하기');

    applyTextPreview(document, { element: button, after: '가입하기', savedAfter: '시작하기' });
    expect(button.textContent).toBe('가입하기');

    expect(revertTextPreview(document, 'cancel')).toBe(true);
    expect(button.textContent).toBe('시작하기');

    expect(revertTextPreview(document, 'original')).toBe(true);
    expect(button.textContent).toBe('로그인');
  });

  it('detects external app text rewrite (even same value) and never overwrites on cancel (FR-15 · FR-16 · AC-13 · AC-14)', async () => {
    const button = document.createElement('button');
    const textNode = document.createTextNode('로그인');
    button.append(textNode);
    document.body.append(button);

    const onExternalReset = vi.fn();
    applyTextPreview(document, { element: button, after: '시작하기', onExternalReset });
    await flushMicrotasks();
    // 자기 변경은 감지하지 않는다.
    expect(onExternalReset).not.toHaveBeenCalled();

    // 앱이 다른 글자로 바꾸면 즉시 해제한다.
    expect(isTextPreviewActive(document)).toBe(true);
    textNode.data = '앱이 바꾼 글자';
    await flushMicrotasks();
    expect(onExternalReset).toHaveBeenCalledTimes(1);
    expect(isTextPreviewActive(document)).toBe(false);
    expect(revertTextPreview(document, 'cancel')).toBe(false);
    expect(textNode.data).toBe('앱이 바꾼 글자');
  });

  it('detects external rewrite even when the app writes the exact same preview string (FR-16 · AC-14)', async () => {
    const button = document.createElement('button');
    const textNode = document.createTextNode('로그인');
    button.append(textNode);
    document.body.append(button);

    const onExternalReset = vi.fn();
    applyTextPreview(document, { element: button, after: '시작하기', onExternalReset });
    await flushMicrotasks();
    expect(onExternalReset).not.toHaveBeenCalled();
    expect(isTextPreviewActive(document)).toBe(true);

    // 앱이 현재 미리보기 값과 같은 문자열을 다시 써도 외부 변경으로 감지해 해제하고 재덮어쓰지 않는다.
    textNode.data = '시작하기';
    await flushMicrotasks();
    expect(onExternalReset).toHaveBeenCalledTimes(1);
    expect(isTextPreviewActive(document)).toBe(false);
    expect(revertTextPreview(document, 'cancel')).toBe(false);
    expect(textNode.data).toBe('시작하기');
  });

  it('detects text node removal and element remount with same text (FR-16 · AC-14)', async () => {
    // 1. 요소 내부 텍스트 노드 교체
    const button = document.createElement('button');
    const textNode = document.createTextNode('로그인');
    button.append(textNode);
    document.body.append(button);

    const onNodeReset = vi.fn();
    applyTextPreview(document, { element: button, after: '시작하기', onExternalReset: onNodeReset });
    await flushMicrotasks();
    expect(isTextPreviewActive(document)).toBe(true);

    textNode.remove();
    button.append(document.createTextNode('로그인'));
    await flushMicrotasks();
    expect(onNodeReset).toHaveBeenCalledTimes(1);
    expect(isTextPreviewActive(document)).toBe(false);
    expect(button.textContent).toBe('로그인');

    // 2. 요소 자체 교체(React key 리마운트)
    const onRemountReset = vi.fn();
    applyTextPreview(document, {
      element: button,
      after: '시작하기',
      onExternalReset: onRemountReset,
    });
    await flushMicrotasks();
    expect(isTextPreviewActive(document)).toBe(true);

    const remounted = document.createElement('button');
    remounted.append(document.createTextNode('로그인'));
    button.replaceWith(remounted);
    await flushMicrotasks();
    expect(onRemountReset).toHaveBeenCalledTimes(1);
    expect(isTextPreviewActive(document)).toBe(false);
    expect(revertTextPreview(document, 'cancel')).toBe(false);
    expect(remounted.textContent).toBe('로그인');
  });

  it('does not overwrite synchronously changed app text during revert (AC-13)', () => {
    const button = document.createElement('button');
    const textNode = document.createTextNode('로그인');
    button.append(textNode);
    document.body.append(button);

    applyTextPreview(document, { element: button, after: '시작하기' });
    expect(isTextPreviewIntact(document, button)).toBe(true);
    textNode.data = '서버 갱신';
    // 마이크로태스크 전에도 동기적으로 무결성 깨짐을 감지한다.
    expect(isTextPreviewIntact(document, button)).toBe(false);
    expect(revertTextPreview(document, 'cancel')).toBe(false);
    expect(textNode.data).toBe('서버 갱신');
  });

  it('detects higher ancestor unmount/replaceWith via full ancestor chain and synchronous intact check (FR-16 · AC-14)', async () => {
    // 1. 조부모(grandparent) remove() 감지
    const grandparent = document.createElement('section');
    const parent = document.createElement('div');
    const button = document.createElement('button');
    button.append(document.createTextNode('로그인'));
    parent.append(button);
    grandparent.append(parent);
    document.body.append(grandparent);

    const onRemoveReset = vi.fn();
    applyTextPreview(document, {
      element: button,
      after: '시작하기',
      onExternalReset: onRemoveReset,
    });
    await flushMicrotasks();
    expect(isTextPreviewIntact(document, button)).toBe(true);

    grandparent.remove();
    expect(isTextPreviewIntact(document, button)).toBe(false);
    await flushMicrotasks();
    expect(onRemoveReset).toHaveBeenCalledTimes(1);
    expect(isTextPreviewActive(document)).toBe(false);

    // 2. 조부모(grandparent) replaceWith() 감지
    const card = document.createElement('article');
    const actions = document.createElement('div');
    const btn2 = document.createElement('button');
    btn2.append(document.createTextNode('로그인'));
    actions.append(btn2);
    card.append(actions);
    document.body.append(card);

    const onReplaceReset = vi.fn();
    applyTextPreview(document, {
      element: btn2,
      after: '시작하기',
      onExternalReset: onReplaceReset,
    });
    await flushMicrotasks();
    expect(isTextPreviewIntact(document, btn2)).toBe(true);

    const replacement = document.createElement('article');
    replacement.textContent = '로그인';
    card.replaceWith(replacement);
    expect(isTextPreviewIntact(document, btn2)).toBe(false);
    await flushMicrotasks();
    expect(onReplaceReset).toHaveBeenCalledTimes(1);
    expect(isTextPreviewActive(document)).toBe(false);
    expect(replacement.textContent).toBe('로그인');
  });
});

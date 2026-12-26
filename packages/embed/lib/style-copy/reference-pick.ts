import { isOwnOverlayElement } from '../overlay/pick-guard';
import { defaultTimers } from '../messages/runtime';
import type { StyleReferenceRequest, StyleReferenceResultPayload } from '../messages/types';
import { resolveSingleTarget } from '../preview/inline-style';
import { PREVIEW_ATTR } from '../preview/rule';
import { resolveTargetElements } from '../preview/targets';
import type { PreviewEntry } from '../preview/engine';
import { collectStyleDiff, collectStyleReference } from './collect-style-diff';

// INT-20261225-011037 FR-2~FR-4 — 기준 요소 고르기와 읽기 대기(페이지 쪽).

const POLL_MS = 100;
const HOVER_WAIT_POLLS = 50;

export type ReferencePickDeps = {
  readonly doc: Document;
  readonly previewEntries: () => readonly PreviewEntry[];
  readonly send: (payload: StyleReferenceResultPayload) => void;
  /** 읽기를 기다리는 동안 Escape 로 그만뒀을 때. */
  readonly onCancel: () => void;
};

export type ReferencePick = {
  begin(request: StyleReferenceRequest): void;
  /** 고르는 중(요소를 고른 뒤 읽기를 기다리는 동안은 false). */
  isPicking(): boolean;
  pick(element: Element | null): void;
  end(): void;
};

/** 고른 직후에는 마우스가 위에 있어 hover·전환 중인 값이 읽힌다(비교할 선택 요소도 같다). */
const isSettling = (element: Element): boolean =>
  element.matches(':hover, :active') ||
  (element.getAnimations?.() ?? []).some(
    (animation) => 'transitionProperty' in animation && animation.playState === 'running',
  );

export const createReferencePick = ({
  doc,
  previewEntries,
  send,
  onCancel,
}: ReferencePickDeps): ReferencePick => {
  let request: StyleReferenceRequest | null = null;
  let timer: unknown = null;

  // Pick 은 click 만 막으므로 누르는 순간 버튼에 포커스가 가 :focus 스타일이 섞인다.
  const onMouseDown = (event: Event): void => {
    if (!(event.target instanceof Element && isOwnOverlayElement(event.target))) {
      event.preventDefault();
    }
  };

  const stopPicking = (): void => {
    request = null;
    doc.removeEventListener('mousedown', onMouseDown, true);
  };

  // 고른 뒤에는 Pick 컨트롤러가 꺼져 있어 Escape 를 직접 받는다. 막아 두면 패널은 닫히지 않는다.
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.isTrusted && event.key === 'Escape' && !event.isComposing) {
      event.preventDefault();
      end();
      onCancel();
    }
  };

  const end = (): void => {
    stopPicking();
    doc.removeEventListener('keydown', onKeyDown, true);
    defaultTimers.clearTimeout(timer);
  };

  const read = (target: StyleReferenceRequest, element: Element, polls: number): void => {
    const { changeId } = target;
    const [self] = selvesOf(target);
    if (self === undefined || !element.isConnected) {
      end();
      send({ ok: false, changeId, reason: 'not-found' });
      return;
    }
    if (isSettling(element) || isSettling(self)) {
      if (polls === HOVER_WAIT_POLLS) {
        send({ ok: false, changeId, reason: 'hover-wait' });
      }
      wait(target, element, polls + 1);
      return;
    }
    end();
    const marks = (element.getAttribute(PREVIEW_ATTR) ?? '').split(/\s+/);
    const shown = previewEntries().filter((entry) => entry.enabled && entry.cssRule !== '');
    const previewed = shown.some((entry) => marks.includes(entry.changeId));
    const hidden = shown.some((entry) => entry.changeId === changeId) ? [] : target.edited;
    send({
      ok: true,
      changeId,
      groups: collectStyleDiff(self, element, hidden),
      reference: collectStyleReference(doc, element, previewed),
      differentKind: self.tagName !== element.tagName,
    });
  };

  const wait = (target: StyleReferenceRequest, element: Element, polls: number): void => {
    timer = defaultTimers.setTimeout(() => read(target, element, polls), POLL_MS);
  };

  /** 목록 요소처럼 선택이 여러 개를 가리키면 모두 선택 요소로 본다. */
  const selvesOf = ({ targets, documentTarget }: StyleReferenceRequest): readonly Element[] => {
    const self = resolveSingleTarget(doc, {
      target: targets,
      ...(documentTarget === undefined ? {} : { documentTarget }),
    });
    return typeof self === 'string' ? resolveTargetElements(doc, targets) : [self];
  };

  return {
    begin(next) {
      end();
      request = next;
      doc.addEventListener('mousedown', onMouseDown, true);
    },
    isPicking: () => request !== null,
    pick(element) {
      const target = request;
      stopPicking();
      if (target === null) {
        return;
      }
      if (element !== null && selvesOf(target).includes(element)) {
        send({ ok: false, changeId: target.changeId, reason: 'same-element' });
      } else if (element === null) {
        send({ ok: false, changeId: target.changeId, reason: 'not-found' });
      } else {
        doc.addEventListener('keydown', onKeyDown, true);
        wait(target, element, 1);
      }
    },
    end,
  };
};

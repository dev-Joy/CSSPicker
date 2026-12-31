import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import type { EmbedDock } from '../config';
import {
  FLOATING_DRAG_THRESHOLD_PX,
  clampFloatingPosition,
  clearFloatingPosition,
  loadFloatingPosition,
  saveFloatingPosition,
  type FloatingPanelPosition,
  type ViewportSize,
} from './floating-position';

const INTERACTIVE_CONTROL_SELECTOR =
  'button, a, input, select, textarea, [role="button"], [data-cp-embed-dock], [data-cp-embed-collapse]';

const isInteractiveTarget = (target: EventTarget | null, boundary: HTMLElement): boolean => {
  const element =
    target instanceof Element ? target : target instanceof Node ? target.parentElement : null;
  if (element === null) {
    return false;
  }
  const matched = element.closest(INTERACTIVE_CONTROL_SELECTOR);
  return matched !== null && boundary.contains(matched);
};

type DragSession = {
  readonly pointerId: number;
  readonly handleEl: HTMLElement;
  readonly startClientX: number;
  readonly startClientY: number;
  readonly startLeft: number;
  readonly startTop: number;
  readonly panelWidth: number;
  readonly panelHeight: number;
  active: boolean;
  lastPosition: FloatingPanelPosition | null;
  cleanup: () => void;
};

export type UseFloatingDragOptions = {
  readonly dock: EmbedDock;
  readonly open: boolean;
  readonly panelRef: RefObject<HTMLElement | null>;
};

export type UseFloatingDragResult = {
  readonly position: FloatingPanelPosition | null;
  readonly dragging: boolean;
  readonly panelStyle: CSSProperties | undefined;
  readonly handlePointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
  readonly handleDoubleClick: (event: ReactMouseEvent<HTMLElement>) => void;
};

export function useFloatingDrag({
  dock,
  open,
  panelRef,
}: UseFloatingDragOptions): UseFloatingDragResult {
  const [position, setPosition] = useState<FloatingPanelPosition | null>(() =>
    loadFloatingPosition(),
  );
  const [dragging, setDragging] = useState(false);

  const positionRef = useRef<FloatingPanelPosition | null>(position);
  const dragRef = useRef<DragSession | null>(null);

  const updatePosition = useCallback((next: FloatingPanelPosition | null) => {
    positionRef.current = next;
    setPosition(next);
  }, []);

  const stopDrag = useCallback((commit: boolean) => {
    const session = dragRef.current;
    if (session === null) {
      return;
    }
    dragRef.current = null;
    session.cleanup();
    if (typeof session.handleEl.releasePointerCapture === 'function') {
      try {
        session.handleEl.releasePointerCapture(session.pointerId);
      } catch {
        // 포인터 캡처 미지원·이미 해제된 환경은 무시한다.
      }
    }
    if (session.active) {
      setDragging(false);
      if (commit && session.lastPosition !== null) {
        saveFloatingPosition(session.lastPosition);
      }
    }
  }, []);

  const clampCurrentPosition = useCallback(() => {
    const current = positionRef.current;
    const panel = panelRef.current;
    if (current === null || panel === null) {
      return;
    }
    const rect = panel.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }
    const clamped = clampFloatingPosition(
      current,
      { width: rect.width, height: rect.height },
      { width: window.innerWidth, height: window.innerHeight },
    );
    if (clamped.x !== current.x || clamped.y !== current.y) {
      updatePosition(clamped);
      saveFloatingPosition(clamped);
    }
  }, [panelRef, updatePosition]);

  useLayoutEffect(() => {
    if (dock !== 'floating' || !open) {
      stopDrag(false);
      return;
    }
    clampCurrentPosition();
  }, [dock, open, clampCurrentPosition, stopDrag]);

  useEffect(() => {
    if (dock !== 'floating' || !open) {
      return;
    }
    const onResize = (): void => {
      clampCurrentPosition();
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
    };
  }, [dock, open, clampCurrentPosition]);

  useEffect(
    () => () => {
      stopDrag(false);
    },
    [stopDrag],
  );

  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (dock !== 'floating' || !open) {
        return;
      }
      if (event.pointerType === 'mouse' && event.button !== 0) {
        return;
      }
      if (isInteractiveTarget(event.target, event.currentTarget)) {
        return;
      }
      const panel = panelRef.current;
      if (panel === null) {
        return;
      }

      stopDrag(false);
      const rect = panel.getBoundingClientRect();
      const handleEl = event.currentTarget;
      const pointerId = event.pointerId;

      const onPointerMove = (moveEvent: PointerEvent): void => {
        const session = dragRef.current;
        if (session === null || moveEvent.pointerId !== session.pointerId) {
          return;
        }
        const dx = moveEvent.clientX - session.startClientX;
        const dy = moveEvent.clientY - session.startClientY;
        if (!session.active) {
          if (Math.hypot(dx, dy) < FLOATING_DRAG_THRESHOLD_PX) {
            return;
          }
          session.active = true;
          setDragging(true);
          if (typeof session.handleEl.setPointerCapture === 'function') {
            try {
              session.handleEl.setPointerCapture(session.pointerId);
            } catch {
              // 포인터 캡처 미지원·실패 환경에서는 window 리스너로 드래그를 완료한다.
            }
          }
        }
        const currentRect = panelRef.current?.getBoundingClientRect();
        const panelSize: ViewportSize = {
          width:
            currentRect !== undefined && currentRect.width > 0
              ? currentRect.width
              : session.panelWidth,
          height:
            currentRect !== undefined && currentRect.height > 0
              ? currentRect.height
              : session.panelHeight,
        };
        const next = clampFloatingPosition(
          {
            x: Math.round(session.startLeft + dx),
            y: Math.round(session.startTop + dy),
          },
          panelSize,
          { width: window.innerWidth, height: window.innerHeight },
        );
        session.lastPosition = next;
        updatePosition(next);
      };

      const onPointerUp = (upEvent: PointerEvent): void => {
        if (dragRef.current === null || upEvent.pointerId !== dragRef.current.pointerId) {
          return;
        }
        stopDrag(true);
      };

      const onPointerCancel = (cancelEvent: PointerEvent): void => {
        if (dragRef.current === null || cancelEvent.pointerId !== dragRef.current.pointerId) {
          return;
        }
        stopDrag(false);
      };

      const onWindowBlur = (): void => {
        stopDrag(false);
      };

      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerCancel);
      window.addEventListener('blur', onWindowBlur);

      dragRef.current = {
        pointerId,
        handleEl,
        startClientX: event.clientX,
        startClientY: event.clientY,
        startLeft: rect.left,
        startTop: rect.top,
        panelWidth: rect.width,
        panelHeight: rect.height,
        active: false,
        lastPosition: null,
        cleanup: () => {
          window.removeEventListener('pointermove', onPointerMove);
          window.removeEventListener('pointerup', onPointerUp);
          window.removeEventListener('pointercancel', onPointerCancel);
          window.removeEventListener('blur', onWindowBlur);
        },
      };
    },
    [dock, open, panelRef, stopDrag, updatePosition],
  );

  const handleDoubleClick = useCallback(
    (event: ReactMouseEvent<HTMLElement>) => {
      if (dock !== 'floating' || !open) {
        return;
      }
      if (isInteractiveTarget(event.target, event.currentTarget)) {
        return;
      }
      stopDrag(false);
      updatePosition(null);
      clearFloatingPosition();
    },
    [dock, open, stopDrag, updatePosition],
  );

  const panelStyle = useMemo<CSSProperties | undefined>(
    () =>
      dock === 'floating' && position !== null
        ? {
            left: `${position.x}px`,
            top: `${position.y}px`,
            right: 'auto',
            bottom: 'auto',
          }
        : undefined,
    [dock, position],
  );

  return {
    position,
    dragging,
    panelStyle,
    handlePointerDown,
    handleDoubleClick,
  };
}

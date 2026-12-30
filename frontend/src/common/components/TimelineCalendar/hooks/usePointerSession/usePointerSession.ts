import { useCallback, useEffect, useRef, useState } from 'react';

const POINTER_THRESHOLD = 10;

type PointerSessionType = 'item-move' | 'item-resize';
type PointerSessionCancelReason =
  | 'document-hidden'
  | 'pointer-cancel'
  | 'replaced-after-capture-loss'
  | 'unmount'
  | 'window-blur';

interface PointerSessionOptions {
  // Pointer identity and capture
  type: PointerSessionType;
  pointerId: number;
  captureElement: HTMLElement;

  // Activation threshold
  startX: number;
  startY: number;
  axis?: 'both' | 'horizontal';

  // Interaction lifecycle
  onActivate: (event: PointerEvent) => void;
  onMove: (event: PointerEvent) => void;
  onEnd: (event: PointerEvent) => void;
  onCancel: (reason: PointerSessionCancelReason) => void;
  onFrame?: () => void;
}

interface ActivePointerSession extends PointerSessionOptions {
  active: boolean;
  captureLost: boolean;
}

export type StartPointerSession = (options: PointerSessionOptions) => boolean;

/**
 * Runs one calendar move or resize from pointer-down through activation, recovery, and cleanup.
 * A session activates after 10 pixels of travel and then runs onFrame every animation frame while the
 * viewport holds the pointer. Losing capture pauses frames until the next held move recaptures it.
 * Pointer cancel, window blur, a hidden document, or unmount cancel the session; pointerup cleans up before onEnd.
 * This hook and the capture viewport must stay mounted while a session runs; the source item may
 * unmount during virtualization.
 * @returns activeType, startPointerSession (false while another session holds the pointer, unless that
 * session lost capture), and helpers that ignore the click ending a drag.
 * @example startPointerSession({ type: 'item-move', startX: 100, startY: 100, ... }) // a move to (110, 100) calls onActivate, then onMove
 */
export function usePointerSession() {
  const sessionRef = useRef<ActivePointerSession | null>(null);
  const animationFrameRef = useRef<number | undefined>(undefined);
  const suppressClickRef = useRef(false);
  const suppressClickTimerRef = useRef<number | undefined>(undefined);

  const [activeType, setActiveType] = useState<PointerSessionType | null>(null);

  /**
   * Stops the animation-frame loop if it is running.
   * @example stopFrames() // no further onFrame calls until frames restart
   */
  const stopFrames = useCallback(() => {
    if (animationFrameRef.current === undefined) return;

    cancelAnimationFrame(animationFrameRef.current);
    animationFrameRef.current = undefined;
  }, []);

  /**
   * Ends a session without onEnd, releasing its pointer and reporting why.
   * @example cancelSession(session, 'window-blur') // calls onCancel('window-blur')
   */
  const cancelSession = useCallback((
    session: ActivePointerSession,
    reason: PointerSessionCancelReason,
  ) => {
    if (sessionRef.current === session) sessionRef.current = null;

    stopFrames();
    setActiveType(null);

    releasePointer(session);
    session.onCancel(reason);
  }, [stopFrames]);

  /**
   * Claims the pointer for a new session, first cancelling one that lost capture.
   * Returns false while another session still holds the pointer.
   * @example startPointerSession(options) // false during another active drag
   */
  const startPointerSession = useCallback((options: PointerSessionOptions) => {
    const current = sessionRef.current;

    if (current?.captureLost) cancelSession(current, 'replaced-after-capture-loss');
    if (sessionRef.current) return false;

    sessionRef.current = {
      ...options,
      active: false,
      captureLost: false,
    };

    return true;
  }, [cancelSession]);

  /**
   * Ignores the click the browser fires right after a drag ends, until the current task finishes.
   * @example suppressNextClick() // isClickSuppressed() is true until the next task
   */
  const suppressNextClick = useCallback(() => {
    suppressClickRef.current = true;
    window.clearTimeout(suppressClickTimerRef.current);
    suppressClickTimerRef.current = window.setTimeout(() => { suppressClickRef.current = false; }, 0);
  }, []);

  /**
   * Reports whether the click ending a drag should be ignored.
   * @example if (isClickSuppressed()) return;
   */
  const isClickSuppressed = useCallback(() => suppressClickRef.current, []);

  useEffect(function mount() {
    /**
     * Activates the session after the 10-pixel threshold, recaptures the pointer when needed, and forwards the move.
     * @example A held mouse moving from (100, 100) to (110, 100) calls onActivate, then onMove.
     */
    function handleMove(event: PointerEvent) {
      const session = sessionRef.current;

      if (!session || event.pointerId !== session.pointerId) return;
      // A retained session must not recapture a mouse that has already been released.
      if (isReleasedMousePointer(event)) return;
      if (!session.active && !hasCrossedPointerThreshold(session, event)) return;

      event.preventDefault();

      if (!session.active || session.captureLost) {
        session.captureLost = !tryCapturePointer(session.captureElement, event.pointerId);
        if (!session.captureLost && animationFrameRef.current === undefined) {
          animationFrameRef.current = requestAnimationFrame(runFrame);
        }
      }

      if (!session.active) {
        session.active = true;
        setActiveType(session.type);
        session.onActivate(event);
      }

      session.onMove(event);
    }

    /**
     * Calls onFrame and schedules the next frame until the session ends.
     * @example Holding a drag near an edge autoscrolls once per animation frame.
     */
    function runFrame() {
      const session = sessionRef.current;

      if (!session) {
        animationFrameRef.current = undefined;
        return;
      }

      session.onFrame?.();
      animationFrameRef.current = requestAnimationFrame(runFrame);
    }

    /**
     * Pauses frames when the viewport loses pointer capture, keeping the session for the next held move.
     * @example A capture loss stops autoscroll until the pointer moves again.
     */
    function handleCaptureLoss(event: PointerEvent) {
      const session = sessionRef.current;

      if (session?.pointerId === event.pointerId && event.target === session.captureElement) {
        // Keep the workflow alive across transient capture loss; the next held move retries.
        session.captureLost = true;
        stopFrames();
      }
    }

    /**
     * Finishes the session on pointerup, releasing the pointer before onEnd.
     * @example Releasing the mouse calls onEnd with the pointerup event.
     */
    function handleEnd(event: PointerEvent) {
      const session = sessionRef.current;

      if (!session || event.pointerId !== session.pointerId) return;

      sessionRef.current = null;
      stopFrames();
      setActiveType(null);

      releasePointer(session);
      session.onEnd(event);
    }

    /**
     * Cancels the session when the browser cancels its pointer.
     * @example A pointercancel calls onCancel('pointer-cancel').
     */
    function handlePointerCancel(event: PointerEvent) {
      const session = sessionRef.current;

      if (!session || event.pointerId !== session.pointerId) return;

      cancelSession(session, 'pointer-cancel');
    }

    /**
     * Cancels the session when the window loses focus.
     * @example Switching windows mid-drag calls onCancel('window-blur').
     */
    function handleWindowBlur() {
      const session = sessionRef.current;

      if (session) cancelSession(session, 'window-blur');
    }

    /**
     * Cancels the session when the document becomes hidden.
     * @example Switching tabs mid-drag calls onCancel('document-hidden').
     */
    function handleDocumentVisibilityChange() {
      const session = sessionRef.current;

      if (session && document.visibilityState === 'hidden') {
        cancelSession(session, 'document-hidden');
      }
    }

    window.addEventListener('pointermove', handleMove, { passive: false });
    // Finish before target handlers can release capture and trigger recovery.
    window.addEventListener('pointerup', handleEnd, true);
    window.addEventListener('pointercancel', handlePointerCancel, true);
    window.addEventListener('lostpointercapture', handleCaptureLoss);
    window.addEventListener('blur', handleWindowBlur);
    document.addEventListener('visibilitychange', handleDocumentVisibilityChange);

    return function unmount() {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleEnd, true);
      window.removeEventListener('pointercancel', handlePointerCancel, true);
      window.removeEventListener('lostpointercapture', handleCaptureLoss);
      window.removeEventListener('blur', handleWindowBlur);
      document.removeEventListener('visibilitychange', handleDocumentVisibilityChange);
      window.clearTimeout(suppressClickTimerRef.current);

      const session = sessionRef.current;

      if (!session) return;

      cancelSession(session, 'unmount');
    };
  }, [cancelSession, stopFrames]);

  return { activeType, startPointerSession, suppressNextClick, isClickSuppressed };
}

/**
 * Detects a mouse whose buttons were released outside the window, where no pointerup arrives.
 * @param event - Latest pointer event for the session.
 * @example isReleasedMousePointer(mouseMoveWithNoButtons) // true
 */
function isReleasedMousePointer(event: PointerEvent) {
  return event.pointerType === 'mouse' && event.buttons === 0;
}

/**
 * Checks whether the pointer moved far enough (10px) from its start to begin a drag.
 * Horizontal sessions measure only horizontal travel; others measure straight-line distance.
 * @param session - Active session with its starting coordinates and axis.
 * @param event - Latest pointer event.
 * @example hasCrossedPointerThreshold(horizontalSessionAt0, moveToX12) // true
 */
function hasCrossedPointerThreshold(session: ActivePointerSession, event: PointerEvent) {
  return session.axis === 'horizontal'
    ? Math.abs(event.clientX - session.startX) >= POINTER_THRESHOLD
    : Math.hypot(event.clientX - session.startX, event.clientY - session.startY) >= POINTER_THRESHOLD;
}

/**
 * Captures a pointer on an element so moves outside it keep reaching the session.
 * @param element - Element that should receive the pointer's events.
 * @param pointerId - Pointer to capture.
 * @returns Whether the browser confirmed the capture; failures return false instead of throwing.
 * @example tryCapturePointer(itemElement, event.pointerId) // true
 */
function tryCapturePointer(element: HTMLElement, pointerId: number) {
  try {
    element.setPointerCapture(pointerId);
    return element.hasPointerCapture(pointerId);
  } catch {
    return false;
  }
}

/**
 * Releases the session's pointer capture, ignoring pointers the browser already released.
 * @param session - Session holding the capture element and pointer id.
 * @example releasePointer(session)
 */
function releasePointer(session: ActivePointerSession) {
  try {
    session.captureElement.releasePointerCapture(session.pointerId);
  } catch {
    // The browser may have already released this pointer.
  }
}

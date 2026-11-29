import { useEffect, useRef, useState } from 'react';

export interface VisualViewportState {
  height: number;
  width: number;
  offsetTop: number;
  isKeyboardVisible: boolean;
  keyboardHeight: number;
}

/**
 * Tracks the actually visible viewport in Safari, installed iOS PWAs and
 * Android browsers. Never fights the browser's own focus scrolling: when the
 * keyboard opens, only reveal a focused control if it is genuinely obscured.
 */
export function useVisualViewport(): VisualViewportState {
  const [state, setState] = useState<VisualViewportState>(() => {
    if (typeof window === 'undefined') {
      return { height: 0, width: 0, offsetTop: 0, isKeyboardVisible: false, keyboardHeight: 0 };
    }
    const vv = window.visualViewport;
    return {
      height: vv?.height ?? window.innerHeight,
      width: vv?.width ?? window.innerWidth,
      offsetTop: vv?.offsetTop ?? 0,
      isKeyboardVisible: false,
      keyboardHeight: 0,
    };
  });

  const layoutHeightRef = useRef(typeof window === 'undefined' ? 0 : Math.max(
    window.innerHeight,
    document.documentElement?.clientHeight || 0
  ));

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const root = document.documentElement;
    const vv = window.visualViewport;
    let orientation = window.screen.orientation?.type ?? '';
    let revealFrame = 0;

    const isEditable = (element: Element | null): element is HTMLElement => (
      !!element && (
        element instanceof HTMLInputElement ||
        element instanceof HTMLTextAreaElement ||
        (element instanceof HTMLElement && element.isContentEditable)
      )
    );

    const revealFocusedControl = () => {
      cancelAnimationFrame(revealFrame);
      revealFrame = requestAnimationFrame(() => {
        const active = document.activeElement;
        if (!isEditable(active)) return;

        const visibleTop = Math.max(0, vv?.offsetTop ?? 0);
        const visibleBottom = visibleTop + (vv?.height ?? window.innerHeight);
        const rect = active.getBoundingClientRect();
        const margin = 18;

        // Let iOS perform its normal focus scroll unless the field is still
        // hidden behind the keyboard after the visual viewport has settled.
        if (rect.bottom > visibleBottom - margin || rect.top < visibleTop + margin) {
          active.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'auto' });
        }
      });
    };

    const measure = () => {
      const visualHeight = Math.round(vv?.height ?? window.innerHeight);
      const visualWidth = Math.round(vv?.width ?? window.innerWidth);
      const offsetTop = Math.max(0, Math.round(vv?.offsetTop ?? 0));
      const editableFocused = isEditable(document.activeElement);

      const nextOrientation = window.screen.orientation?.type ?? '';
      if (nextOrientation !== orientation) {
        orientation = nextOrientation;
        layoutHeightRef.current = Math.max(
          visualHeight,
          window.innerHeight,
          root.clientHeight || 0
        );
      }

      // Capture the full, keyboard-closed viewport. Do not replace this value
      // with the shrunken height while an input remains focused.
      const baseline = Math.max(
        layoutHeightRef.current,
        window.innerHeight,
        editableFocused ? 0 : root.clientHeight || 0
      );
      const heightDifference = Math.max(0, baseline - visualHeight);
      const isKeyboardVisible = editableFocused && heightDifference > 100;
      if (!editableFocused && heightDifference < 100) {
        layoutHeightRef.current = Math.max(visualHeight, window.innerHeight, root.clientHeight || 0);
      }

      const keyboardHeight = isKeyboardVisible ? heightDifference : 0;
      root.style.setProperty('--fni-visible-viewport-height', `${visualHeight}px`);
      root.style.setProperty('--fni-visual-viewport-offset-top', `${offsetTop}px`);
      root.style.setProperty('--fni-keyboard-height', `${keyboardHeight}px`);
      root.style.setProperty('--fni-keyboard-visible', isKeyboardVisible ? '1' : '0');
      root.dataset.fniKeyboardVisible = isKeyboardVisible ? 'true' : 'false';

      setState(previous => {
        if (
          previous.height === visualHeight &&
          previous.width === visualWidth &&
          previous.offsetTop === offsetTop &&
          previous.isKeyboardVisible === isKeyboardVisible &&
          previous.keyboardHeight === keyboardHeight
        ) return previous;
        return { height: visualHeight, width: visualWidth, offsetTop, isKeyboardVisible, keyboardHeight };
      });

      if (isKeyboardVisible) revealFocusedControl();
    };

    const handleFocusIn = () => {
      measure();
      // iOS Home Screen apps animate the keyboard after focusin. Re-measure
      // after the animation starts and again after the viewport settles.
      requestAnimationFrame(measure);
      window.setTimeout(measure, 120);
      window.setTimeout(measure, 320);
    };
    const handleFocusOut = () => {
      requestAnimationFrame(measure);
      window.setTimeout(measure, 280);
    };

    vv?.addEventListener('resize', measure);
    vv?.addEventListener('scroll', measure);
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
    window.addEventListener('pageshow', measure);
    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);

    measure();
    return () => {
      cancelAnimationFrame(revealFrame);
      vv?.removeEventListener('resize', measure);
      vv?.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
      window.removeEventListener('pageshow', measure);
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
      root.style.removeProperty('--fni-visible-viewport-height');
      root.style.removeProperty('--fni-visual-viewport-offset-top');
      root.style.removeProperty('--fni-keyboard-height');
      root.style.removeProperty('--fni-keyboard-visible');
      delete root.dataset.fniKeyboardVisible;
    };
  }, []);

  return state;
}

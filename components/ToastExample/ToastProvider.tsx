'use client'; // Needed with the Next.js App Router; harmless in the Pages Router

import {
  CSSProperties,
  ReactNode,
  RefObject,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import styled from 'styled-components';
import {
  Toast,
  VisuallyHidden,
  defaultSuomifiTheme,
  TOAST_CLOSING_CLASS_NAME,
  useAnnouncer,
  useToast,
  suomifiDesignTokens,
  Block,
} from 'suomifi-ui-components';

// --- App-specific: adjust these to fit your layout ---------------------------
/** Toasts are placed below this element while it's in view */
const HEADER_SELECTOR = 'header';
/** Toasts align with the right edge of this element */
const MAIN_SELECTOR = 'main';
const Z_INDEX = 1000;
/**
 * How long after the slide-out starts the slot begins to collapse.
 * 0 overlaps the two fully; the toast's own exit time waits for the slide.
 */
const COLLAPSE_DELAY = '100ms';
/** Removes a collapsed slot if its transitionEnd never fires */
const COLLAPSE_FALLBACK_TIMEOUT = 1000;
// -----------------------------------------------------------------------------

const GAP = Number(suomifiDesignTokens.values.spacing.xs.value);

export interface ShowToastOptions {
  /**
   * Time in ms before the toast closes automatically.
   * @default 10000
   */
  duration?: number | null;
  /**
   * Element that receives focus if the toast is closed while focused.
   * Defaults to the element that had focus when the toast was shown.
   */
  returnFocusRef?: RefObject<HTMLElement | null>;
}

interface ToastsContextValue {
  /** Shows a toast and returns its id */
  showToast: (content: ReactNode, options?: ShowToastOptions) => number;
  /** Closes a toast early */
  dismissToast: (id: number) => void;
}

const ToastsContext = createContext<ToastsContextValue | null>(null);

export const useToasts = () => {
  const context = useContext(ToastsContext);
  if (!context) {
    throw new Error('useToasts must be used within a ToastProvider');
  }
  return context;
};

const getTop = () => {
  const header = document
    .querySelector(HEADER_SELECTOR)
    ?.getBoundingClientRect();
  return Math.max(header?.bottom ?? 0, 0) + GAP;
};

const getRight = () => {
  const main = document.querySelector(MAIN_SELECTOR)?.getBoundingClientRect();
  const isMobile = window.matchMedia(
    `(max-width: ${defaultSuomifiTheme.breakpoints.s})`,
  ).matches;
  return isMobile || !main
    ? GAP
    : document.documentElement.clientWidth - main.right + GAP;
};

const ToastContainer = styled.div`
  position: fixed;
  left: 0;
  right: 0;
  z-index: ${Z_INDEX};
  pointer-events: none;
`;

/*
 * Each toast sits in a slot. When closing, the toast slides out sideways
 * (the Toast's own exit animation), and shortly after, its slot starts to
 * collapse, so the toasts below move up smoothly into the space.
 * The grid row animates from 1fr to 0fr, so no height measuring is needed.
 */
const ToastSlot = styled.div`
  display: grid;
  grid-template-rows: 1fr;
  transition: grid-template-rows ${defaultSuomifiTheme.transitions.toastTime}
    ${defaultSuomifiTheme.transitions.basicTimingFunction};

  &.is-collapsing {
    grid-template-rows: 0fr;
    transition-delay: ${COLLAPSE_DELAY};
  }

  @media (prefers-reduced-motion: reduce) {
    &,
    &.is-collapsing {
      transition-duration: 1ms; // needs to not be 0 for onTransitionEnd to fire
      transition-delay: 0s;
    }
  }
`;

const ToastSlotInner = styled.div`
  min-height: 0; // allow collapsing
`;

const ToastSlotContent = styled.div`
  display: flex;
  justify-content: flex-end;
  padding-bottom: ${GAP}px;
`;

const StyledToast = styled(Toast)`
  pointer-events: auto;

  @media (min-width: ${defaultSuomifiTheme.breakpoints.s}) {
    width: fit-content;
    min-width: 350px;
  }
`;

interface ToastEntry {
  id: number;
  content: ReactNode;
  duration?: number | null;
  returnFocusRef: RefObject<HTMLElement | null>;
  dismissed: boolean;
}

interface ToastItemProps {
  entry: ToastEntry;
  closeText: string;
  onAnnounce: (text: string) => void;
  onRemove: (id: number) => void;
}

const ToastItem = ({
  entry,
  closeText,
  onAnnounce,
  onRemove,
}: ToastItemProps) => {
  const toast = useToast({
    defaultOpen: true,
    duration: entry.duration,
    returnFocusRef: entry.returnFocusRef,
  });
  const { close } = toast;
  const contentRef = useRef<HTMLDivElement>(null);
  const announced = useRef(false);

  useEffect(() => {
    // Announce the rendered text only once.
    if (announced.current) return;
    announced.current = true;
    onAnnounce(contentRef.current?.textContent ?? '');
  }, [onAnnounce]);

  useEffect(() => {
    if (entry.dismissed) close();
  }, [entry.dismissed, close]);

  // The slot collapses as soon as closing starts (after COLLAPSE_DELAY).
  // The toast is removed only once both the slide-out has finished
  // (state is 'hidden') and the slot has collapsed, whichever comes last.
  const closing = toast.state !== 'open';
  const animationDone = toast.state === 'hidden';
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    if (animationDone && collapsed) onRemove(entry.id);
  }, [animationDone, collapsed, entry.id, onRemove]);

  // Fallback in case transitionEnd never fires
  useEffect(() => {
    if (!animationDone) return;
    const timer = window.setTimeout(
      () => onRemove(entry.id),
      COLLAPSE_FALLBACK_TIMEOUT,
    );
    return () => window.clearTimeout(timer);
  }, [animationDone, entry.id, onRemove]);

  return (
    <ToastSlot
      className={closing ? 'is-collapsing' : undefined}
      aria-hidden={closing || undefined}
      onTransitionEnd={(e) => {
        if (e.target === e.currentTarget && closing) setCollapsed(true);
      }}
    >
      <ToastSlotInner>
        <ToastSlotContent>
          <StyledToast
            {...toast.toastProps}
            // Keep the exit animation's end state while the slot collapses
            className={
              animationDone
                ? `${toast.toastProps.className} ${TOAST_CLOSING_CLASS_NAME}`
                : toast.toastProps.className
            }
            showCloseButton
            closeText={closeText}
            onCloseButtonClick={close}
          >
            <Block ref={contentRef}>{entry.content}</Block>
          </StyledToast>
        </ToastSlotContent>
      </ToastSlotInner>
    </ToastSlot>
  );
};

export interface ToastProviderProps {
  children: ReactNode;
  /** Accessible name for each toast's close button */
  closeText: string;
}

/** Mount once at the root of the app. */
export const ToastProvider = ({ children, closeText }: ToastProviderProps) => {
  const nextId = useRef(0);
  const [toasts, setToasts] = useState<ToastEntry[]>([]);
  const [top, setTop] = useState(GAP);
  const [right, setRight] = useState(GAP);
  const { announce, announcerProps } = useAnnouncer();
  const hasToasts = toasts.length > 0;

  // Keep the toasts below the header while it scrolls out of view
  useEffect(() => {
    if (!hasToasts) return;
    const updateTop = () => setTop(getTop());
    window.addEventListener('scroll', updateTop, { passive: true });
    return () => window.removeEventListener('scroll', updateTop);
  }, [hasToasts]);

  const showToast = useCallback(
    (content: ReactNode, options: ShowToastOptions = {}) => {
      const id = nextId.current++;
      const activeElement =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      setTop(getTop());
      setRight(getRight());
      setToasts((current) => [
        ...current,
        {
          id,
          content,
          duration: options.duration,
          returnFocusRef: options.returnFocusRef ?? { current: activeElement },
          dismissed: false,
        },
      ]);
      return id;
    },
    [],
  );

  const dismissToast = useCallback((id: number) => {
    setToasts((current) =>
      current.map((toast) =>
        toast.id === id ? { ...toast, dismissed: true } : toast,
      ),
    );
  }, []);

  const removeToast = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const value = useMemo(
    () => ({ showToast, dismissToast }),
    [showToast, dismissToast],
  );

  return (
    <ToastsContext.Provider value={value}>
      {children}
      {/* aria-live region for announcements */}
      <VisuallyHidden {...announcerProps} />
      <ToastContainer
        style={
          {
            top,
            paddingInline: right,
            '--fi-toast-offset': `${right}px`,
          } as CSSProperties
        }
      >
        {toasts.map((entry) => (
          <ToastItem
            key={entry.id}
            entry={entry}
            closeText={closeText}
            onAnnounce={announce}
            onRemove={removeToast}
          />
        ))}
      </ToastContainer>
    </ToastsContext.Provider>
  );
};

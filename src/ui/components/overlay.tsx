/** Bottom sheets, confirm dialogs and toasts. */
import type { ComponentChildren } from 'preact';
import { createPortal } from 'preact/compat';
import { useEffect, useRef } from 'preact/hooks';
import { signal } from '@preact/signals';
import { common } from '../../i18n/de';
import { Button, IconButton } from './base';

let openOverlays = 0;
/** The overlays that are open, the last one is on top: only that one takes Escape and the Tab key (a question over a sheet). */
const stack: object[] = [];

export function useOverlay(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const me = {};
    stack.push(me);
    openOverlays++;
    document.body.style.overflow = 'hidden';
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== me) return;
      if (e.key === 'Escape') close.current();
      if (e.key !== 'Tab' || !ref.current) return;
      const items = ref.current.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      stack.splice(stack.indexOf(me), 1);
      openOverlays--;
      if (!openOverlays) document.body.style.overflow = '';
      previous?.focus?.();
    };
  }, []);
  return ref;
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ComponentChildren }) {
  const ref = useOverlay(onClose);
  return createPortal(
    <div class="overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <div class="sheet-head">
          <h2>{title}</h2>
          <IconButton icon="close" label={common.close} onClick={onClose} />
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

interface ConfirmOptions {
  title: string;
  text?: string;
  confirm?: string;
  cancel?: string;
  danger?: boolean;
}

const pending = signal<(ConfirmOptions & { resolve: (ok: boolean) => void }) | undefined>(undefined);

/** True while a question is on screen: running timers wait for the answer. */
export const dialogOpen = () => pending.value !== undefined;

export function confirmDialog(options: ConfirmOptions): Promise<boolean> {
  pending.value?.resolve(false);
  return new Promise((resolve) => {
    pending.value = { ...options, resolve };
  });
}

function ConfirmBox({ options }: { options: NonNullable<typeof pending.value> }) {
  const done = (ok: boolean) => {
    pending.value = undefined;
    options.resolve(ok);
  };
  const ref = useOverlay(() => done(false));
  return (
    <div class="overlay center-dialog">
      <div class="dialog" role="alertdialog" aria-modal="true" aria-label={options.title} tabIndex={-1} ref={ref}>
        <h2>{options.title}</h2>
        {options.text && <p class="muted">{options.text}</p>}
        <div class="stack-s">
          <Button variant={options.danger ? 'danger' : 'primary'} block onClick={() => done(true)}>
            {options.confirm ?? common.ok}
          </Button>
          <Button variant="ghost" block onClick={() => done(false)}>
            {options.cancel ?? common.cancel}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function ConfirmHost() {
  return pending.value ? createPortal(<ConfirmBox options={pending.value} />, document.body) : null;
}

interface Toast {
  id: number;
  text: string;
  duration: number;
  action?: { label: string; run: () => void | Promise<void> };
  done?: boolean;
}

const toasts = signal<Toast[]>([]);
let nextId = 1;

const dismiss = (id: number) => {
  toasts.value = toasts.value.filter((t) => t.id !== id);
};

/** `done` puts a tick in front: something was added or saved. */
export function toast(text: string, options: { action?: Toast['action']; duration?: number; done?: boolean } = {}) {
  const id = nextId++;
  const duration = options.duration ?? (options.action ? 6000 : 3200);
  toasts.value = [...toasts.value.slice(-2), { id, text, duration, action: options.action, done: options.done }];
  setTimeout(() => dismiss(id), duration);
}

/** Message after deleting with a six second undo (chapter 4.1). */
export function undoToast(text: string, undo: () => Promise<void>, options: { done?: boolean } = {}) {
  toast(text, { action: { label: common.undo, run: undo }, done: options.done });
}

export function ToastHost() {
  return (
    <div class="toasts" role="status" aria-live="polite">
      {toasts.value.map((t) => (
        <div class="toast" key={t.id}>
          {t.done && (
            <svg class="toast-done" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="11" />
              <path d="M7 12.500l3.500 3.500L17 9" />
            </svg>
          )}
          <span class="grow">{t.text}</span>
          {t.action && (
            <>
              <button
                type="button"
                class="btn quiet small"
                onClick={() => {
                  dismiss(t.id);
                  void t.action!.run();
                }}
              >
                {t.action.label}
              </button>
              <i class="timer" style={{ animationDuration: `${t.duration}ms` }} />
            </>
          )}
        </div>
      ))}
    </div>
  );
}

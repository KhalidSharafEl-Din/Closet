import { useSyncExternalStore } from 'react';
import { Sheet } from './Sheet';

/**
 * In-app replacements for window.confirm/alert (native dialogs look dated and installed
 * iOS web apps can suppress them). Call askConfirm/showError from anywhere; <Dialogs />
 * is mounted once in App.
 */
type Dialog =
  | { kind: 'confirm'; message: string; confirmLabel: string; cancelLabel: string; danger: boolean; resolve: (ok: boolean) => void }
  | { kind: 'error'; message: string; resolve: (ok: boolean) => void };

let current: Dialog | null = null;
const listeners = new Set<() => void>();
const set = (d: Dialog | null) => {
  current = d;
  listeners.forEach((l) => l());
};

export function askConfirm(
  message: string,
  { confirmLabel = 'OK', cancelLabel = 'Cancel', danger = false } = {},
): Promise<boolean> {
  current?.resolve(false); // a newer question replaces an unanswered one
  return new Promise((resolve) => set({ kind: 'confirm', message, confirmLabel, cancelLabel, danger, resolve }));
}

export function showError(message: string): Promise<void> {
  current?.resolve(false);
  return new Promise((resolve) => set({ kind: 'error', message, resolve: () => resolve() }));
}

export function Dialogs() {
  const d = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
  const close = (ok: boolean) => {
    d?.resolve(ok);
    set(null);
  };
  return (
    <Sheet open={!!d} onClose={() => close(false)}>
      {d && (
        <div role="alertdialog" aria-describedby="dialog-message" className="px-2 pb-1">
          <p id="dialog-message" className="whitespace-pre-line text-body">{d.message}</p>
          <div className="mt-5 flex justify-end gap-2">
            {d.kind === 'confirm' && (
              <button onClick={() => close(false)} className="min-h-tap rounded-full px-5 text-label font-medium text-muted">
                {d.cancelLabel}
              </button>
            )}
            <button
              autoFocus
              onClick={() => close(true)}
              className={`min-h-tap rounded-full px-5 text-label font-medium ${
                d.kind === 'confirm' && d.danger ? 'bg-danger text-white' : 'bg-ink text-on-ink'
              }`}
            >
              {d.kind === 'confirm' ? d.confirmLabel : 'OK'}
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

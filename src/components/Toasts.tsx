import { createPortal } from 'react-dom';
import { Bell, CircleAlert, CircleCheck, Info, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import type { Toast } from '../types';

function ToastIcon({ type }: { type: Toast['type'] }) {
  if (type === 'success') return <CircleCheck size={17} />;
  if (type === 'error' || type === 'warning') return <CircleAlert size={17} />;
  if (type === 'reminder') return <Bell size={17} />;
  return <Info size={17} />;
}

export function Toasts() {
  const toasts = useAppStore((s) => s.toasts);
  const removeToast = useAppStore((s) => s.removeToast);
  if (!toasts.length) return null;

  return createPortal(
    <div className="toast-stack" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.type}`}>
          <div className="toast-icon">
            <ToastIcon type={t.type} />
          </div>
          <div className="toast-body">
            <div className="toast-title">{t.title}</div>
            {t.message && <div className="toast-msg">{t.message}</div>}
            {t.action && t.actionLabel && (
              <button
                className="toast-action"
                onClick={() => {
                  t.action?.();
                  removeToast(t.id);
                }}
              >
                {t.actionLabel} →
              </button>
            )}
          </div>
          <button className="toast-close" onClick={() => removeToast(t.id)} aria-label="关闭提示">
            <X size={14} />
          </button>
        </div>
      ))}
    </div>,
    document.body,
  );
}

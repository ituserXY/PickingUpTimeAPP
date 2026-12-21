import { createPortal } from 'react-dom';
import { CircleAlert, HelpCircle } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

export function ConfirmDialog() {
  const confirm = useAppStore((s) => s.confirm);
  const closeConfirm = useAppStore((s) => s.closeConfirm);
  if (!confirm.open) return null;

  const danger = confirm.tone === 'danger';
  return createPortal(
    <div
      className="overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeConfirm();
      }}
    >
      <div className="modal confirm-box" role="alertdialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
        <div className={`confirm-icon ${danger ? 'danger' : ''}`}>
          {danger ? <CircleAlert size={24} /> : <HelpCircle size={24} />}
        </div>
        <div className="confirm-title">{confirm.title}</div>
        <div className="confirm-msg">{confirm.message}</div>
        <div className="confirm-actions">
          <button className="btn btn-secondary" onClick={closeConfirm}>
            {confirm.cancelLabel || '取消'}
          </button>
          <button
            className={`btn ${danger ? 'btn-danger-solid' : 'btn-primary'}`}
            onClick={() => {
              closeConfirm();
              confirm.onConfirm();
            }}
          >
            {confirm.confirmLabel || '确认'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

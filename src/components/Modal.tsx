import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  subtitle?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  hideHeader?: boolean;
}

export function Modal({ open, onClose, title, subtitle, size = 'md', children, footer, className = '', hideHeader = false }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`modal modal-${size} ${className}`} role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
        {!hideHeader && (
          <div className="modal-head">
            <div style={{ minWidth: 0 }}>
              {title && <h2 className="modal-title">{title}</h2>}
              {subtitle && <p className="modal-sub">{subtitle}</p>}
            </div>
            <button className="icon-btn modal-close" onClick={onClose} aria-label="关闭" title="关闭 (Esc)">
              <X size={18} />
            </button>
          </div>
        )}
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  compact?: boolean;
}

export function EmptyState({ icon, title, description, action, compact = false }: EmptyStateProps) {
  return (
    <div className="empty-state" style={compact ? { padding: '26px 16px' } : undefined}>
      <div className="empty-icon" style={compact ? { width: 46, height: 46, borderRadius: 14, marginBottom: 10 } : undefined}>
        {icon}
      </div>
      <div className="empty-title">{title}</div>
      {description && <div className="empty-desc">{description}</div>}
      {action}
    </div>
  );
}

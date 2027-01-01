import { Check } from 'lucide-react';

interface ToastBarProps {
  message: string | null;
}

export function ToastBar({ message }: ToastBarProps) {
  if (!message) return null;
  return (
    <div className="toast-bar" role="status" aria-live="polite">
      <Check size={14} strokeWidth={1.5} style={{ color: 'var(--accent)', flexShrink: 0 }} />
      <span>{message}</span>
    </div>
  );
}

import { X } from 'lucide-react';
import type { AchievementStatus } from '../utils/achievements';
import { renderAchievementIcon } from './AchievementsView';

interface AchievementToastProps {
  badge: AchievementStatus | null;
  onDismiss: () => void;
  onViewAchievements: () => void;
}

export function AchievementToast({
  badge,
  onDismiss,
  onViewAchievements,
}: AchievementToastProps) {
  if (!badge) return null;

  return (
    <div role="status" aria-live="polite" className="tomato-toast">
      <div className="tomato-toast-icon">{renderAchievementIcon(badge.icon, 17)}</div>

      <div className="tomato-toast-body">
        <div className="tomato-toast-kicker">解锁新成就</div>
        <div className="tomato-toast-title">{badge.title}</div>
        <p className="tomato-toast-desc">{badge.description}</p>
        <button
          type="button"
          className="tomato-toast-link"
          onClick={() => {
            onDismiss();
            onViewAchievements();
          }}
        >
          查看成就墙
        </button>
      </div>

      <button
        type="button"
        onClick={onDismiss}
        aria-label="关闭通知"
        className="tomato-icon-btn tomato-icon-btn-sm"
      >
        <X size={14} strokeWidth={1.5} />
      </button>
    </div>
  );
}

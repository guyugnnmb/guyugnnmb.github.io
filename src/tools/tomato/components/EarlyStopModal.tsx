import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { EarlyStopContext } from '../hooks/usePomodoroTimer';
import { INTERRUPT_REASON_LABELS, type InterruptReason } from '../types';
import { formatClock } from '../utils/stats';

interface EarlyStopModalProps {
  context: EarlyStopContext;
  onConfirm: (action: 'partial' | 'abandoned', reason?: InterruptReason) => void;
  onCancel: () => void;
}

const REASON_OPTIONS: InterruptReason[] = [
  'interrupted',
  'finished_early',
  'fatigue',
  'switched_task',
  'other',
];

export function EarlyStopModal({ context, onConfirm, onCancel }: EarlyStopModalProps) {
  const [selectedReason, setSelectedReason] = useState<InterruptReason | undefined>(undefined);
  const canRecordPartial = context.elapsedSeconds >= 60;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  return (
    <div
      className="tomato-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tomato-early-stop-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="tomato-modal-card">
        <div className="tomato-modal-head">
          <div>
            <h3 id="tomato-early-stop-title" className="tomato-modal-title">
              提前结束本次专注
            </h3>
            <p className="tomato-modal-sub tomato-num">
              已进行 {formatClock(context.elapsedSeconds)} / 计划 {formatClock(context.plannedSeconds)}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="关闭并继续"
            className="tomato-icon-btn"
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        <p className="tomato-modal-hint">
          仅完整跑满倒计时计入番茄完成数与番茄类成就。选择「记入已专注时长」会把已投入分钟累计到统计，选择「作废本次」则不计入专注时长。
        </p>

        <div className="tomato-reason-section">
          <div className="tomato-reason-head">
            <span>提前结束原因（可选）</span>
            {selectedReason ? (
              <button
                type="button"
                className="tomato-text-btn"
                onClick={() => setSelectedReason(undefined)}
              >
                清除
              </button>
            ) : null}
          </div>
          <div className="tomato-reason-list">
            {REASON_OPTIONS.map((reason) => {
              const active = selectedReason === reason;
              return (
                <button
                  key={reason}
                  type="button"
                  onClick={() => setSelectedReason(active ? undefined : reason)}
                  className={`tomato-tag-chip${active ? ' is-active' : ''}`}
                >
                  {INTERRUPT_REASON_LABELS[reason]}
                </button>
              );
            })}
          </div>
        </div>

        {!canRecordPartial ? (
          <p className="tomato-modal-notice">
            本次专注不足 1 分钟，无法记入专注时长，可直接作废或继续计时。
          </p>
        ) : null}

        <div className="tomato-modal-actions">
          <button
            type="button"
            disabled={!canRecordPartial}
            onClick={() => onConfirm('partial', selectedReason)}
            className="tomato-btn tomato-btn-primary tomato-btn-full"
          >
            记入已专注时长（不计完成数）
          </button>
          <div className="tomato-modal-actions-row">
            <button
              type="button"
              onClick={() => onConfirm('abandoned', selectedReason)}
              className="tomato-btn tomato-btn-secondary tomato-btn-danger-text"
            >
              作废本次
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="tomato-btn tomato-btn-secondary"
            >
              继续专注
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

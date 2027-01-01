import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Download, Plus, Trash2, Upload, Volume2, X } from 'lucide-react';
import type { AppDataState, Settings, Tag } from '../types';
import { playChime, requestNotificationPermission } from '../utils/audio';
import { getTagColor, TAG_TONES } from '../utils/palette';
import { toLocalDateKey } from '../utils/stats';
import { parseImportedState } from '../utils/storage';

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  settings: Settings;
  tags: Tag[];
  appState: AppDataState;
  onUpdateSettings: (patch: Partial<Settings>) => void;
  onAddTag: (name: string, tone: number) => void;
  onDeleteTag: (tagId: string) => void;
  onImportState: (state: AppDataState) => void;
  onResetData: () => void;
}

export function SettingsDrawer({
  open,
  onClose,
  settings,
  tags,
  appState,
  onUpdateSettings,
  onAddTag,
  onDeleteTag,
  onImportState,
  onResetData,
}: SettingsDrawerProps) {
  const [newTagName, setNewTagName] = useState('');
  const [newTagTone, setNewTagTone] = useState<number>(1);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleToggleNotification = async () => {
    if (settings.notificationEnabled) {
      onUpdateSettings({ notificationEnabled: false });
      return;
    }
    const perm = await requestNotificationPermission();
    if (perm === 'granted') {
      onUpdateSettings({ notificationEnabled: true });
      setFeedback({ type: 'ok', text: '浏览器桌面通知已开启' });
    } else if (perm === 'unsupported') {
      setFeedback({ type: 'err', text: '当前浏览器环境不支持桌面通知' });
    } else {
      setFeedback({ type: 'err', text: '浏览器未授予通知权限，请在站点设置中允许后重试' });
    }
  };

  const handleAddTagSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newTagName.trim();
    if (!trimmed) return;
    if (tags.some((t) => t.name === trimmed)) {
      setFeedback({ type: 'err', text: '已存在同名标签' });
      return;
    }
    onAddTag(trimmed, newTagTone);
    setNewTagName('');
    setNewTagTone((prev) => (prev + 1) % TAG_TONES.length);
    setFeedback({ type: 'ok', text: `已添加标签「${trimmed}」` });
  };

  const handleExport = () => {
    const json = JSON.stringify(appState, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tomato-focus-backup-${toLocalDateKey(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedback({
      type: 'ok',
      text: `已导出本地备份（${appState.sessions.length} 条专注记录，${appState.tasks.length} 项任务）`,
    });
  };

  const handleImportFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = parseImportedState(String(reader.result || ''));
      if (!result.ok) {
        setFeedback({ type: 'err', text: result.error });
        return;
      }
      onImportState(result.state);
      setFeedback({
        type: 'ok',
        text: `已恢复 ${result.state.sessions.length} 条专注记录与 ${result.state.tasks.length} 项任务`,
      });
    };
    reader.readAsText(file, 'utf-8');
  };

  const renderNumberField = (
    label: string,
    value: number,
    min: number,
    max: number,
    unit: string,
    onChange: (val: number) => void
  ) => (
    <label className="tomato-drawer-row">
      <span className="tomato-drawer-label">{label}</span>
      <div className="tomato-num-group">
        <input
          type="number"
          min={min}
          max={max}
          value={value}
          onChange={(e) => {
            const parsed = Number(e.target.value);
            if (!Number.isNaN(parsed)) {
              onChange(Math.min(max, Math.max(min, Math.round(parsed))));
            }
          }}
          className="tomato-num-input tomato-num"
        />
        <span className="tomato-num-unit">{unit}</span>
      </div>
    </label>
  );

  const renderToggle = (label: string, hint: string, checked: boolean, onToggle: () => void) => (
    <div className="tomato-drawer-row">
      <div>
        <div className="tomato-drawer-label">{label}</div>
        <div className="tomato-drawer-hint">{hint}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={onToggle}
        className={`tomato-switch${checked ? ' is-checked' : ''}`}
      >
        <span className="tomato-switch-thumb" />
      </button>
    </div>
  );

  return (
    <div
      className="tomato-drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="番茄钟设置与数据"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="tomato-drawer-panel">
        <div className="tomato-drawer-head">
          <h2 className="tomato-modal-title">设置与数据</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭设置"
            className="tomato-icon-btn"
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        <div className="tomato-drawer-body">
          {feedback ? (
            <div
              className={`tomato-feedback ${feedback.type === 'ok' ? 'tomato-badge-ok' : 'tomato-badge-err'}`}
            >
              {feedback.text}
            </div>
          ) : null}

          <section className="tomato-drawer-section">
            <h3 className="tomato-drawer-sec-title">计时与目标</h3>
            <div className="tomato-drawer-group">
              {renderNumberField('番茄专注时长', settings.pomodoroMinutes, 1, 120, '分钟', (v) =>
                onUpdateSettings({ pomodoroMinutes: v })
              )}
              {renderNumberField('短休息时长', settings.shortBreakMinutes, 1, 30, '分钟', (v) =>
                onUpdateSettings({ shortBreakMinutes: v })
              )}
              {renderNumberField('长休息时长', settings.longBreakMinutes, 5, 60, '分钟', (v) =>
                onUpdateSettings({ longBreakMinutes: v })
              )}
              {renderNumberField('长休息间隔', settings.longBreakInterval, 2, 8, '轮', (v) =>
                onUpdateSettings({ longBreakInterval: v })
              )}
              {renderNumberField('每日专注目标', settings.dailyGoalMinutes, 15, 720, '分钟', (v) =>
                onUpdateSettings({ dailyGoalMinutes: v })
              )}
            </div>

            <div className="tomato-drawer-group" style={{ marginTop: 8 }}>
              {renderToggle(
                '专注结束自动进入休息',
                '倒计时结束后自动开启短休息或长休息',
                settings.autoStartBreak,
                () => onUpdateSettings({ autoStartBreak: !settings.autoStartBreak })
              )}
              {renderToggle(
                '休息结束自动开启下一轮',
                '休息倒计时结束后自动启动番茄计时',
                settings.autoStartNextFocus,
                () => onUpdateSettings({ autoStartNextFocus: !settings.autoStartNextFocus })
              )}
            </div>
          </section>

          <section className="tomato-drawer-section">
            <h3 className="tomato-drawer-sec-title">提醒与声音</h3>
            <div className="tomato-drawer-group">
              <div className="tomato-drawer-row">
                <div>
                  <div className="tomato-drawer-label">结束提示音</div>
                  <div className="tomato-drawer-hint">Web Audio 本地合成，无需网络</div>
                </div>
                <div className="tomato-sound-actions">
                  <button
                    type="button"
                    onClick={() => playChime('focusDone')}
                    className="tomato-btn tomato-btn-surface tomato-btn-xs"
                  >
                    <Volume2 size={12} strokeWidth={1.5} />
                    <span>试听</span>
                  </button>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.soundEnabled}
                    onClick={() => onUpdateSettings({ soundEnabled: !settings.soundEnabled })}
                    className={`tomato-switch${settings.soundEnabled ? ' is-checked' : ''}`}
                  >
                    <span className="tomato-switch-thumb" />
                  </button>
                </div>
              </div>

              {renderToggle(
                '浏览器桌面通知',
                '切换窗口时弹出系统通知提示结束',
                settings.notificationEnabled,
                handleToggleNotification
              )}

              {renderToggle(
                '标签页标题实时倒计时',
                '运行中在标签栏显示剩余或已专注时间，空闲时恢复站点标题',
                settings.tabTitleEnabled,
                () => onUpdateSettings({ tabTitleEnabled: !settings.tabTitleEnabled })
              )}
            </div>
          </section>

          <section className="tomato-drawer-section">
            <h3 className="tomato-drawer-sec-title">专注标签管理</h3>
            <div className="tomato-drawer-box">
              <div className="tomato-tag-list">
                {tags.map((tag) => (
                  <span key={tag.id} className="tomato-manage-tag">
                    <span
                      className="tomato-dot"
                      style={{ backgroundColor: getTagColor(tag.tone) }}
                    />
                    <span>{tag.name}</span>
                    {tags.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => onDeleteTag(tag.id)}
                        aria-label={`删除标签 ${tag.name}`}
                        className="tomato-clear-x"
                      >
                        <X size={12} strokeWidth={1.5} />
                      </button>
                    ) : null}
                  </span>
                ))}
              </div>

              <form onSubmit={handleAddTagSubmit} className="tomato-add-tag-form">
                <div className="tomato-task-input-row">
                  <input
                    type="text"
                    value={newTagName}
                    onChange={(e) => setNewTagName(e.target.value)}
                    placeholder="新标签名称（最多 16 字）"
                    maxLength={16}
                    className="tomato-input tomato-input-surface tomato-input-sm"
                  />
                  <button
                    type="submit"
                    disabled={!newTagName.trim()}
                    className="tomato-btn tomato-btn-primary tomato-btn-sm"
                  >
                    <Plus size={14} strokeWidth={1.5} />
                    <span>新增</span>
                  </button>
                </div>
                <div className="tomato-tone-row">
                  <span>色点</span>
                  {TAG_TONES.map((tone) => (
                    <button
                      key={tone.id}
                      type="button"
                      onClick={() => setNewTagTone(tone.id)}
                      title={tone.label}
                      aria-label={`选择色点 ${tone.label}`}
                      className={`tomato-tone-dot${newTagTone === tone.id ? ' is-selected' : ''}`}
                      style={{ backgroundColor: tone.color }}
                    />
                  ))}
                </div>
              </form>
            </div>
          </section>

          <section className="tomato-drawer-section">
            <h3 className="tomato-drawer-sec-title">数据备份</h3>
            <div className="tomato-drawer-box">
              <div className="tomato-backup-grid">
                <button
                  type="button"
                  onClick={handleExport}
                  className="tomato-btn tomato-btn-surface tomato-btn-sm"
                >
                  <Download size={14} strokeWidth={1.5} />
                  <span>导出 JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="tomato-btn tomato-btn-surface tomato-btn-sm"
                >
                  <Upload size={14} strokeWidth={1.5} />
                  <span>导入 JSON</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  style={{ display: 'none' }}
                  onChange={handleImportFile}
                />
              </div>

              <div className="tomato-clear-zone">
                {!confirmClear ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="tomato-danger-link"
                  >
                    <Trash2 size={13} strokeWidth={1.5} />
                    <span>清空本地全部记录</span>
                  </button>
                ) : (
                  <div className="tomato-confirm-clear">
                    <span>确认清空所有专注与任务记录？</span>
                    <div className="tomato-confirm-clear-actions">
                      <button
                        type="button"
                        onClick={() => {
                          onResetData();
                          setConfirmClear(false);
                          setFeedback({ type: 'ok', text: '本地记录已重置为空白状态' });
                        }}
                        className="tomato-btn tomato-btn-danger-solid tomato-btn-xs"
                      >
                        确认
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="tomato-btn tomato-btn-surface tomato-btn-xs"
                      >
                        取消
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      </aside>
    </div>
  );
}

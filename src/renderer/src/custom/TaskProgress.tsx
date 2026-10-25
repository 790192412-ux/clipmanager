import { memo } from 'react';
import { useTranslation } from 'react-i18next';

// 第 38 轮：后台任务进度（转换/批量转换）——不遮全屏，只在视频区顶部显示细线 + 右上角小卡片
function TaskProgress({ text, progress, onAbortClick }: {
  text: string,
  progress?: number | undefined,
  onAbortClick: () => void,
}) {
  const { t } = useTranslation();
  const percent = progress == null ? undefined : Math.round(progress * 1000) / 10;

  return (
    <div className="lc-task-progress no-user-select">
      <div className="lc-task-progress-track">
        <div
          className={`lc-task-progress-fill${progress == null ? ' is-indeterminate' : ''}`}
          style={percent == null ? undefined : { width: `${percent}%` }}
        />
      </div>

      <div className="lc-task-progress-card">
        <div className="lc-task-progress-title">{text}</div>
        <div className="lc-task-progress-meta">
          <span>{t('Loading')}</span>
          {percent != null && <span>{percent.toFixed(1)} %</span>}
        </div>
        <button type="button" className="lc-task-progress-cancel" onClick={onAbortClick}>
          {t('Abort')}
        </button>
      </div>
    </div>
  );
}

export default memo(TaskProgress);

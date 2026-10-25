import { memo } from 'react';
import { CircleDotIcon } from './lucide-icons';

import { controlsBackground, darkModeTransition } from '../colors';
import type { FormatTimecode, GetFrameCount } from '../types';

// P1 骨架：底部状态条 —— 时间码只在这里出现一次（BottomBar 里的重复显示已移除）
function StatusBar({ fileDuration, displayTime, isFileOpened, numSegments, formatTimecode, getFrameCount }: {
  fileDuration: number,
  displayTime: number,
  isFileOpened: boolean,
  numSegments: number,
  formatTimecode: FormatTimecode,
  getFrameCount: GetFrameCount,
}) {
  return (
    <div
      className="no-user-select"
      style={{
        position: 'absolute',
        right: 0,
        bottom: 0,
        zIndex: 5,
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        height: 22,
        padding: '0 8px 0 6px',
        fontSize: 12,
        color: 'var(--text-muted)',
        // 对齐 LocalBase：右下角气泡（圆角 8 0 0 · 不占布局高度）
        background: controlsBackground,
        borderTopLeftRadius: 8,
        transition: darkModeTransition,
        whiteSpace: 'nowrap',
      }}
    >
      {isFileOpened && fileDuration > 0 && (
        <span style={{ color: 'var(--text-muted)' }}>{formatTimecode({ seconds: fileDuration })}</span>
      )}

      {isFileOpened && numSegments > 0 && (
        <span style={{ color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '.3em' }}>
          <CircleDotIcon style={{ fontSize: '.7em' }} />
          {numSegments}
        </span>
      )}

      <div style={{ flexGrow: 1 }} />

      {isFileOpened && (
        <span style={{ fontFamily: 'monospace', letterSpacing: '-0.05em', fontSize: 12, color: 'var(--text-normal)' }}>
          {formatTimecode({ seconds: displayTime })}
        </span>
      )}

      {isFileOpened && (
        <span style={{ fontFamily: 'monospace', color: 'var(--text-muted)', minWidth: 34, textAlign: 'right' }}>
          {getFrameCount(displayTime) ?? 0}f
        </span>
      )}
    </div>
  );
}

export default memo(StatusBar);

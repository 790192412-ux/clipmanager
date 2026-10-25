import type { PointerEvent as ReactPointerEvent } from 'react';
import { useCallback, useRef, useState } from 'react';

import type { FormatTimecode } from '../types';

/** 全屏时使用的播放器式进度条：点击/拖动 seek，并显示悬停时间 */
export default function FullscreenScrubber({ duration, time, seekAbs, formatTimecode }: {
  duration: number,
  time: number | undefined,
  seekAbs: (a: number) => void,
  formatTimecode: FormatTimecode,
}) {
  const barRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const [dragRatio, setDragRatio] = useState<number>();
  const [hoverRatio, setHoverRatio] = useState<number>();

  const getRatio = useCallback((clientX: number) => {
    const element = barRef.current;
    if (!element) return 0;
    const rect = element.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  }, []);

  const seekTo = useCallback((ratio: number) => {
    if (duration > 0) seekAbs(ratio * duration);
  }, [duration, seekAbs]);

  const onPointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || duration <= 0) return;
    event.preventDefault();
    event.stopPropagation();
    draggingRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    const ratio = getRatio(event.clientX);
    setDragRatio(ratio);
    seekTo(ratio);
  }, [duration, getRatio, seekTo]);

  const onPointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (duration <= 0) return;
    const ratio = getRatio(event.clientX);
    setHoverRatio(ratio);
    if (!draggingRef.current) return;
    event.preventDefault();
    event.stopPropagation();
    setDragRatio(ratio);
    seekTo(ratio);
  }, [duration, getRatio, seekTo]);

  const endDrag = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setDragRatio(undefined);
  }, []);

  const ratio = dragRatio ?? (duration > 0 ? Math.min(1, Math.max(0, (time ?? 0) / duration)) : 0);
  const tooltipRatio = dragRatio ?? hoverRatio;

  return (
    <div
      ref={barRef}
      className={`lc-fs-scrubber${dragRatio != null ? ' is-dragging' : ''}`}
      role="slider"
      aria-label={formatTimecode({ seconds: Math.round(ratio * duration) })}
      aria-valuemin={0}
      aria-valuemax={duration}
      aria-valuenow={Math.round(ratio * duration)}
      tabIndex={-1}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onPointerLeave={() => { if (!draggingRef.current) setHoverRatio(undefined); }}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      <div className="lc-fs-scrubber-track">
        <div className="lc-fs-scrubber-fill" style={{ width: `${ratio * 100}%` }} />
        <div className="lc-fs-scrubber-knob" style={{ left: `${ratio * 100}%` }} />
      </div>

      {tooltipRatio != null && duration > 0 && (
        <div className="lc-fs-scrubber-tooltip" style={{ left: `${tooltipRatio * 100}%` }}>
          {formatTimecode({ seconds: tooltipRatio * duration })}
        </div>
      )}
    </div>
  );
}

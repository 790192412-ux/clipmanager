import type { MouseEvent, ReactNode } from 'react';
import { memo, useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import Select from '../components/Select';
import LbMenu from './LbMenu';
import type { LbMenuGroup } from './LbMenu';
import { AudioWaveformIcon, GaugeIcon, MaximizeIcon, MinimizeIcon, MoreVerticalIcon, RotateCcwIcon } from './lucide-icons';
import useUserSettings from '../hooks/useUserSettings';
import { askForPlaybackRate } from '../dialogs';
import { withBlur } from '../util';
import { primaryTextColor } from '../colors';
import type { WaveformMode } from '../../../common/types';
import PathBreadcrumb from './PathBreadcrumb';

const zoomOptions = Array.from({ length: 13 }).fill(undefined).map((_unused, z) => 2 ** z);

// 第 37 轮：主面板（正文）顶部二级工具条 —— 对齐 Obsidian 的「文件路径 + 阅读/编辑 + ⋯」一行。
// 底栏第二行已删除，缩放/倍速/帧率/旋转/⋯ 全部收在这里。
function MainPanelHeader({
  filePath, rootDir, isFileOpened, hasVideo, hasAudio,
  zoom, setZoom, playbackRate, outputPlaybackRate, setOutputPlaybackRate, detectedFps,
  rotation, isRotationSet, increaseRotation,
  waveformMode, showThumbnails, keyframesEnabled,
  toggleWaveformMode, toggleShowThumbnails, toggleShowKeyframes,
  jumpTimelineStart, jumpTimelineEnd, jumpPrevSegment, jumpNextSegment, jumpCutStart, jumpCutEnd, seekClosestKeyframe,
  timelineToggleComfortZoom, toggleLoopSelectedSegments, cleanupFilesDialog,
  onRemuxCurrentFile,
  extraTools, fullscreen, onToggleFullscreen,
}: {
  filePath: string | undefined,
  rootDir?: string | undefined,
  isFileOpened: boolean,
  hasVideo: boolean,
  hasAudio: boolean,
  zoom: number,
  setZoom: (fn: (z: number) => number) => void,
  playbackRate: number,
  outputPlaybackRate: number,
  setOutputPlaybackRate: (v: number) => void,
  detectedFps: number | undefined,
  rotation: number,
  isRotationSet: boolean,
  increaseRotation: () => void,
  waveformMode: WaveformMode | undefined,
  showThumbnails: boolean,
  keyframesEnabled: boolean,
  toggleWaveformMode: () => void,
  toggleShowThumbnails: () => void,
  toggleShowKeyframes: () => void,
  jumpTimelineStart: () => void,
  jumpTimelineEnd: () => void,
  jumpPrevSegment: () => void,
  jumpNextSegment: () => void,
  jumpCutStart: () => void,
  jumpCutEnd: () => void,
  seekClosestKeyframe: (a: number) => void,
  timelineToggleComfortZoom: () => void,
  toggleLoopSelectedSegments: () => void,
  cleanupFilesDialog: () => void,
  onRemuxCurrentFile: () => void,
  extraTools?: ReactNode,
  fullscreen: boolean,
  onToggleFullscreen: () => void,
}) {
  const { t } = useTranslation();
  const { simpleMode } = useUserSettings();
  const [menuAt, setMenuAt] = useState<{ x: number, y: number } | null>(null);

  const openMenu = useCallback((e: MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setMenuAt({ x: Math.max(4, r.right - 168), y: r.bottom + 4 });
  }, []);

  const menuGroups = useMemo<LbMenuGroup[]>(() => [
    {
      items: [
        { label: t('Show thumbnails'), checked: showThumbnails, disabled: !hasVideo, onSelect: toggleShowThumbnails },
        { label: t('Show keyframes'), checked: keyframesEnabled, disabled: !hasVideo, onSelect: toggleShowKeyframes },
      ],
    },
    {
      items: [
        { label: t('Jump to start of video'), disabled: !isFileOpened, onSelect: jumpTimelineStart },
        { label: t('Jump to end of video'), disabled: !isFileOpened, onSelect: jumpTimelineEnd },
        { label: t('Select previous segment'), disabled: !isFileOpened, onSelect: jumpPrevSegment },
        { label: t('Select next segment'), disabled: !isFileOpened, onSelect: jumpNextSegment },
        { label: t('Jump to current segment\'s start time'), disabled: !isFileOpened, onSelect: jumpCutStart },
        { label: t('Jump to current segment\'s end time'), disabled: !isFileOpened, onSelect: jumpCutEnd },
        { label: t('Seek previous keyframe'), disabled: !hasVideo, onSelect: () => seekClosestKeyframe(-1) },
        { label: t('Seek next keyframe'), disabled: !hasVideo, onSelect: () => seekClosestKeyframe(1) },
      ],
    },
    {
      title: t('Convert / remux'),
      items: [
        { label: `${t('Lossless remux')}…`, disabled: !isFileOpened, onSelect: onRemuxCurrentFile },
      ],
    },
    {
      items: [
        { label: t('Fit to window', { defaultValue: '适应窗口' }), onSelect: timelineToggleComfortZoom },
        { label: t('Loop selected segments in order'), onSelect: toggleLoopSelectedSegments },
      ],
    },
    {
      items: [
        { label: t('Close file and clean up'), tone: 'warning', onSelect: cleanupFilesDialog },
      ],
    },
  ], [t, showThumbnails, hasVideo, toggleShowThumbnails, keyframesEnabled, toggleShowKeyframes, isFileOpened, jumpTimelineStart, jumpTimelineEnd, jumpPrevSegment, jumpNextSegment, jumpCutStart, jumpCutEnd, seekClosestKeyframe, onRemuxCurrentFile, timelineToggleComfortZoom, toggleLoopSelectedSegments, cleanupFilesDialog]);

  const handleChangePlaybackRateClick = useCallback(async () => {
    const newRate = await askForPlaybackRate({ detectedFps, outputPlaybackRate });
    if (newRate != null) setOutputPlaybackRate(newRate);
  }, [detectedFps, outputPlaybackRate, setOutputPlaybackRate]);

  const rotationStr = `${rotation}°`;

  return (
    <div className="main-panel-header no-user-select" style={{ opacity: isFileOpened ? 1 : 0.5 }}>
      {filePath != null ? (
        <PathBreadcrumb filePath={filePath} rootDir={rootDir} />
      ) : (
        <div className="main-panel-title">
          <span className="main-panel-title-name">{t('No file is loaded')}</span>
        </div>
      )}

      <div className="main-panel-tools">
        {isFileOpened && !simpleMode && (
          <>
            <Select
              style={{ width: '4.5em' }}
              value={zoomOptions.includes(zoom) ? zoom.toString() : ''}
              title={t('Zoom')}
              onChange={withBlur((e) => setZoom(() => parseInt(e.target.value, 10)))}
            >
              <option key="" value="" disabled>{t('Zoom')}</option>
              {zoomOptions.map((val) => (
                <option key={val} value={String(val)}>{t('Zoom')} {val}x</option>
              ))}
            </Select>

            <span title={t('Playback rate')} style={{ color: 'var(--text-muted)', fontSize: 11 }}>
              {playbackRate.toFixed(1)}
            </span>

            <button
              type="button"
              className="clickable-icon main-panel-tool with-value"
              title={t('Change FPS')}
              onClick={handleChangePlaybackRateClick}
            >
              <GaugeIcon size={16} />
              {detectedFps != null && <span>{(detectedFps * outputPlaybackRate).toFixed(3)}</span>}
            </button>

            {hasVideo && (
              <button
                type="button"
                className="clickable-icon main-panel-tool with-value"
                title={`${t('Set output rotation. Current: ')} ${isRotationSet ? rotationStr : t('Don\'t modify')}`}
                onClick={increaseRotation}
                style={{ color: isRotationSet ? primaryTextColor : undefined }}
              >
                <RotateCcwIcon size={16} />
                {isRotationSet && <span>{rotationStr}</span>}
              </button>
            )}
          </>
        )}

        {isFileOpened && (
          <button
            type="button"
            className="clickable-icon"
            title={t('Show waveform')}
            aria-label={t('Show waveform')}
            aria-pressed={waveformMode != null}
            disabled={!hasAudio}
            onClick={toggleWaveformMode}
            style={{ color: waveformMode != null ? 'var(--interactive-accent)' : undefined }}
          >
            <AudioWaveformIcon size={16} />
          </button>
        )}

        {extraTools}

        <button
          type="button"
          className="clickable-icon"
          title={t('More settings')}
          aria-label={t('More settings')}
          onClick={openMenu}
        >
          <MoreVerticalIcon size={16} />
        </button>

        <button
          type="button"
          className="clickable-icon main-panel-fullscreen"
          title={t('Toggle fullscreen')}
          aria-label={t('Toggle fullscreen')}
          disabled={!isFileOpened || !hasVideo}
          onClick={onToggleFullscreen}
        >
          {fullscreen ? <MinimizeIcon size={16} /> : <MaximizeIcon size={16} />}
        </button>
      </div>

      {menuAt && <LbMenu x={menuAt.x} y={menuAt.y} groups={menuGroups} onClose={() => setMenuAt(null)} />}
    </div>
  );
}

export default memo(MainPanelHeader);

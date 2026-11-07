import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { ImagesIcon, InfoIcon } from './lucide-icons';
import type { ImageInfo } from './ImageViewer';
import { basename, dirname } from '../util/path';
import type { FileStats, FormatTimecode } from '../types';
import type { FileFfprobeMeta } from '../ffmpeg';

function formatSize(size: number | undefined) {
  if (size == null) return undefined;
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

// eslint-disable-next-line react/display-name
export const ImageInfoPanel = memo(({ filePath, info, size }: {
  filePath: string,
  info: ImageInfo | undefined,
  size: number | undefined,
}) => {
  const { t } = useTranslation();

  return (
    <div className="right-panel-aux no-user-select lc-image-info">
      <div className="right-panel-aux-icon">
        <ImagesIcon size={28} />
      </div>
      <div className="right-panel-aux-title">{basename(filePath)}</div>
      <div className="lc-image-info-list">
        <div><span>{t('Dimensions')}</span><span>{info != null ? `${info.width} × ${info.height}` : '-'}</span></div>
        <div><span>{t('File size')}</span><span>{formatSize(size) ?? '-'}</span></div>
        <div><span>{t('Format')}</span><span>{filePath.split('.').pop()?.toUpperCase() ?? '-'}</span></div>
        <div className="is-path"><span>{t('Folder')}</span><span title={dirname(filePath)}>{dirname(filePath)}</span></div>
      </div>
    </div>
  );
});

// 第 54 轮：视频右栏合并为片段页；空态只保留顶部一行小字，不再用居中大图标/大按钮。
// eslint-disable-next-line react/display-name
// eslint-disable-next-line react/display-name
export const VideoInfoPanel = memo(({
  filePath,
  stats,
  ffprobeMeta,
  detectedFps,
  fileDuration,
  formatTimecode,
}: {
  filePath: string,
  stats: FileStats | undefined,
  ffprobeMeta: FileFfprobeMeta | undefined,
  detectedFps: number | undefined,
  fileDuration: number | undefined,
  formatTimecode: FormatTimecode,
}) => {
  const { t } = useTranslation();

  const videoStream = ffprobeMeta?.streams.find((stream) => stream.codec_type === 'video');
  const audioStream = ffprobeMeta?.streams.find((stream) => stream.codec_type === 'audio');
  const format = ffprobeMeta?.format;

  const duration = fileDuration ?? (format?.duration != null ? Number(format.duration) : undefined);
  const size = stats?.size != null ? Number(stats.size) : (format?.size != null ? Number(format.size) : undefined);
  const resolution = videoStream?.width != null && videoStream.height != null ? `${videoStream.width} × ${videoStream.height}` : undefined;
  const fps = detectedFps ?? (videoStream?.r_frame_rate != null ? Number(videoStream.r_frame_rate.split('/')[0]) / Number(videoStream.r_frame_rate.split('/')[1] ?? 1) : undefined);
  const container = format?.format_long_name ?? format?.format_name;
  const videoCodec = videoStream != null ? [videoStream.codec_name, videoStream.profile, videoStream.pix_fmt].filter(Boolean).join(' · ') : undefined;
  const audioCodec = audioStream != null
    ? [audioStream.codec_name, audioStream.sample_rate != null ? `${audioStream.sample_rate} Hz` : undefined, audioStream.channels != null ? `${audioStream.channels} ch` : undefined].filter(Boolean).join(' · ')
    : undefined;

  return (
    <div className="lc-media-info no-user-select">
      <div className="lc-media-info-head">
        <InfoIcon size={24} />
        <span>{basename(filePath)}</span>
      </div>
      <div className="lc-image-info-list">
        <div><span>{t('Duration')}</span><span>{duration != null ? formatTimecode({ seconds: duration }) : '-'}</span></div>
        <div><span>{t('Resolution')}</span><span>{resolution ?? '-'}</span></div>
        <div><span>{t('Frame rate')}</span><span>{fps != null && Number.isFinite(fps) ? `${fps.toFixed(3)} fps` : '-'}</span></div>
        <div><span>{t('File size')}</span><span>{formatSize(size) ?? '-'}</span></div>
        <div><span>{t('Modified')}</span><span>{stats?.mtime != null ? new Date(stats.mtime).toLocaleString() : '-'}</span></div>
        <div><span>{t('Container')}</span><span>{container ?? '-'}</span></div>
        <div><span>{t('Video')}</span><span>{videoCodec ?? '-'}</span></div>
        <div><span>{t('Audio')}</span><span>{audioCodec ?? '-'}</span></div>
        <div className="is-path"><span>{t('Folder')}</span><span title={dirname(filePath)}>{dirname(filePath)}</span></div>
      </div>
    </div>
  );
});

// eslint-disable-next-line react/display-name
export const RightPanelEmpty = memo(({ message }: { message?: string }) => {
  const { t } = useTranslation();
  return <div className="right-panel-empty-note no-user-select">{message ?? t('No file is loaded')}</div>;
});

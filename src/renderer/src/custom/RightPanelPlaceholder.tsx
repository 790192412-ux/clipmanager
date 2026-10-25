import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { ImagesIcon } from './lucide-icons';
import type { ImageInfo } from './ImageViewer';
import { basename, dirname } from '../util/path';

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

// 第 44 轮：右栏空态只保留顶部一行小字，不再用居中的大图标/大按钮。
// 三个功能页（片段 / 捕获帧 / 导出）和图片页共用。
// eslint-disable-next-line react/display-name
export const RightPanelEmpty = memo(({ message }: { message?: string }) => {
  const { t } = useTranslation();
  return <div className="right-panel-empty-note no-user-select">{message ?? t('No file is loaded')}</div>;
});

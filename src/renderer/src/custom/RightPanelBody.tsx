import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import type { FileFfprobeMeta } from '../ffmpeg';
import type { FileStats, FormatTimecode } from '../types';
import type { ImageInfo } from './ImageViewer';
import { ImageInfoPanel, RightPanelEmpty, VideoInfoPanel } from './RightPanelPlaceholder';
import type { RightView } from './RightPanelHeader';

export default function RightPanelBody({
  view,
  imagePath,
  imageInfo,
  imageSize,
  isFileOpened,
  filePath,
  stats,
  ffprobeMeta,
  detectedFps,
  fileDuration,
  formatTimecode,
  segmentList,
  onExportConfirm,
  onOpenExportDetails,
}: {
  view: RightView,
  imagePath: string | undefined,
  imageInfo: ImageInfo | undefined,
  imageSize: number | undefined,
  isFileOpened: boolean,
  filePath: string | undefined,
  stats: FileStats | undefined,
  ffprobeMeta: FileFfprobeMeta | undefined,
  detectedFps: number | undefined,
  fileDuration: number | undefined,
  formatTimecode: FormatTimecode,
  segmentList: ReactNode,
  onExportConfirm: () => Promise<void>,
  onOpenExportDetails: () => void,
}) {
  const { t } = useTranslation();

  if (view === 'details') {
    if (imagePath != null) return <ImageInfoPanel filePath={imagePath} info={imageInfo} size={imageSize} />;
    if (isFileOpened && filePath != null) {
      return (
        <VideoInfoPanel
          filePath={filePath}
          stats={stats}
          ffprobeMeta={ffprobeMeta}
          detectedFps={detectedFps}
          fileDuration={fileDuration}
          formatTimecode={formatTimecode}
        />
      );
    }
    return <RightPanelEmpty />;
  }

  if (!isFileOpened || filePath == null) return <RightPanelEmpty />;
  return (
    <div className="right-panel-export">
      {segmentList}
      <div className="right-panel-export-actions no-user-select">
        <button
          type="button"
          className="mod-cta right-panel-export-action"
          onClick={() => { onExportConfirm().catch(() => undefined); }}
        >
          {t('Quick export')}
        </button>
        <button
          type="button"
          className="mod-secondary right-panel-export-action"
          onClick={onOpenExportDetails}
        >
          {t('Detailed settings')}…
        </button>
      </div>
    </div>
  );
}

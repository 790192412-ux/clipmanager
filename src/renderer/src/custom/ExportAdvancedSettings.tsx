import { useTranslation } from 'react-i18next';

import Switch from '../components/Switch';
import Select from '../components/Select';
import useUserSettings from '../hooks/useUserSettings';
import type { AvoidNegativeTs, PreserveMetadata } from '../../../common/types';
import { SettingGroup, SettingItem } from './SettingItem';

/** 第 43 轮：从导出确认面板搬到设置页的全局导出高级项 */
export default function ExportAdvancedSettings() {
  const { t } = useTranslation();
  const {
    enableSmartCut, setEnableSmartCut,
    movFastStart, setMovFastStart,
    preserveChapters, setPreserveChapters,
    preserveMetadata, setPreserveMetadata,
    preserveMovData, setPreserveMovData,
    segmentsToChapters, setSegmentsToChapters,
    preserveMetadataOnMerge, setPreserveMetadataOnMerge,
    avoidNegativeTs, setAvoidNegativeTs,
    ffmpegExperimental, setFfmpegExperimental,
    autoHvc1Tag, setAutoHvc1Tag,
  } = useUserSettings();

  return (
    <SettingGroup>
      <SettingItem
        name={t('Smart cut (experimental):')}
        description={t('Smart cut is experimental and will not work on all files.')}
      >
        <Switch checked={enableSmartCut} onCheckedChange={setEnableSmartCut} />
      </SettingItem>

      <SettingItem
        name={t('Enable MOV Faststart?')}
        description={t('Enabling this will allow faster playback of the exported file. This makes processing use 3 times as much export I/O, which is negligible for small files but might slow down exporting of large files.')}
      >
        <Switch checked={movFastStart} onCheckedChange={(toggle) => setMovFastStart(toggle)} />
      </SettingItem>

      <SettingItem
        name={t('Preserve chapters')}
        description={t('Whether to preserve chapters from source file.')}
      >
        <Switch checked={preserveChapters} onCheckedChange={(toggle) => setPreserveChapters(toggle)} />
      </SettingItem>

      <SettingItem
        name={t('Preserve metadata')}
        description={t('Whether to preserve metadata from source file. Default: Global (file metadata), per-track and per-chapter metadata will be copied. Non-global: Only per-track and per-chapter metadata will be copied. None: No metadata will be copied')}
      >
        <Select value={preserveMetadata} onChange={(e) => setPreserveMetadata(e.target.value as PreserveMetadata)}>
          <option value={'default' satisfies PreserveMetadata}>{t('Default')}</option>
          <option value={'none' satisfies PreserveMetadata}>{t('None')}</option>
          <option value={'nonglobal' satisfies PreserveMetadata}>{t('Non-global')}</option>
        </Select>
      </SettingItem>

      <SettingItem
        name={t('Preserve all MP4/MOV metadata?')}
        description={t('Preserve all MOV/MP4 metadata tags (e.g. EXIF, GPS position etc.) from source file? Note that some players have trouble playing back files where all metadata is preserved, like iTunes and other Apple software')}
      >
        <Switch checked={preserveMovData} onCheckedChange={(toggle) => setPreserveMovData(toggle)} />
      </SettingItem>

      <SettingItem
        name={t('Create chapters from merged segments? (slow)')}
      >
        <Switch checked={segmentsToChapters} onCheckedChange={(toggle) => setSegmentsToChapters(toggle)} />
      </SettingItem>

      <SettingItem
        name={t('Preserve original metadata when merging? (slow)')}
      >
        <Switch checked={preserveMetadataOnMerge} onCheckedChange={(toggle) => setPreserveMetadataOnMerge(toggle)} />
      </SettingItem>

      <SettingItem
        name={<>ffmpeg <code className="highlighted">avoid_negative_ts</code></>}
        description={t('Controls how negative timestamps are handled during export.')}
      >
        <Select value={avoidNegativeTs} onChange={(e) => setAvoidNegativeTs(e.target.value as AvoidNegativeTs)}>
          <option value={'auto' satisfies AvoidNegativeTs}>auto</option>
          <option value={'make_zero' satisfies AvoidNegativeTs}>make_zero</option>
          <option value={'make_non_negative' satisfies AvoidNegativeTs}>make_non_negative</option>
          <option value={'disabled' satisfies AvoidNegativeTs}>disabled</option>
        </Select>
      </SettingItem>

      <SettingItem
        name={t('"ffmpeg" experimental flag')}
        description={t('Enable experimental ffmpeg features flag?')}
      >
        <Switch checked={ffmpegExperimental} onCheckedChange={setFfmpegExperimental} />
      </SettingItem>

      <SettingItem
        name={t('Automatically set "hvc1" tag for HEVC in MP4/MOV')}
        description={t('Only changes the codec tag, not the video. Apple devices (QuickTime, Safari, iOS) need this tag to play HEVC in MP4/MOV.')}
      >
        <Switch checked={autoHvc1Tag} onCheckedChange={setAutoHvc1Tag} />
      </SettingItem>
    </SettingGroup>
  );
}

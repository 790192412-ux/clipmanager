import type { CSSProperties, Dispatch, ReactNode, SetStateAction } from 'react';
import { memo, useCallback, useMemo, useState } from 'react';
import i18n from 'i18next';
import { useTranslation, Trans } from 'react-i18next';
import type { SweetAlertIcon } from 'sweetalert2';
import { AudioWaveformIcon, CircleHelpIcon, FileOutputIcon, InfoIcon, ListIcon, SettingsIcon, TagIcon, TriangleAlertIcon } from '../custom/lucide-icons';

import ExportButton from './ExportButton';
import ExportModeButton from './ExportModeButton';
import FileNameTemplateEditor from './FileNameTemplateEditor';
import HighlightedText from './HighlightedText';
import Select from './Select';
import Switch from './Switch';

import { primaryTextColor, warningColor } from '../colors';
import { withBlur } from '../util';
import getSwal from '../swal';
import useUserSettings from '../hooks/useUserSettings';
import type { FormatTimecode, SegmentToExport } from '../types';
import type { GenerateOutFileNames } from '../util/outputNameTemplate';
import { defaultCutFileTemplate, defaultCutMergedFileTemplate } from '../util/outputNameTemplate';
import type { FFprobeStream } from '../../../common/ffprobe';
import TextInput from './TextInput';
import type { UseSegments } from '../hooks/useSegments';
import ExportDialog from '../custom/ExportDialog';
import type { LossyMode } from '../../../main';
import type { Frame } from '../ffmpeg';
import type { FindNearestKeyframeTime } from '../hooks/useKeyframes';
import mainApi from '../mainApi';
import { SettingGroup, SettingItem } from '../custom/SettingItem';


const adjustCutFromValues = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const adjustCutToValues = [-10, -9, -8, -7, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

const HelpIcon = ({ onClick, style }: { onClick: () => void, style?: CSSProperties }) => (
  <CircleHelpIcon role="button" onClick={withBlur(onClick)} style={{ cursor: 'pointer', color: primaryTextColor, verticalAlign: 'middle', fontSize: '1.5em', ...style }} />
);

function ShiftTimes({ values, num, setNum }: { values: number[], num: number, setNum: (n: number) => void }) {
  const { t } = useTranslation();
  return (
    <Select value={num} onChange={(e) => setNum(Number(e.target.value))} style={{ height: 20, marginLeft: 5 }}>
      {values.map((v) => <option key={v} value={v}>{t('{{numFrames}} frames', { numFrames: v >= 0 ? `+${v}` : v, count: v })}</option>)}
    </Select>
  );
}

function renderNoticeIcon(notice: { warning?: boolean | undefined } | undefined, style?: CSSProperties) {
  if (!notice) return undefined;
  return notice.warning ? (
    <TriangleAlertIcon style={{ flexShrink: '0', fontSize: '.8em', verticalAlign: 'baseline', color: warningColor, ...style }} />
  ) : (
    <InfoIcon style={{ flexShrink: '0', fontSize: '.8em', verticalAlign: 'baseline', color: 'var(--interactive-accent-hover)', ...style }} />
  );
}

interface Notice {
  warning?: true,
  text: ReactNode,
}

interface GenericNotice {
  warning?: true,
  text: string,
  url?: string,
}

function Notice({ notice }: { notice: Notice | GenericNotice }) {
  const noticeStyle: CSSProperties = {};
  const infoStyle: CSSProperties = { ...noticeStyle, color: primaryTextColor };
  const warningStyle: CSSProperties = { ...noticeStyle, color: warningColor };

  const { text, warning } = notice;
  return (
    <div style={{ ...(warning ? warningStyle : infoStyle), display: 'flex', alignItems: 'center', gap: '0 .5em' }}>
      {renderNoticeIcon({ warning }, { fontSize: '1em', flexShrink: 0 })}
      {' '}
      <span style={{ fontSize: '1em' }}>{text}</span>
    </div>
  );
}

function renderNotice(notice: Notice | undefined) {
  if (notice == null) return null;
  const { text } = notice;
  return (
    <Notice notice={notice} key={typeof text === 'string' ? text : undefined} />
  );
}

function PageNotice({ notice }: { notice: Notice | GenericNotice }) {
  const { url } = 'url' in notice ? notice : { url: undefined };
  return (
    <div className={`lb-page-notice${notice.warning ? ' is-warning' : ''}`}>
      {renderNoticeIcon({ warning: notice.warning }, { fontSize: '1em', marginTop: 2 })}
      <span>{notice.text}</span>
      {url != null && (
        <CircleHelpIcon
          style={{ cursor: 'pointer', fontSize: '1.2em', flexShrink: 0, color: primaryTextColor, marginTop: 1 }}
          title={i18n.t('Learn more')}
          role="button"
          tabIndex={0}
          onClick={() => mainApi.openExternal(url)}
        />
      )}
    </div>
  );
}

const rightIconStyle: CSSProperties = { fontSize: '1.2em', verticalAlign: 'middle' };

type ExportSection = 'overview' | 'range' | 'output' | 'tracks' | 'filenames' | 'fineTuning';

function ExportConfirm({
  areWeCutting,
  segmentsToExport,
  willMerge,
  visible,
  mode,
  onClosePress,
  onExportConfirm,
  outFormat,
  renderOutFmt,
  outputDir,
  numStreamsTotal,
  numStreamsToCopy,
  onShowStreamsSelectorClick,
  cutFileTemplate,
  cutMergedFileTemplate,
  generateCutFileNames,
  generateCutMergedFileNames,
  currentSegIndexSafe,
  segmentsOrInverse,
  mainCopiedThumbnailStreams,
  hvc1NeededStreams,
  autoHvc1AppliedCount,
  needSmartCut,
  isEncoding,
  encBitrate,
  setEncBitrate,
  outputPlaybackRate,
  lossyMode,
  neighbouringKeyFrames,
  findNearestKeyFrameTime,
  formatTimecode,
} : {
  areWeCutting: boolean,
  segmentsToExport: SegmentToExport[],
  willMerge: boolean,
  visible: boolean,
  mode: 'export' | 'settings',
  onClosePress: () => void,
  onExportConfirm: () => void,
  outFormat: string | undefined,
  renderOutFmt: (style: CSSProperties) => ReactNode,
  outputDir: string | undefined,
  numStreamsTotal: number,
  numStreamsToCopy: number,
  onShowStreamsSelectorClick: () => void,
  cutFileTemplate: string,
  cutMergedFileTemplate: string,
  generateCutFileNames: GenerateOutFileNames,
  generateCutMergedFileNames: GenerateOutFileNames,
  currentSegIndexSafe: number,
  segmentsOrInverse: UseSegments['segmentsOrInverse'],
  mainCopiedThumbnailStreams: FFprobeStream[],
  hvc1NeededStreams: FFprobeStream[],
  autoHvc1AppliedCount: number,
  needSmartCut: boolean,
  isEncoding: boolean,
  encBitrate: number | undefined,
  setEncBitrate: Dispatch<SetStateAction<number | undefined>>,
  outputPlaybackRate: number,
  lossyMode: LossyMode | undefined,
  neighbouringKeyFrames: Frame[],
  findNearestKeyFrameTime: FindNearestKeyframeTime,
  formatTimecode: FormatTimecode,
}) {
  const { t } = useTranslation();

  const { autoDeleteMergedSegments, effectiveExportMode, enableOverwriteOutput, setEnableOverwriteOutput, cutFromAdjustmentFrames, setCutFromAdjustmentFrames, cutToAdjustmentFrames, setCutToAdjustmentFrames, setCutFileTemplate, setCutMergedFileTemplate, simpleMode, keyframesEnabled } = useUserSettings();

  const [showAdvanced, setShowAdvanced] = useState(!simpleMode);
  const [activeSection, setActiveSection] = useState<ExportSection>('overview');

  const outFormatLabel = useMemo(() => {
    if (outFormat === 'matroska') return 'MKV';
    if (outFormat === 'mp4') return 'MP4';
    return (outFormat ?? '').toUpperCase();
  }, [outFormat]);

  const totalDuration = useMemo(
    () => segmentsToExport.reduce((acc, seg) => acc + Math.max(0, seg.end - seg.start), 0),
    [segmentsToExport],
  );

  const encodingReason = lossyMode != null ? lossyMode.videoEncoder : (needSmartCut ? t('Smart cut') : undefined);

  // some thumbnail streams (png,jpg etc) cannot always be cut correctly, so we warn if they try to.
  const areWeCuttingProblematicStreams = areWeCutting && mainCopiedThumbnailStreams.length > 0;

  const haveSegmentWithProblematicKeyframe = useMemo(() => {
    if (neighbouringKeyFrames.length === 0) return false; // we don't know
    return segmentsToExport.some(({ start, end }) => {
      const nearestPreviousKeyframeTime = findNearestKeyFrameTime({ time: start, direction: -1 }) ?? 0;
      const segmentDuration = end - start;
      const estimatedExportedSegmentDuration = end - nearestPreviousKeyframeTime;
      // if estimated actual output length of segment is more than 1.5 times the intended segment duration, then we consider it problematic and warn the user about it.
      return estimatedExportedSegmentDuration > segmentDuration * 1.5;
    });
  }, [neighbouringKeyFrames.length, segmentsToExport, findNearestKeyFrameTime]);

  const notices = useMemo(() => {
    const specific: Record<'exportMode' | 'problematicStreams' | 'overwriteOutput', Notice | undefined> = {
      exportMode: effectiveExportMode === 'segments_to_chapters' ? { text: i18n.t('Segments to chapters mode is active, this means that the file will not be cut. Instead chapters will be created from the segments.') } : undefined,
      problematicStreams: areWeCuttingProblematicStreams ? { warning: true, text: <Trans>Warning: Cutting thumbnail tracks is known to cause problems. Consider disabling track {{ trackNumber: mainCopiedThumbnailStreams[0] ? mainCopiedThumbnailStreams[0].index + 1 : 0 }}.</Trans> } : undefined,
      overwriteOutput: enableOverwriteOutput ? { text: t('Existing files will be overwritten without warning!') } : undefined,
    };

    const generic: GenericNotice[] = [];

    if (simpleMode) {
      generic.push({ text: t('You are in simple mode, meaning some functionality has been simplified or hidden.') });
    }

    if ((effectiveExportMode === 'separate' || effectiveExportMode === 'merge' || effectiveExportMode === 'merge+separate') && !areWeCutting) {
      generic.push({ text: t('Exporting whole file without cutting, because there are no segments to export.') });
    }

    if (autoHvc1AppliedCount > 0) {
      generic.push({ text: t('Automatically added the "hvc1" codec tag to {{count}} HEVC track(s). This only changes the tag, not the video.', { count: autoHvc1AppliedCount }) });
    } else if (hvc1NeededStreams.length > 0) {
      generic.push({ warning: true, text: t('Track {{trackNumbers}} is HEVC without the "{{tag}}" codec tag, so it may not play on Apple devices (QuickTime, Safari, iOS). You can set the tag in the track editor.', { trackNumbers: hvc1NeededStreams.map((s) => s.index + 1).join(', '), tag: 'hvc1' }) });
    }

    if (areWeCutting) {
      // https://github.com/mifi/lossless-cut/issues/1809
      if (outFormat === 'flac') {
        generic.push({ text: t('There is a known issue in FFmpeg with cutting FLAC files. The file will be re-encoded, which is still lossless, but the export may be slower.') });
      }
      if (outputPlaybackRate !== 1) {
        generic.push({ warning: true, text: t('Adjusting the output FPS and cutting at the same time will cause incorrect cuts. Consider instead doing it in two separate steps.') });
      }
      if (keyframesEnabled && haveSegmentWithProblematicKeyframe) {
        generic.push({ warning: true, text: t('A segment may result in an unexpectedly long output file length after exporting, because your video file doesn\'t have any keyframes near the start time of the segment you\'re trying to cut.') });
      }
    }

    return {
      generic,
      specific,
    };
  }, [effectiveExportMode, areWeCuttingProblematicStreams, mainCopiedThumbnailStreams, t, enableOverwriteOutput, simpleMode, areWeCutting, outFormat, outputPlaybackRate, keyframesEnabled, haveSegmentWithProblematicKeyframe, hvc1NeededStreams, autoHvc1AppliedCount]);

  const exportModeDescription = useMemo(() => ({
    segments_to_chapters: t('Don\'t cut the file, but instead export an unmodified original which has chapters generated from segments'),
    merge: t('Auto merge segments to one file after export'),
    'merge+separate': t('Auto merge segments into one file after export, but keep exported per-segment files too'),
    separate: t('Export each segment to a separate file'),
  })[effectiveExportMode], [effectiveExportMode, t]);

  const showHelpText = useCallback(({ icon = 'info', timer = 10000, text }: { icon?: SweetAlertIcon, timer?: number, text: string }) => getSwal().toast.fire({ icon, timer, text }), []);

  const onOutFmtHelpPress = useCallback(() => {
    showHelpText({ text: i18n.t('Defaults to same format as input file. You can losslessly change the file format (container) of the file with this option. Not all formats support all codecs. Matroska/MP4/MOV support the most common codecs. Sometimes it\'s even impossible to export to the same output format as input.') });
  }, [showHelpText]);

  const onTracksHelpPress = useCallback(() => {
    showHelpText({ text: i18n.t('Not all formats support all track types, and ClipManager is unable to properly cut some track types, so you may have to sacrifice some tracks by disabling them in order to get correct result.') });
  }, [showHelpText]);

  const onCutFileTemplateHelpPress = useCallback(() => {
    showHelpText({ text: i18n.t('You can customize the file name of the output segment(s) using special variables.', { count: segmentsToExport.length }) });
  }, [segmentsToExport.length, showHelpText]);

  const onCutMergedFileTemplateHelpPress = useCallback(() => {
    showHelpText({ text: i18n.t('You can customize the file name of the merged file using special variables.') });
  }, [showHelpText]);

  const onExportModeHelpPress = useCallback(() => {
    showHelpText({ text: exportModeDescription });
  }, [exportModeDescription, showHelpText]);

  const onCutFromAdjustmentFramesHelpPress = useCallback(() => {
    showHelpText({ text: i18n.t('This option allows you to shift all segment start times forward by one or more frames before cutting. This can be useful if the output video starts from the wrong (preceding) keyframe.') });
  }, [showHelpText]);

  const canEditSegTemplate = !willMerge || !autoDeleteMergedSegments;

  const navItems = useMemo(() => [
    { id: 'overview' as const, label: t('Overview'), icon: <InfoIcon size={16} /> },
    { id: 'range' as const, label: t('Export range'), icon: <ListIcon size={16} /> },
    { id: 'output' as const, label: t('Output'), icon: <FileOutputIcon size={16} /> },
    { id: 'tracks' as const, label: t('Tracks'), icon: <AudioWaveformIcon size={16} /> },
    { id: 'filenames' as const, label: t('File names'), icon: <TagIcon size={16} /> },
    ...(areWeCutting || isEncoding ? [{ id: 'fineTuning' as const, label: t('Fine tuning'), icon: <SettingsIcon size={16} /> }] : []),
  ], [areWeCutting, isEncoding, t]);


  const handleEncBitrateToggle = useCallback((checked: boolean) => {
    setEncBitrate(() => (checked ? undefined : 10000));
  }, [setEncBitrate]);

  const handleEncBitrateChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const v = parseInt(e.target.value, 10);
    if (Number.isNaN(v) || v <= 0) return;
    setEncBitrate(v);
  }, [setEncBitrate]);

  return (
    <ExportDialog
      visible={visible}
      title={mode === 'settings' ? t('Detailed settings') : t('Export options')}
      onClosePress={onClosePress}
      navItems={navItems}
      activeNav={activeSection}
      onNavChange={(id) => setActiveSection(id as ExportSection)}
      summary={(
        <div className="lb-export-summary">
          <span className="lb-export-summary-count">
            {areWeCutting ? t('{{count}} segments', { count: segmentsToExport.length }) : t('Whole file')}
          </span>
          <span className="lb-export-summary-meta">{formatTimecode({ seconds: totalDuration, shorten: true })}</span>
          <span className="lb-export-summary-meta">{t('Output container')}: {outFormatLabel}</span>
          <span className={`lb-remux-badge ${isEncoding ? 'is-warning' : 'is-ok'}`}>
            {isEncoding ? t('Will re-encode') : t('Lossless stream copy')}
          </span>
          {isEncoding && encodingReason != null && <span className="lb-export-summary-warn">{encodingReason}</span>}
        </div>
      )}
      footer={(
        <>
          <div className="lb-export-footer-spacer" />
          <button type="button" className="mod-secondary lb-export-cancel" onClick={onClosePress}>
            {t('Cancel')}
          </button>
          {mode === 'settings' ? (
            <button type="button" className="mod-cta" onClick={onClosePress} style={{ height: 32, padding: '0 14px', fontSize: 13 }}>
              {t('Confirm')}
            </button>
          ) : (
            <ExportButton
              segmentsToExport={segmentsToExport}
              areWeCutting={areWeCutting}
              onClick={withBlur(() => onExportConfirm())}
              style={{ height: 32, padding: '0 14px', fontSize: 13, boxSizing: 'border-box' }}
            />
          )}
        </>
      )}
    >
      {activeSection === 'overview' && (
        <>
          <div className="lb-export-page-lead">
            <PageNotice
              notice={{
                text: isEncoding
                  ? t('This export will re-encode part or all of the media.')
                  : t('Streams are copied without re-encoding. Changing the output container does not re-encode.'),
              }}
            />
            {notices.generic.map((notice) => <PageNotice key={notice.text} notice={notice} />)}
            {segmentsOrInverse.selected.length !== segmentsOrInverse.all.length && (
              <PageNotice
                notice={{
                  text: t('{{selectedSegments}} of {{nonFilteredSegments}} segments selected', { selectedSegments: segmentsOrInverse.selected.length, nonFilteredSegments: segmentsOrInverse.all.length }),
                }}
              />
            )}
          </div>

          <SettingGroup>
            <SettingItem name={t('Export range')}>
              {areWeCutting ? t('{{count}} segments', { count: segmentsToExport.length }) : t('Whole file')}
            </SettingItem>
            <SettingItem name={t('Total duration')}>{formatTimecode({ seconds: totalDuration, shorten: true })}</SettingItem>
            <SettingItem name={t('Output container')}>{outFormatLabel}</SettingItem>
            <SettingItem name={t('Encoding')}>
              <span className={`lb-remux-badge ${isEncoding ? 'is-warning' : 'is-ok'}`}>
                {isEncoding ? t('Will re-encode') : t('Lossless stream copy')}
              </span>
            </SettingItem>
          </SettingGroup>
        </>
      )}

      {activeSection === 'range' && (
        <SettingGroup>
          <SettingItem
            name={segmentsOrInverse.selected.length > 1 ? t('Export mode for {{segments}} segments', { segments: segmentsOrInverse.selected.length }) : t('Export mode')}
            description={renderNotice(notices.specific['exportMode'])}
          >
            <ExportModeButton selectedSegments={segmentsOrInverse.selected} style={{ height: 30 }} />
            {renderNoticeIcon(notices.specific['exportMode'], rightIconStyle) ?? <HelpIcon onClick={onExportModeHelpPress} />}
          </SettingItem>
          <SettingItem name={t('Selected segments')}>
            {t('{{selectedSegments}} of {{nonFilteredSegments}} segments selected', { selectedSegments: segmentsOrInverse.selected.length, nonFilteredSegments: segmentsOrInverse.all.length })}
          </SettingItem>
        </SettingGroup>
      )}

      {activeSection === 'output' && (
        <SettingGroup>
          <SettingItem
            name={t('Output container format:')}
            description={t('Changes the container only, without re-encoding.')}
          >
            {renderOutFmt({ height: 30, maxWidth: 220 })}
            <HelpIcon onClick={onOutFmtHelpPress} />
          </SettingItem>

          <SettingItem name={t('Save output to path:')}>
            <span
              title={outputDir}
              style={{ display: 'inline-block', maxWidth: 360, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', wordBreak: 'break-all', color: 'var(--text-muted)' }}
            >
              {outputDir}
            </span>
          </SettingItem>

          <SettingItem
            name={t('Overwrite existing files')}
            description={renderNotice(notices.specific['overwriteOutput'])}
          >
            <Switch checked={enableOverwriteOutput} onCheckedChange={setEnableOverwriteOutput} />
            {renderNoticeIcon(notices.specific['overwriteOutput'], rightIconStyle) ?? <HelpIcon onClick={() => showHelpText({ text: t('Overwrite files when exporting, if a file with the same name as the output file name exists?') })} />}
          </SettingItem>
        </SettingGroup>
      )}

      {activeSection === 'tracks' && (
        <SettingGroup>
          <SettingItem
            name={<Trans>Input has {{ numStreamsTotal }} tracks</Trans>}
            description={renderNotice(notices.specific['problematicStreams'])}
          >
            <HighlightedText style={{ cursor: 'pointer' }} onClick={onShowStreamsSelectorClick}>
              <Trans>Keeping {{ numStreamsToCopy }} tracks</Trans>
            </HighlightedText>
            {renderNoticeIcon(notices.specific['problematicStreams'], rightIconStyle) ?? <HelpIcon onClick={onTracksHelpPress} />}
          </SettingItem>
        </SettingGroup>
      )}

      {activeSection === 'filenames' && (
        <>
          <div className="lb-export-page-lead">
            <PageNotice notice={{ text: t('Pre-names are appended to file names automatically (SEG_SUFFIX).') }} />
          </div>

          {canEditSegTemplate && (
            <div className="lb-export-editor-block">
              <div className="lb-export-editor-head">
                <span>{t('Output name(s):', { count: segmentsToExport.length })}</span>
                <HelpIcon onClick={onCutFileTemplateHelpPress} />
              </div>
              <FileNameTemplateEditor mode="separate" template={cutFileTemplate} setTemplate={setCutFileTemplate} defaultTemplate={defaultCutFileTemplate} generateFileNames={generateCutFileNames} currentSegIndexSafe={currentSegIndexSafe} />
            </div>
          )}

          {willMerge && (
            <div className="lb-export-editor-block">
              <div className="lb-export-editor-head">
                <span>{t('Merged output file name:')}</span>
                <HelpIcon onClick={onCutMergedFileTemplateHelpPress} />
              </div>
              <FileNameTemplateEditor mode="merge-segments" template={cutMergedFileTemplate} setTemplate={setCutMergedFileTemplate} defaultTemplate={defaultCutMergedFileTemplate} generateFileNames={generateCutMergedFileNames} />
            </div>
          )}
        </>
      )}

      {activeSection === 'fineTuning' && (areWeCutting || isEncoding) && (
        <SettingGroup>
          <SettingItem name={t('Show advanced options')}>
            <Switch checked={showAdvanced} onCheckedChange={setShowAdvanced} />
          </SettingItem>

          {showAdvanced && areWeCutting && (
            <>
              <SettingItem name={t('Shift all start times')}>
                <ShiftTimes values={adjustCutFromValues} num={cutFromAdjustmentFrames} setNum={setCutFromAdjustmentFrames} />
                <HelpIcon onClick={onCutFromAdjustmentFramesHelpPress} />
              </SettingItem>
              <SettingItem name={t('Shift all end times')}>
                <ShiftTimes values={adjustCutToValues} num={cutToAdjustmentFrames} setNum={setCutToAdjustmentFrames} />
              </SettingItem>
            </>
          )}

          {showAdvanced && isEncoding && (
            <SettingItem name={t('Smart cut auto detect bitrate')}>
              {encBitrate != null && (
                <>
                  <TextInput value={encBitrate} onChange={handleEncBitrateChange} style={{ width: '4em', flexGrow: 0 }} />
                  <span>{t('kbit/s')}</span>
                </>
              )}
              <Switch checked={encBitrate == null} onCheckedChange={handleEncBitrateToggle} />
            </SettingItem>
          )}
        </SettingGroup>
      )}
    </ExportDialog>
  );
}

export default memo(ExportConfirm);

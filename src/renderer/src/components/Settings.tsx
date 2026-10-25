import type { ChangeEventHandler, CSSProperties, ReactNode } from 'react';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
/* __LUCIDE_IMPORT__ */
import { useTranslation } from 'react-i18next';
import invariant from 'tiny-invariant';

import {
  AppWindowIcon,
  BrushCleaningIcon,
  CameraIcon,
  CircleHelpIcon,
  ClockIcon,
  FileIcon,
  FileOutputIcon,
  FilesIcon,
  FlipHorizontalIcon,
  FolderIcon,
  GlobeIcon,
  HashIcon,
  KeyRoundIcon,
  KeyboardIcon,
  MoreVerticalIcon,
  SearchIcon,
  SettingsIcon,
  XIcon,
} from '../custom/lucide-icons';

import CaptureFormatButton from './CaptureFormatButton';
import AutoExportToggler from './AutoExportToggler';
import Switch from './Switch';
import useUserSettings from '../hooks/useUserSettings';
import { askForFfPath } from '../dialogs';
import { getEnableImportChaptersOptions, isMasBuild } from '../util';
import type { SupportedLanguage } from '../../../common/i18n';
import { langNames } from '../../../common/i18n';
import type { Config, EnableImportChapters, ModifierKey, TimecodeFormat } from '../../../common/types.js';
import Select from './Select';
import Button from './Button';
import { getModifierKeyNames } from '../hooks/useTimelineScroll';
import type { TunerType } from '../types';
import Truncated from './Truncated';
import TextInput from './TextInput';
import { dangerColor } from '../colors';
import OutDirSelector from './OutDirSelector.js';
import { SettingGroup, SettingItem } from '../custom/SettingItem';
import ExportAdvancedSettings from '../custom/ExportAdvancedSettings';

type SettingsSectionId = 'general' | 'export' | 'remux' | 'snapshots' | 'input' | 'ui' | 'prompts' | 'other';

interface SectionDef { id: SettingsSectionId, label: string, Icon: typeof SettingsIcon }

interface SearchEntry {
  key: string,
  section: SettingsSectionId,
  sectionLabel: string,
  label: string,
  description: string,
  el: HTMLElement,
}

function ModifierKeySetting({ text, value, setValue }: { text: string, value: ModifierKey, setValue: (v: ModifierKey) => void }) {
  return (
    <SettingItem name={text}>
      <Select value={value} onChange={(e) => setValue(e.target.value as ModifierKey)}>
        {Object.entries(getModifierKeyNames()).map(([key, name]) => (
          <option key={key} value={key}>{name}</option>
        ))}
      </Select>
    </SettingItem>
  );
}

function Settings({
  onTunerRequested,
  onKeyboardShortcutsDialogRequested,
  askForCleanupChoices,
  toggleStoreProjectInWorkingDir,
  showAdvancedSettings,
  setShowAdvancedSettings,
  renderOutFmt,
  renderExportMode,
}: {
  onTunerRequested: (type: TunerType) => void,
  onKeyboardShortcutsDialogRequested: () => void,
  askForCleanupChoices: () => Promise<unknown>,
  toggleStoreProjectInWorkingDir: () => Promise<void>,
  showAdvancedSettings: boolean,
  setShowAdvancedSettings: (v: boolean) => void,
  renderOutFmt: (style?: CSSProperties) => ReactNode,
  renderExportMode: ReactNode,
}) {
  const { t } = useTranslation();

  const { customOutDir, keyframeCut, toggleKeyframeCut, timecodeFormat, setTimecodeFormat, invertCutSegments, setInvertCutSegments, askBeforeClose, setAskBeforeClose, enableImportChapters, setEnableImportChapters, enableAskForFileOpenAction, setEnableAskForFileOpenAction, autoSaveProjectFile, setAutoSaveProjectFile, invertTimelineScroll, setInvertTimelineScroll, language, setLanguage, hideNotifications, setHideNotifications, hideOsNotifications, setHideOsNotifications, autoLoadTimecode, setAutoLoadTimecode, enableAutoHtml5ify, setEnableAutoHtml5ify, customFfPath, setCustomFfPath, storeProjectInWorkingDir, mouseWheelZoomModifierKey, setMouseWheelZoomModifierKey, mouseWheelFrameSeekModifierKey, setMouseWheelFrameSeekModifierKey, mouseWheelKeyframeSeekModifierKey, setMouseWheelKeyframeSeekModifierKey, segmentMouseModifierKey, setSegmentMouseModifierKey, captureFrameMethod, setCaptureFrameMethod, captureFrameQuality, setCaptureFrameQuality, captureFrameFileNameFormat, setCaptureFrameFileNameFormat, enableNativeHevc, setEnableNativeHevc, allowMultipleInstances, setAllowMultipleInstances, preferStrongColors, setPreferStrongColors, theme, setTheme, videoFit, setVideoFit, treatInputFileModifiedTimeAsStart, setTreatInputFileModifiedTimeAsStart, treatOutputFileModifiedTimeAsStart, setTreatOutputFileModifiedTimeAsStart, exportConfirmEnabled, toggleExportConfirmEnabled, storeWindowBounds, setStoreWindowBounds, reducedMotion, setReducedMotion, ffmpegHwaccel, setFfmpegHwaccel, simpleMode, toggleSimpleMode, remuxFormat, setRemuxFormat, remuxFileNameTemplate, setRemuxFileNameTemplate } = useUserSettings();

  const onLangChange = useCallback<ChangeEventHandler<HTMLSelectElement>>((e) => {
    const { value } = e.target;
    const l = value !== '' ? value : null;
    setLanguage(l as SupportedLanguage | null);
  }, [setLanguage]);

  const timecodeFormatOptions = useMemo<Record<TimecodeFormat, string>>(() => ({
    frameCount: t('Frame counts'),
    seconds: t('Total seconds'),
    timecodeWithDecimalFraction: t('Millisecond fractions'),
    timecodeWithFramesFraction: t('Frame fractions'),
  }), [t]);

  const onTimecodeFormatClick = useCallback(() => {
    const keys = Object.keys(timecodeFormatOptions) as TimecodeFormat[];
    let index = keys.indexOf(timecodeFormat);
    if (index === -1 || index >= keys.length - 1) index = 0;
    else index += 1;
    const newKey = keys[index];
    invariant(newKey != null);
    setTimecodeFormat(newKey);
  }, [setTimecodeFormat, timecodeFormat, timecodeFormatOptions]);

  const changeCustomFfPath = useCallback(async () => {
    const newCustomFfPath = await askForFfPath(customFfPath);
    if (newCustomFfPath == null) return;
    setCustomFfPath(newCustomFfPath);
  }, [customFfPath, setCustomFfPath]);

  const clearCustomFfPath = useCallback(() => {
    setCustomFfPath(undefined);
  }, [setCustomFfPath]);

  const [activeSection, setActiveSection] = useState<SettingsSectionId>('general');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchEntry[]>([]);
  const [jumpTarget, setJumpTarget] = useState<{ el: HTMLElement, nonce: number } | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  const sections = useMemo<SectionDef[]>(() => [
    { id: 'general', label: t('General'), Icon: SettingsIcon },
    { id: 'export', label: t('Options affecting exported files'), Icon: FileOutputIcon },
    { id: 'remux', label: t('Lossless remux'), Icon: FilesIcon },
    { id: 'snapshots', label: t('Snapshots and frame extraction'), Icon: CameraIcon },
    { id: 'input', label: t('Keyboard, mouse and input'), Icon: KeyRoundIcon },
    { id: 'ui', label: t('User interface'), Icon: AppWindowIcon },
    { id: 'prompts', label: t('Prompts and dialogs'), Icon: CircleHelpIcon },
    { id: 'other', label: t('Other'), Icon: MoreVerticalIcon },
  ], [t]);

  const visibleSections = useMemo(
    () => sections.filter((section) => section.id !== 'other' || showAdvancedSettings),
    [sections, showAdvancedSettings],
  );

  const runSearch = useCallback((value: string) => {
    setSearchQuery(value);
    const body = bodyRef.current;
    const query = value.trim().toLowerCase();
    if (query === '' || body == null) {
      setSearchResults([]);
      return;
    }

    const sectionLabels = new Map(sections.map((section) => [section.id, section.label]));
    const entries: SearchEntry[] = [];
    body.querySelectorAll<HTMLElement>('.setting-section').forEach((sectionEl) => {
      const section = sectionEl.dataset['section'] as SettingsSectionId | undefined;
      if (section == null) return;
      const sectionLabel = sectionLabels.get(section) ?? '';
      sectionEl.querySelectorAll<HTMLElement>('.setting-item:not(.setting-item-heading)').forEach((el, index) => {
        const label = el.querySelector('.setting-item-name')?.textContent?.trim() ?? '';
        if (label === '') return;
        const description = el.querySelector('.setting-item-description')?.textContent?.trim() ?? '';
        entries.push({ key: `${section}:${index}`, section, sectionLabel, label, description, el });
      });
    });

    setSearchResults(entries.filter((entry) => `${entry.label}\n${entry.description}\n${entry.sectionLabel}`.toLowerCase().includes(query)));
  }, [sections]);

  const groupedSearchResults = useMemo(() => {
    const groups = new Map<SettingsSectionId, SearchEntry[]>();
    for (const entry of searchResults) {
      const list = groups.get(entry.section);
      if (list == null) groups.set(entry.section, [entry]);
      else list.push(entry);
    }
    return visibleSections
      .filter((section) => groups.has(section.id))
      .map((section) => ({ section, entries: groups.get(section.id) ?? [] }));
  }, [searchResults, visibleSections]);

  const handleSectionClick = useCallback((id: SettingsSectionId) => {
    setActiveSection(id);
    setSearchQuery('');
    setSearchResults([]);
    bodyRef.current?.scrollTo({ top: 0 });
  }, []);

  const handleSearchResultClick = useCallback((entry: SearchEntry) => {
    setActiveSection(entry.section);
    setJumpTarget({ el: entry.el, nonce: Date.now() });
  }, []);

  const handleAdvancedSettingsChange = useCallback((value: boolean) => {
    setShowAdvancedSettings(value);
    if (!value) {
      if (activeSection === 'other') setActiveSection('general');
      setSearchQuery('');
      setSearchResults([]);
    }
  }, [activeSection, setShowAdvancedSettings]);

  useEffect(() => {
    if (jumpTarget == null) return undefined;
    const { el } = jumpTarget;
    el.scrollIntoView({ block: 'center', inline: 'nearest' });
    el.classList.add('is-search-hit');
    const timer = window.setTimeout(() => el.classList.remove('is-search-hit'), 2500);
    return () => {
      window.clearTimeout(timer);
      el.classList.remove('is-search-hit');
    };
  }, [jumpTarget]);

  return (
    <div className="lb-settings-main">
      <div className="vertical-tab-header">
        <div className="setting-search-container">
          <div className="lb-settings-search">
            <SearchIcon className="lb-settings-search-icon" size={16} />
            <input
              type="search"
              value={searchQuery}
              placeholder={t('Search settings...')}
              aria-label={t('Search settings...')}
              onChange={(event) => runSearch(event.target.value)}
              spellCheck={false}
            />
            {searchQuery !== '' && (
              <button type="button" className="lb-settings-search-clear" title={t('Clear')} onClick={() => runSearch('')}>
                <XIcon size={14} />
              </button>
            )}
          </div>
        </div>

        {searchQuery.trim() !== '' ? (
          <div className="setting-search-results">
            {groupedSearchResults.length === 0 ? (
              <div className="setting-search-empty">{t('No matching settings')}</div>
            ) : groupedSearchResults.map(({ section, entries }) => (
              <div key={section.id} className="setting-search-result-group">
                <div className="vertical-tab-header-group-title">{section.label}</div>
                <div className="vertical-tab-header-group-items">
                  {entries.map((entry) => (
                    <button
                      key={entry.key}
                      type="button"
                      className="vertical-tab-nav-item setting-search-result-item"
                      onClick={() => handleSearchResultClick(entry)}
                    >
                      <span className="setting-search-result-tab-text">
                        <span className="setting-search-result-tab-label">{entry.label}</span>
                        {entry.description !== '' && <span className="setting-search-result-tab-sublabel">{entry.description}</span>}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="vertical-tab-header-group-container">
            <div className="vertical-tab-header-group">
              <div className="vertical-tab-header-group-title">{t('Options')}</div>
              <div className="vertical-tab-header-group-items">
                {visibleSections.map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    className={`vertical-tab-nav-item${activeSection === id ? ' is-active' : ''}`}
                    onClick={() => handleSectionClick(id)}
                  >
                    <span className="vertical-tab-nav-item-icon"><Icon /></span>
                    <span className="vertical-tab-nav-item-title">{label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="lb-settings-body" ref={bodyRef}>
        <section className="setting-section" data-section="general" hidden={activeSection !== 'general'}>
          <SettingGroup>
            <SettingItem name={<><GlobeIcon style={{ verticalAlign: 'middle', fontSize: '1.2em', marginRight: '.3em' }} /> {t('App language')}</>}>
              <Select value={language ?? ''} onChange={onLangChange}>
                <option key="" value="">{t('System language')}</option>
                {Object.keys(langNames).map((lang) => <option key={lang} value={lang}>{langNames[lang as keyof typeof langNames]}</option>)}
              </Select>
            </SettingItem>

            <SettingItem
              name={t('Show advanced settings')}
              description={!showAdvancedSettings ? t('Advanced settings are currently not visible.') : undefined}
            >
              <Switch checked={showAdvancedSettings} onCheckedChange={handleAdvancedSettingsChange} />
            </SettingItem>

            <SettingItem
              name={t('Show export options screen before exporting?')}
              description={t('This gives you an overview of the export and allows you to customise more parameters before exporting, like changing the output file name.')}
            >
              <Switch checked={exportConfirmEnabled} onCheckedChange={toggleExportConfirmEnabled} />
            </SettingItem>

            {showAdvancedSettings && (
            <SettingItem name={t('Auto save project file?')}>
              <Switch checked={autoSaveProjectFile} onCheckedChange={setAutoSaveProjectFile} />
            </SettingItem>
            )}

            {showAdvancedSettings && (
            <SettingItem name={t('Store project file (.llc) in the working directory or next to loaded media file?')}>
              <Button disabled={!autoSaveProjectFile} onClick={toggleStoreProjectInWorkingDir}>
                {storeProjectInWorkingDir ? <FolderIcon style={{ verticalAlign: 'middle', fontSize: '1.1em', marginRight: '.3em' }} /> : <FileIcon style={{ verticalAlign: 'middle', fontSize: '1.1em', marginRight: '.3em' }} />}
                {storeProjectInWorkingDir ? t('Store in working directory') : t('Store next to media file')}
              </Button>
            </SettingItem>
            )}

            {showAdvancedSettings && !isMasBuild && (
            <SettingItem
              name={t('Custom FFmpeg directory (experimental)')}
              description={t('This allows you to specify custom FFmpeg and FFprobe binaries to use. Make sure the "ffmpeg" and "ffprobe" executables exist in the same directory, and then select the directory.')}
            >
              <Truncated maxWidth="15em">{customFfPath}</Truncated>
              <Button onClick={changeCustomFfPath}>
                <SettingsIcon style={{ verticalAlign: 'middle', marginRight: '.4em' }} />{customFfPath ? t('Using external ffmpeg') : t('Using built-in ffmpeg')}
              </Button>
              {customFfPath && (
              <Button onClick={clearCustomFfPath} title={t('Clear')}>
                <XIcon />
              </Button>
              )}
            </SettingItem>
            )}

            {showAdvancedSettings && (
            <SettingItem name={t('Allow multiple instances of LosslessCut to run concurrently? (experimental)')}>
              <Switch checked={allowMultipleInstances} onCheckedChange={setAllowMultipleInstances} />
            </SettingItem>
            )}
          </SettingGroup>
        </section>

        <section className="setting-section" data-section="export" hidden={activeSection !== 'export'}>
          <SettingGroup>
            <SettingItem
              name={t('Choose cutting mode: Remove or keep selected segments from video when exporting?')}
              description={invertCutSegments ? (
                <><b>{t('Remove')}</b>: {t('The video inside segments will be discarded, while the video surrounding them will be kept.')}</>
              ) : (
                <><b>{t('Keep')}</b>: {t('The video inside segments will be kept, while the video outside will be discarded.')}</>
              )}
            >
              <Button onClick={() => setInvertCutSegments((v) => !v)}>
                <FlipHorizontalIcon style={{ verticalAlign: 'middle', marginRight: '.3em', color: invertCutSegments ? dangerColor : undefined }} /> {invertCutSegments ? t('Remove') : t('Keep')}
              </Button>
            </SettingItem>

            <SettingItem
              name={t('Working directory')}
              description={t('This is where working files and exported files are stored.')}
            >
              <Truncated maxWidth="15em">{customOutDir}</Truncated>
              <OutDirSelector>
                <Button>
                  {customOutDir ? <FolderIcon style={{ marginRight: '.3em', verticalAlign: 'middle' }} /> : <FileIcon style={{ marginRight: '.3em', verticalAlign: 'middle' }} />}
                  {customOutDir ? t('Custom working directory') : t('Same directory as input file')}...
                </Button>
              </OutDirSelector>
            </SettingItem>

            {/* P1.5：从顶栏搬进来的三个配置项 */}
            <SettingItem
              name={t('Export format (cut/merge)')}
              description={t('This is used for cutting and merging exports. Remux has its own separate format setting.')}
            >
              {renderOutFmt({ maxWidth: 160 })}
            </SettingItem>

            <SettingItem
              name={t('Export mode')}
              description={t('Choose how segments are exported (separate files, merged, or as chapters).')}
            >
              {renderExportMode}
            </SettingItem>

            <SettingItem
              name={t('Simple mode')}
              description={t('You are in simple mode, meaning some functionality has been simplified or hidden.')}
            >
              <Switch checked={simpleMode} onCheckedChange={toggleSimpleMode} />
            </SettingItem>

            {showAdvancedSettings && (
            <SettingItem name={t('Set file modification date/time of output files to:')}>
              <Select value={typeof treatOutputFileModifiedTimeAsStart === 'boolean' ? String(treatOutputFileModifiedTimeAsStart) : 'disabled'} onChange={(e) => setTreatOutputFileModifiedTimeAsStart(e.target.value === 'disabled' ? null : (e.target.value === 'true'))}>
                <option value="disabled">{t('Current time')}</option>
                <option value="true">{t('Source file\'s time plus segment start cut time')}</option>
                <option value="false">{t('Source file\'s time minus segment end cut time')}</option>
              </Select>
            </SettingItem>
            )}

            {showAdvancedSettings && (
            <SettingItem name={t('Treat source file modification date/time as:')}>
              <Select disabled={treatOutputFileModifiedTimeAsStart == null} value={String(treatInputFileModifiedTimeAsStart)} onChange={(e) => setTreatInputFileModifiedTimeAsStart((e.target.value === 'true'))}>
                <option value="true">{t('Start of video')}</option>
                <option value="false">{t('End of video')}</option>
              </Select>
            </SettingItem>
            )}

            <SettingItem
              name={t('Keyframe cut mode')}
              description={keyframeCut ? (
                <>
                  <b>{t('Keyframe cut')}</b>: {t('Cut at the preceding keyframe (not accurate time.) Equiv to')}:<br />
                  <code className="highlighted">ffmpeg -ss N -i input.mp4</code>
                </>
              ) : (
                <>
                  <b>{t('Normal cut')}</b>: {t('Accurate time but could leave an empty portion at the beginning of the video. Equiv to')}:<br />
                  <code className="highlighted">ffmpeg -i input -ss N</code>
                </>
              )}
            >
              <Switch checked={keyframeCut} onCheckedChange={() => toggleKeyframeCut()} />
            </SettingItem>

            <SettingItem name={t('Cleanup files after export?')}>
              <Button onClick={askForCleanupChoices}><BrushCleaningIcon style={{ verticalAlign: 'middle', marginRight: '.3em' }} />{t('Change preferences')}</Button>
            </SettingItem>

            {showAdvancedSettings && (
            <SettingItem
              name={t('Extract unprocessable tracks to separate files or discard them?')}
              description={t('(data tracks such as GoPro GPS, telemetry etc. are not copied over by default because ffmpeg cannot cut them, thus they will cause the media duration to stay the same after cutting video/audio)')}
            >
              <AutoExportToggler />
            </SettingItem>
            )}
          </SettingGroup>

          {showAdvancedSettings && (
            <>
              <div className="setting-item-heading">{t('Advanced export settings')}</div>
              <ExportAdvancedSettings />
            </>
          )}
        </section>

        <section className="setting-section" data-section="remux" hidden={activeSection !== 'remux'}>
          <SettingGroup>
            <SettingItem
              name={t('Remux format')}
              description={t('Lossless remux copies the original streams without re-encoding. MP4 is best for editing in DaVinci Resolve, but cannot hold every track type.')}
            >
              <Select value={remuxFormat ?? 'mp4'} onChange={(e) => setRemuxFormat(e.target.value as 'mp4' | 'matroska')}>
                <option value="mp4">MP4</option>
                <option value="matroska">MKV</option>
              </Select>
            </SettingItem>

            <SettingItem
              name={t('Remux file name template')}
              description={t('Variables: {name} = original file name, {ext} = output extension.')}
            >
              <TextInput
                value={remuxFileNameTemplate ?? '{name}-remux.{ext}'}
                onChange={(e) => setRemuxFileNameTemplate(e.target.value)}
                style={{ width: 280, maxWidth: '100%' }}
              />
            </SettingItem>

            <SettingItem
              name={t('Working directory')}
              description={t('Remux output is saved here. If not set, it is saved next to the source file.')}
            >
              <Truncated maxWidth="15em">{customOutDir}</Truncated>
              <OutDirSelector>
                <Button>{customOutDir ? t('Custom working directory') : t('Same directory as input file')}...</Button>
              </OutDirSelector>
            </SettingItem>
          </SettingGroup>
        </section>

        <section className="setting-section" data-section="snapshots" hidden={activeSection !== 'snapshots'}>
          <SettingGroup>
            <SettingItem name={t('Snapshot capture format')}>
              <CaptureFormatButton showIcon />
            </SettingItem>

            {showAdvancedSettings && (
            <SettingItem
              name={t('Snapshot capture method')}
              description={t('FFmpeg capture method might sometimes capture more correct colors, but the captured snapshot might be off by one or more frames, relative to the preview.')}
            >
              <Button onClick={() => setCaptureFrameMethod((existing) => (existing === 'ffmpeg' ? 'videotag' : 'ffmpeg'))}>
                {captureFrameMethod === 'ffmpeg' ? t('FFmpeg') : t('HTML video tag')}
              </Button>
            </SettingItem>
            )}

            <SettingItem name={t('Snapshot capture quality')}>
              <input type="range" min={1} max={1000} style={{ width: 200 }} value={Math.round(captureFrameQuality * 1000)} onChange={(e) => setCaptureFrameQuality(Math.max(Math.min(1, parseInt(e.target.value, 10) / 1000), 0))} />
              <span>{Math.round(captureFrameQuality * 100)}%</span>
            </SettingItem>

            {showAdvancedSettings && (
            <SettingItem
              name={t('File names of extracted video frames')}
              description={t('Note that this only applies when extracting multiple frames. When "Frame number" is selected, frame numbers are relative to the start of the segment (starting from 1).')}
            >
              <Button onClick={() => setCaptureFrameFileNameFormat((existing) => (existing === 'timestamp' ? 'index' : 'timestamp'))}>
                {captureFrameFileNameFormat === 'timestamp' ? <ClockIcon style={{ verticalAlign: 'middle', marginRight: '.3em' }} /> : <HashIcon style={{ verticalAlign: 'middle', marginRight: '.3em' }} />}
                {captureFrameFileNameFormat === 'timestamp' ? t('Frame timestamp') : t('Frame number')}
              </Button>
            </SettingItem>
            )}
          </SettingGroup>
        </section>

        <section className="setting-section" data-section="input" hidden={activeSection !== 'input'}>
          <SettingGroup>
            <SettingItem name={t('Keyboard & mouse shortcuts')}>
              <Button onClick={onKeyboardShortcutsDialogRequested}><KeyboardIcon style={{ verticalAlign: 'middle', marginRight: '.3em' }} /> {t('Keyboard & mouse shortcuts')}</Button>
            </SettingItem>

            <ModifierKeySetting text={t('Segment manipulation mouse modifier key')} value={segmentMouseModifierKey} setValue={setSegmentMouseModifierKey} />
            <ModifierKeySetting text={t('Mouse wheel zoom modifier key')} value={mouseWheelZoomModifierKey} setValue={setMouseWheelZoomModifierKey} />
            <ModifierKeySetting text={t('Mouse wheel frame seek modifier key')} value={mouseWheelFrameSeekModifierKey} setValue={setMouseWheelFrameSeekModifierKey} />
            <ModifierKeySetting text={t('Mouse wheel keyframe seek modifier key')} value={mouseWheelKeyframeSeekModifierKey} setValue={setMouseWheelKeyframeSeekModifierKey} />

            <SettingItem name={t('Timeline trackpad/wheel sensitivity')}>
              <Button onClick={() => onTunerRequested('wheelSensitivity')}><SettingsIcon style={{ verticalAlign: 'middle', marginRight: '.4em' }} />{t('Change value')}</Button>
            </SettingItem>

            <SettingItem name={t('Timeline keyboard seek interval')}>
              <Button onClick={() => onTunerRequested('keyboardNormalSeekSpeed')}><SettingsIcon style={{ verticalAlign: 'middle', marginRight: '.4em' }} /> {t('Change value')}</Button>
            </SettingItem>

            <SettingItem name={t('Timeline keyboard seek interval (longer)')}>
              <Button onClick={() => onTunerRequested('keyboardSeekSpeed2')}><SettingsIcon style={{ verticalAlign: 'middle', marginRight: '.4em' }} /> {t('Change value')}</Button>
            </SettingItem>

            <SettingItem name={t('Timeline keyboard seek interval (longest)')}>
              <Button onClick={() => onTunerRequested('keyboardSeekSpeed3')}><SettingsIcon style={{ verticalAlign: 'middle', marginRight: '.4em' }} /> {t('Change value')}</Button>
            </SettingItem>

            <SettingItem name={t('Timeline keyboard seek acceleration')}>
              <Button onClick={() => onTunerRequested('keyboardSeekAccFactor')}><SettingsIcon style={{ verticalAlign: 'middle', marginRight: '.4em' }} /> {t('Change value')}</Button>
            </SettingItem>

            <SettingItem name={t('Invert timeline trackpad/wheel direction?')}>
              <Switch checked={invertTimelineScroll ?? false} onCheckedChange={setInvertTimelineScroll} />
            </SettingItem>
          </SettingGroup>
        </section>

        <section className="setting-section" data-section="ui" hidden={activeSection !== 'ui'}>
          <SettingGroup>
            {showAdvancedSettings && (
            <SettingItem name={t('Remember window size and position')}>
              <Switch checked={storeWindowBounds} onCheckedChange={setStoreWindowBounds} />
            </SettingItem>
            )}

            {showAdvancedSettings && (
            <SettingItem name={t('Waveform height')}>
              <Button onClick={() => onTunerRequested('waveformHeight')}><SettingsIcon style={{ verticalAlign: 'middle', marginRight: '.4em' }} /> {t('Change value')}</Button>
            </SettingItem>
            )}

            {showAdvancedSettings && (
            <SettingItem name={t('Auto load timecode from file as an offset in the timeline?')}>
              <Switch checked={autoLoadTimecode} onCheckedChange={setAutoLoadTimecode} />
            </SettingItem>
            )}

            {showAdvancedSettings && (
            <SettingItem name={t('Try to automatically convert to supported format when opening unsupported file?')}>
              <Switch checked={enableAutoHtml5ify} onCheckedChange={setEnableAutoHtml5ify} />
            </SettingItem>
            )}

            <SettingItem name={t('Theme')}>
              <Select value={theme} onChange={(e) => setTheme(e.target.value as Config['theme'])}>
                {Object.entries({ system: t('System default'), dark: t('Dark'), light: t('Light') } satisfies Record<Config['theme'], string>).map(([key, value]) => (
                  <option key={key} value={key}>{value}</option>
                ))}
              </Select>
            </SettingItem>

            {showAdvancedSettings && (
            <SettingItem name={t('Video preview scaling')}>
              <Select value={videoFit} onChange={(e) => setVideoFit(e.target.value as Config['videoFit'])}>
                {Object.entries({ contain: t('Fit to window'), 'scale-down': t('Fit to window, but don\'t enlarge'), cover: t('Fill window (crop)'), fill: t('Stretch to window'), none: t('Original size') } satisfies Record<Config['videoFit'], string>).map(([key, value]) => (
                  <option key={key} value={key}>{value}</option>
                ))}
              </Select>
            </SettingItem>
            )}

            <SettingItem name={t('Prefer strong colors')}>
              <Switch checked={preferStrongColors} onCheckedChange={setPreferStrongColors} />
            </SettingItem>

            <SettingItem name={t('Reduce motion in user interface')}>
              <Select value={reducedMotion} onChange={(e) => setReducedMotion(e.target.value as Config['reducedMotion'])}>
                {Object.entries({ user: t('System default'), always: t('Yes'), never: t('No') } satisfies Record<Config['reducedMotion'], string>).map(([key, value]) => (
                  <option key={key} value={key}>{value}</option>
                ))}
              </Select>
            </SettingItem>

            <SettingItem name={t('In timecode show')}>
              <Button onClick={onTimecodeFormatClick}>
                {timecodeFormat === 'frameCount'
                  ? <HashIcon style={{ verticalAlign: 'middle', marginRight: '.3em' }} />
                  : <ClockIcon style={{ verticalAlign: 'middle', marginRight: '.3em' }} />}{timecodeFormatOptions[timecodeFormat]}
              </Button>
            </SettingItem>
          </SettingGroup>
        </section>

        <section className="setting-section" data-section="prompts" hidden={activeSection !== 'prompts'}>
          <SettingGroup>
            <SettingItem name={t('Show notifications')}>
              <Switch checked={!hideOsNotifications} onCheckedChange={(v) => setHideOsNotifications(v ? undefined : 'all')} />
            </SettingItem>

            <SettingItem name={t('Show informational in-app notifications')}>
              <Switch checked={!hideNotifications} onCheckedChange={(v) => setHideNotifications(v ? undefined : 'all')} />
            </SettingItem>

            <SettingItem name={t('Ask for confirmation when closing app or file?')}>
              <Switch checked={askBeforeClose} onCheckedChange={setAskBeforeClose} />
            </SettingItem>

            {showAdvancedSettings && (
            <SettingItem name={t('Ask about what to do when opening a new file when another file is already already open?')}>
              <Switch checked={enableAskForFileOpenAction} onCheckedChange={setEnableAskForFileOpenAction} />
            </SettingItem>
            )}

            {showAdvancedSettings && (
            <SettingItem name={t('Import chapters to segments when opening file')}>
              <Select value={enableImportChapters} onChange={(e) => setEnableImportChapters(e.target.value as EnableImportChapters)}>
                {Object.entries(getEnableImportChaptersOptions() satisfies Record<EnableImportChapters, string>).map(([key, name]) => (
                  <option key={key} value={key}>{name}</option>
                ))}
              </Select>
            </SettingItem>
            )}
          </SettingGroup>
        </section>

        {showAdvancedSettings && (
          <section className="setting-section" data-section="other" hidden={activeSection !== 'other'}>
            <SettingGroup>
              <SettingItem name={t('Enable HEVC / H265 hardware decoding (you may need to turn this off if you have problems with HEVC files)')}>
                <Switch checked={enableNativeHevc} onCheckedChange={setEnableNativeHevc} />
              </SettingItem>

              <SettingItem name={t('Enable FFmpeg `-hwaccel auto` flag. This can improve performance segment auto detection and FFmpeg-assisted playback speed.')}>
                <Switch checked={ffmpegHwaccel === 'auto'} onCheckedChange={(v) => setFfmpegHwaccel(v ? 'auto' : 'none')} />
              </SettingItem>
            </SettingGroup>
          </section>
        )}
      </div>
    </div>
  );
}

export default memo(Settings);

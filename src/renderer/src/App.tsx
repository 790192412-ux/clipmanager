import type { CSSProperties, ReactEventHandler, FocusEventHandler, DragEventHandler } from 'react';
import { memo, useEffect, useState, useCallback, useRef, useMemo, lazy, Suspense } from 'react';
import { AnimatePresence, MotionConfig } from 'motion/react';
import i18n from 'i18next';
import { useTranslation } from 'react-i18next';
import { produce } from 'immer';
import screenfull from 'screenfull';
import type { IpcRendererEvent } from 'electron';
import fromPairs from 'lodash/fromPairs';
import sum from 'lodash/sum';
import invariant from 'tiny-invariant';
import type { SweetAlertOptions } from 'sweetalert2';
import { CircleXIcon, RotateCcwIcon } from './custom/lucide-icons';

import useTimelineScroll from './hooks/useTimelineScroll';
import useUserSettingsRoot from './hooks/useUserSettingsRoot';
import useFfmpegOperations, { maybeMkDeepOutDir, OutputNotWritableError } from './hooks/useFfmpegOperations';
import useKeyframes from './hooks/useKeyframes';
import useWaveform from './hooks/useWaveform';
import useKeyboard from './hooks/useKeyboard';
import useFileFormatState from './hooks/useFileFormatState';
import useFrameCapture from './hooks/useFrameCapture';
import useSegments from './hooks/useSegments';
import useDirectoryAccess from './hooks/useDirectoryAccess';

import type { UserSettingsContextType, AppContextType, SegColorsContextType } from './contexts';
import { UserSettingsContext, SegColorsContext, AppContext } from './contexts';

import NoFileLoaded from './NoFileLoaded';
import FilePicker from './custom/FilePicker';
import MediaSourcePlayer from './MediaSourcePlayer';
import LastCommands from './LastCommands';
import SegmentList from './SegmentList';
import Timeline from './Timeline';
import BottomBar from './BottomBar';
import ValueTuners from './components/ValueTuners';

import BatchFilesList from './components/BatchFilesList';
import Working from './components/Working';
import OutputFormatSelect from './components/OutputFormatSelect';
import * as Dialog from './components/Dialog';

import { isImagePath, listVaultEntries } from './custom/vault';
import { copyEntryPath, createUniqueFolder, getEntryInfo, isSameOrInsidePath, remapEntryPath, showEntryInFolder, trashEntry } from './custom/vaultFs';
import type { VaultMutation } from './custom/vaultFs';
import { runStartupCheck } from './startupCheck';
import { darkModeTransition } from './colors';
import { getSegColor } from './util/colors';
import type {
  FileFfprobeMeta, Frame } from './ffmpeg';
import {
  getStreamFps, isCuttingStart, isCuttingEnd,
  readFileFfprobeMeta, getDefaultOutFormat,
  setCustomFfPath as ffmpegSetCustomFfPath,
  isIphoneHevc, isProblematicAvc1, tryMapChaptersToEdl,
  getTimecodeFromStreams, createChaptersFromSegments,
  RefuseOverwriteError, extractSubtitleTrackToSegments,
  mapRecommendedDefaultFormat,
  getFfCommandLine,
  findNearestKeyFrameTime as findNearestKeyFrameTimeRaw,
} from './ffmpeg';
import { shouldCopyStreamByDefault, getAudioStreams, getRealVideoStreams, isAudioDefinitelyNotSupported, willPlayerProperlyHandleVideo, doesPlayerSupportHevcPlayback, getSubtitleStreams, enableVideoTrack, enableAudioTrack, canHtml5PlayerPlayStreams, isMatroska } from './util/streams';
import { needsHvc1Tag } from './util/metadata';
import { exportEdlFile, readEdlFile, loadClipManagerProject, askForEdlImport } from './edlStore';
import { formatYouTube, getFrameCountRaw, formatTsvHuman } from './edlFormats';
import {
  getOutPath, getOutDir,
  dragPreventer,
  havePermissionToReadFile, resolvePathIfNeeded, getPathReadAccessError, findExistingHtml5FriendlyFile,
  isOutOfSpaceError, readFileSize, readFileSizes, checkFileSizes, setDocumentTitle, readVideoTs, readDirRecursively, getImportProjectType,
  calcShouldShowWaveform, calcShouldShowKeyframes, mediaSourceQualities, isExecaError, getStdioString,
  isMuxNotSupported,
  getDownloadMediaOutPath,
  isAbortedError,
  shootConfetti,
  readFileStats,
  makeSourceFileAccessError,
  transferTimestamps,
  getOutFileExtension,
  getSuffixedOutPath,
  getFileDir,
} from './util';
import getSwal, { errorToast, showPlaybackFailedMessage } from './swal';
import { adjustRate } from './util/rate-calculator';
import { askExtractFramesAsImages } from './dialogs/extractFrames';
import type { CleanupChoicesType, OpenFileResponse } from './dialogs';
import { askForOutDir, askForImportChapters, askForFileOpenAction, showDiskFull, showExportFailedDialog, showConcatFailedDialog, openYouTubeChaptersDialog, showRefuseToOverwrite, showOpenDialog, showMuxNotSupported, promptDownloadMediaUrl, showOutputNotWritable, deleteFiles, toastError } from './dialogs';
import { openSendReportDialog } from './reporting';
import { sortSegments, convertSegmentsToChaptersWithGaps, hasAnySegmentOverlap, isDurationValid, getPlaybackAction, getSegmentTags, filterNonMarkers, isInitialSegment } from './segments';
import type { GenerateMergedOutFileNamesParams, GeneratedOutFileNames } from './util/outputNameTemplate';
import { generateCutFileNames as generateCutFileNamesRaw, generateCutMergedFileNames as generateCutMergedFileNamesRaw, generateMergedFileNames as generateMergedFileNamesRaw, defaultCutFileTemplate, defaultCutMergedFileTemplate, defaultMergedFileTemplate } from './util/outputNameTemplate';
import { rightBarWidth, leftBarWidth, ffmpegExtractWindow, keyframeSeekFallback, zoomMax } from './util/constants';
import BigWaveform from './components/BigWaveform';
import ExportModeButton from './components/ExportModeButton';

import type { BatchFile, Chapter, EdlExportType, EdlFileType, EdlImportType, FfmpegCommandLog, FilesMeta, FileStats, ParamsByFile, PlaybackMode, SegmentBase, SegmentColorIndex, SegmentTags, StateSegment, TunerType } from './types';
import { goToTimecodeDirectArgsSchema } from './types';
import type { CaptureFormat, KeyboardAction, ApiActionRequest } from '../../common/types.js';
import { openFilesActionArgsSchema } from '../../common/types.js';
import type { FFprobeChapter, FFprobeStream } from '../../common/ffprobe.js';
import { parseFfprobeDuration } from '../../common/util.js';

import useLoading from './hooks/useLoading';
import useVideo from './hooks/useVideo';
import useTimecode from './hooks/useTimecode';
import useSegmentsAutoSave from './hooks/useSegmentsAutoSave';
import useThumbnails from './hooks/useThumbnails';
import useSubtitles from './hooks/useSubtitles';
import useStreamsMeta from './hooks/useStreamsMeta';
import { bottomStyle, videoStyle } from './styles';
import styles from './App.module.css';
import { DirectoryAccessDeclinedError, UserFacingError } from '../errors';
import SwalContainer from './components/SwalContainer';
import ErrorDialog from './components/ErrorDialog';
import useErrorHandling from './hooks/useErrorHandling';
import GenericDialog, { useDialog } from './components/GenericDialog';
import useHtml5ify from './hooks/useHtml5ify';
import Ribbon from './custom/Ribbon';
import TitleBar from './custom/TitleBar';
import RightPanelSubBar from './custom/RightPanelHeader';
import type { RightView } from './custom/RightPanelHeader';
import MainPanelHeader from './custom/MainPanelHeader';
import ImagePanelHeader from './custom/ImagePanelHeader';
import ImageViewer from './custom/ImageViewer';
import type { ImageInfo } from './custom/ImageViewer';
import RemuxDialog from './custom/RemuxDialog';
import type { RemuxStartPayload } from './custom/RemuxDialog';
import type { SessionTab } from './custom/TabStrip';
import HeaderMediaControls from './custom/HeaderMediaControls';
import FullscreenScrubber from './custom/FullscreenScrubber';
import StatusBar from './custom/StatusBar';
import TaskProgress from './custom/TaskProgress';
import { ImageInfoPanel, RightPanelEmpty, VideoInfoPanel } from './custom/RightPanelPlaceholder';
import mainApi from './mainApi.js';
import type { AppEvent } from '../../main/index.js';
import { appDisplayName, projectSubdir } from '../../common/brand.js';
import { parse as parsePath, join as pathJoin, basename, dirname, getCommonDir } from './util/path';

// 第 46 轮：重组件按需加载，减少 dev 首屏模块图和打包体积。
const LazySettings = lazy(() => import('./components/Settings'));
const LazyStreamsSelector = lazy(() => import('./StreamsSelector'));
const LazyConcatDialog = lazy(() => import('./components/ConcatDialog'));
const LazyExportConfirm = lazy(() => import('./components/ExportConfirm'));
const LazyKeyboardShortcuts = lazy(() => import('./components/KeyboardShortcuts'));

type OpenTabMode = 'replace' | 'new' | 'switch';

const { ipcRenderer, webUtils } = window.require('electron');
const { lstat, mkdir } = window.require('node:fs/promises');

const sendRendererMark = (name: string) => {
  ipcRenderer.send('renderer-mark', { name, ms: Math.round(performance.now()) });
};

function getRemuxFileName(template: string | undefined, inputPath: string, ext: string) {
  const { name } = parsePath(inputPath);
  const effectiveTemplate = template == null || template.trim() === '' ? '{name}-remux.{ext}' : template;
  let fileName = effectiveTemplate.replaceAll('{name}', name).replaceAll('{ext}', ext);
  if (!fileName.toLowerCase().endsWith(`.${ext}`)) fileName += `.${ext}`;
  return fileName;
}
const { pathToFileURL, lossyMode, isLinux } = window.require('@electron/remote').require('./index.js');


const hevcPlaybackSupportedPromise = doesPlayerSupportHevcPlayback();
// eslint-disable-next-line unicorn/prefer-top-level-await
hevcPlaybackSupportedPromise.catch((err) => console.error(err));

function emitEvent(appEvent: AppEvent) {
  ipcRenderer.send('appEvent', appEvent satisfies AppEvent);
}

// P1.22 启动优化：记住上次的工作区（文件列表 + 当前文件），下次启动直接进主界面；
// 只有「完全没有上次会话」才当作首次启动、弹「管理仓库」。
// 存 localStorage（不进 configStore，避免上游 schema 合并冲突）。
const SESSION_KEY = 'lc-session';
const LARGE_TRASH_SIZE = 2 * 1024 ** 3;

function formatSize(bytes: number) {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}
interface StartupSession { dir?: string, open?: string }

function readStartupSession(): StartupSession | undefined {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as { dir?: unknown, open?: unknown, files?: unknown };
    // 兼容旧格式（{ files: [...] }）
    const legacyDir = Array.isArray(parsed.files) && typeof parsed.files[0] === 'string' ? dirname(parsed.files[0]) : undefined;
    const dir = typeof parsed.dir === 'string' ? parsed.dir : legacyDir;
    const open = typeof parsed.open === 'string' ? parsed.open : undefined;
    if (!dir && !open) return undefined;
    return { dir, open };
  } catch {
    return undefined;
  }
}

function App() {
  const { t } = useTranslation();

  // Per project state
  const [ffmpegCommandLog, setFfmpegCommandLog] = useState<FfmpegCommandLog>([]);
  const [rotation, setRotation] = useState(360);
  const [progress, setProgress] = useState<number>();
  const [startTimeOffset, setStartTimeOffset] = useState(0);
  const [filePath, setFilePath] = useState<string>();
  // 第 40 轮：图片查看器独立状态；filePath 继续只代表媒体，二者可同时存在
  const [imagePath, setImagePath] = useState<string>();
  const [imageInfo, setImageInfo] = useState<ImageInfo>();
  const [imageSize, setImageSize] = useState<number>();
  const [imageCacheBuster, setImageCacheBuster] = useState(0);
  const [fileDuration, setFileDuration] = useState<number>();
  const [externalFilesMeta, setExternalFilesMeta] = useState<FilesMeta>({});
  const [paramsByFile, setParamsByFile] = useState<ParamsByFile>(new Map());
  const [detectedFps, setDetectedFps] = useState<number>();
  const [mainFileMeta, setMainFileMeta] = useState<{ ffprobeMeta: FileFfprobeMeta, stats: FileStats }>();
  const [streamsSelectorShown, setStreamsSelectorShown] = useState(false);
  const [concatDialogOpen, setConcatDialogOpen] = useState(false);
  const [concatPaths, setConcatPaths] = useState<string[]>([]);
  const [zoomUnrounded, setZoom] = useState(1);
  const [shortestFlag, setShortestFlag] = useState(false);
  const [zoomWindowStartTime, setZoomWindowStartTime] = useState(0);
  const [activeVideoStreamIndex, setActiveVideoStreamIndex] = useState<number>();
  const [activeAudioStreamIndexes, setActiveAudioStreamIndexes] = useState<Set<number>>(new Set());
  const [activeSubtitleStreamIndex, setActiveSubtitleStreamIndex] = useState<number>();
  const [hideCompatPlayer, setHideCompatPlayer] = useState(false);
  const [exportConfirmOpen, setExportConfirmOpen] = useState(false);
  const [exportDialogMode, setExportDialogMode] = useState<'export' | 'settings'>('export');
  const [cacheBuster, setCacheBuster] = useState(0);
  const [currentFileExportCount, setCurrentFileExportCount] = useState(0);
  const [undoRemoval, setUndoRemoval] = useState<{ filePath: string | undefined, segments: StateSegment[], currentSegIndex: number }>();
  const undoRemovalTimerRef = useRef<number>();
  const [quickExportPending, setQuickExportPending] = useState(false);

  const { fileFormat, setFileFormat, detectedFileFormat, setDetectedFileFormat, isCustomFormatSelected } = useFileFormatState();

  // State per application launch
  const [ffmpegInfo, setFfmpegInfo] = useState<Awaited<ReturnType<typeof runStartupCheck>>>();
  const lastOpenedPathRef = useRef<string>(undefined);
  // 首次挂载时 currentVaultDir/filePath 还是空的，不能立刻把上次会话清掉（启动恢复会晚一步）
  const hadVaultSessionRef = useRef(false);
  const [showRightBar, setShowRightBar] = useState(true);
  const [rightView, setRightView] = useState<RightView>('operations');
  // P1.10：右栏顶部图标页签（片段 / 截图 / 导出）—— 后两个先占位，后续接功能
  const [lastCommandsVisible, setLastCommandsVisible] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [filePickerOpen, setFilePickerOpen] = useState(false);
  const [remuxRequest, setRemuxRequest] = useState<{ paths: string[], rootDir?: string }>();
  const [tunerVisible, setTunerVisible] = useState<TunerType>();
  const [keyboardShortcutsVisible, setKeyboardShortcutsVisible] = useState(false);
  const [alwaysConcatMultipleFiles, setAlwaysConcatMultipleFiles] = useState(false);
  const [editingSegmentTagsSegmentIndex, setEditingSegmentTagsSegmentIndex] = useState<number>();
  const [editingSegmentTags, setEditingSegmentTags] = useState<SegmentTags>();
  const [mediaSourceQuality, setMediaSourceQuality] = useState(0);
  const [encBitrate, setEncBitrate] = useState<number | undefined>();
  const [exportCount, setExportCount] = useState(0);
  const [maxKeyframes, setMaxKeyframes] = useState(10000);

  const incrementMediaSourceQuality = useCallback(() => setMediaSourceQuality((v) => (v + 1) % mediaSourceQualities.length), []);

  // Batch state / concat files
  const [batchFiles, setBatchFiles] = useState<BatchFile[]>([]);
  const [leftBarVisible, setLeftBarVisible] = useState(true);
  // P1.11：左栏可拖宽（照 LocalBase：最小 200、松手才落盘）
  const [sideW, setSideW] = useState<number>(() => {
    const v = Number(localStorage.getItem('lc-sidebar-width'));
    return Number.isFinite(v) && v >= 200 ? v : leftBarWidth;
  });
  const [draggingSide, setDraggingSide] = useState(false);
  const sideWRef = useRef(sideW);
  sideWRef.current = sideW;
  // 第 37 轮：右栏和左树一样通高、可拖宽（默认 230，记住上次宽度）
  const [rightW, setRightW] = useState<number>(() => {
    const v = Number(localStorage.getItem('lc-right-sidebar-width'));
    return Number.isFinite(v) && v >= 200 ? v : rightBarWidth;
  });
  const [draggingRight, setDraggingRight] = useState(false);
  const rightWRef = useRef(rightW);
  rightWRef.current = rightW;
  // P1.7：本次会话打开过的文件（中栏标签页）
  const [sessionTabs, setSessionTabs] = useState<SessionTab[]>([]);
  const [recentDirs, setRecentDirs] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('lc-recent-dirs');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  // 上次启动留下的工作区（undefined = 首次启动 → 弹管理仓库）
  const [startupSession] = useState(readStartupSession);
  // 左栏当前展示的目录（切仓库只改它，不改当前打开的文件）
  const [currentVaultDir, setCurrentVaultDir] = useState<string>();
  const [vaultFolders, setVaultFolders] = useState<string[]>([]);
  const [vaultTruncated, setVaultTruncated] = useState(false);
  const [selectedBatchFiles, setSelectedBatchFiles] = useState<string[]>([]);

  const allUserSettings = useUserSettingsRoot();
  const { captureFormat, keyframeCut, preserveMetadata, preserveMetadataOnMerge, preserveMovData, preserveChapters, movFastStart, avoidNegativeTs, autoMerge, timecodeFormat, invertCutSegments, autoExportExtraStreams, askBeforeClose, enableImportChapters, enableAskForFileOpenAction, playbackVolume, autoSaveProjectFile, wheelSensitivity, waveformHeight, invertTimelineScroll, language, ffmpegExperimental, hideNotifications, hideOsNotifications, autoLoadTimecode, autoDeleteMergedSegments, exportConfirmEnabled, segmentsToChapters, simpleMode, cutFileTemplate, cutMergedFileTemplate, mergedFileTemplate, keyboardSeekAccFactor, keyboardNormalSeekSpeed, keyboardSeekSpeed2, keyboardSeekSpeed3, treatInputFileModifiedTimeAsStart, treatOutputFileModifiedTimeAsStart, outFormatLocked, remuxFormat, remuxFileNameTemplate, safeOutputFileName, enableAutoHtml5ify, segmentsToChaptersOnly, keyBindings, enableSmartCut, customFfPath, storeProjectInWorkingDir, enableOverwriteOutput, autoHvc1Tag, mouseWheelZoomModifierKey, mouseWheelFrameSeekModifierKey, mouseWheelKeyframeSeekModifierKey, captureFrameMethod, captureFrameQuality, captureFrameFileNameFormat, enableNativeHevc, cleanupChoices, preferStrongColors, outputFileNameMinZeroPadding, cutFromAdjustmentFrames, cutToAdjustmentFrames, waveformMode: waveformModePreference, thumbnailsEnabled, keyframesEnabled, reducedMotion, ffmpegHwaccel, videoFit, recentCustomOutDirs } = allUserSettings.settings;
  const { setCaptureFormat, setCustomOutDir, setKeyframeCut, setPlaybackVolume, setExportConfirmEnabled, setSimpleMode, setOutFormatLocked, setSafeOutputFileName, setKeyBindings, resetKeyBindings, setStoreProjectInWorkingDir, setCleanupChoices, darkMode, toggleDarkMode, setWaveformMode, setThumbnailsEnabled, setKeyframesEnabled, prefersReducedMotion, customOutDir } = allUserSettings;

  const [showAdvancedSettings, setShowAdvancedSettings] = useState(!simpleMode);

  const { withErrorHandling, handleError, genericError, setGenericError } = useErrorHandling();

  const { showGenericDialog, genericDialog, closeGenericDialog, confirmDialog, openExportFinishedDialog, openCutFinishedDialog, openConcatFinishedDialog, openCleanupFilesDialog, openShiftSegmentsDialog, openDecimateDialog } = useDialog();

  // Note that each action may be multiple key bindings and this will only be the first binding for each action
  const keyBindingByAction = useMemo(() => Object.fromEntries(keyBindings.map((binding) => [binding.action, binding])), [keyBindings]);

  const mainVideoStyle = useMemo<CSSProperties>(() => ({ ...videoStyle, objectFit: videoFit }), [videoFit]);

  const { working, setWorking, workingRef, abortWorking } = useLoading();
  const { videoRef, videoContainerRef, playbackRate, setPlaybackRate, outputPlaybackRate, setOutputPlaybackRate, commandedTime, seekAbs, playingRef, getRelevantTime, setPlaying, onSeeked, relevantTime, onStartPlaying, setCommandedTime, setOutputPlaybackRateState, commandedTimeRef, onStopPlaying, onVideoAbort, playerTime, setPlayerTime, setPlaybackMode, playbackModeRef, playing, play, pause, seekRel } = useVideo({ filePath });
  const { timecodePlaceholder, formatTimecode, parseTimecode, getFrameCount, promptTimecode } = useTimecode({ detectedFps, timecodeFormat, showGenericDialog });
  const { loadSubtitle, subtitlesByStreamId, setSubtitlesByStreamId } = useSubtitles();

  const fileDurationNonZero = isDurationValid(fileDuration) ? fileDuration : 1;
  const zoom = Math.floor(zoomUnrounded);
  const zoomedDuration = isDurationValid(fileDuration) ? fileDuration / zoom : undefined;
  const zoomWindowEndTime = useMemo(() => (zoomedDuration != null ? zoomWindowStartTime + zoomedDuration : undefined), [zoomedDuration, zoomWindowStartTime]);

  useEffect(() => setDocumentTitle({ working: working?.text, progress }), [progress, working?.text]);

  useEffect(() => {
    mainApi.setProgressBar(progress ?? -1);
  }, [progress]);

  useEffect(() => {
    ffmpegSetCustomFfPath(customFfPath);
  }, [customFfPath]);

  const cutFileTemplateOrDefault = cutFileTemplate ?? defaultCutFileTemplate;
  const cutMergedFileTemplateOrDefault = cutMergedFileTemplate ?? defaultCutMergedFileTemplate;
  const mergedFileTemplateOrDefault = mergedFileTemplate ?? defaultMergedFileTemplate;

  useEffect(() => {
    i18n.changeLanguage(language ?? undefined).catch(console.error);
    ipcRenderer.send('setLanguage', language);
  }, [language]);

  const isFileOpened = !!filePath;
  const isImageActive = imagePath != null;
  const effectiveRightView: RightView = imagePath != null ? 'details' : rightView;
  const activePath = imagePath ?? filePath;
  const selectedMediaBatchFiles = useMemo(() => selectedBatchFiles.filter((path) => !isImagePath(path)), [selectedBatchFiles]);
  // 素材库根缺失时从文件列表反推公共目录，保证根目录文件的面包屑只显示文件名
  const breadcrumbRootDir = useMemo(() => {
    const root = currentVaultDir ?? getCommonDir(batchFiles.map((file) => file.path));
    return root === '' ? undefined : root;
  }, [batchFiles, currentVaultDir]);

  useEffect(() => {
    if (imagePath == null) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setImageInfo(undefined);
      setImageSize(undefined);
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setImageInfo(undefined);
    getEntryInfo(imagePath).then(({ size }) => setImageSize(size)).catch(() => setImageSize(undefined));
  }, [imagePath]);

  const [hoveringTime, setHoveringTime] = useState<number>();

  const displayTime = (hoveringTime != null && isFileOpened && !playing ? hoveringTime : relevantTime) + startTimeOffset;

  const onOutputFormatUserChange = useCallback((newFormat: string) => {
    setFileFormat(newFormat);
    setOutFormatLocked(newFormat);
  }, [setFileFormat, setOutFormatLocked]);

  const previousPlaybackVolume = useRef(playbackVolume);
  const toggleMuted = useCallback(() => {
    setPlaybackVolume((volume) => {
      if (volume === 0) {
        return previousPlaybackVolume.current || 1;
      }
      previousPlaybackVolume.current = volume;
      return 0;
    });
  }, [setPlaybackVolume]);

  const toggleShowThumbnails = useCallback(() => setThumbnailsEnabled((v) => !v), [setThumbnailsEnabled]);

  const hideAllNotifications = hideNotifications === 'all';

  const showNotification = useCallback((opts: SweetAlertOptions) => {
    if (!hideAllNotifications) {
      getSwal().toast.fire(opts);
    }
  }, [hideAllNotifications]);

  const showOsNotification = useCallback((text: string) => {
    if (hideOsNotifications == null) {
      // on Linux app name is not shown in notification, see https://github.com/mifi/lossless-cut/issues/2794
      if (isLinux) mainApi.sendOsNotification({ title: appDisplayName, body: text });
      else mainApi.sendOsNotification({ title: text });
    }
  }, [hideOsNotifications]);

  const toggleExportConfirmEnabled = useCallback(() => setExportConfirmEnabled((v) => {
    const newVal = !v;
    showNotification({ text: newVal ? i18n.t('Export options will be shown before exporting.') : i18n.t('Export options will not be shown before exporting.') });
    return newVal;
  }), [setExportConfirmEnabled, showNotification]);

  const toggleShowKeyframes = useCallback(() => {
    setKeyframesEnabled((old) => {
      const enabled = !old;
      if (enabled && !calcShouldShowKeyframes(zoomedDuration)) {
        showNotification({ text: i18n.t('Key frames will show on the timeline. You need to zoom in to view them') });
      }
      return enabled;
    });
  }, [setKeyframesEnabled, showNotification, zoomedDuration]);

  const appendLastCommandsLog = useCallback((command: string) => {
    setFfmpegCommandLog((old) => [...old, { command, time: new Date() }]);
  }, []);
  const appendFfmpegCommandLog = useCallback((args: string[]) => appendLastCommandsLog(getFfCommandLine('ffmpeg', args)), [appendLastCommandsLog]);

  const toggleSegmentsList = useCallback(() => setShowRightBar((v) => !v), []);

  const toggleSafeOutputFileName = useCallback(() => setSafeOutputFileName((v) => {
    if (v) showNotification({ icon: 'info', text: i18n.t('Output file name will not be sanitized, and any special characters will be preserved. This may cause the export to fail and can cause other funny issues. Use at your own risk!') });
    return !v;
  }), [setSafeOutputFileName, showNotification]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.volume = playbackVolume;
  }, [playbackVolume, videoRef]);

  const mainStreams = useMemo(() => mainFileMeta?.ffprobeMeta.streams ?? [], [mainFileMeta?.ffprobeMeta.streams]);
  const mainFileFormat = useMemo(() => mainFileMeta?.ffprobeMeta.format, [mainFileMeta?.ffprobeMeta.format]);
  const mainFileChapters = useMemo(() => mainFileMeta?.ffprobeMeta.chapters, [mainFileMeta?.ffprobeMeta.chapters]);

  const subtitleStreams = useMemo(() => getSubtitleStreams(mainStreams), [mainStreams]);
  const videoStreams = useMemo(() => getRealVideoStreams(mainStreams), [mainStreams]);
  const audioStreams = useMemo(() => getAudioStreams(mainStreams), [mainStreams]);

  const mainVideoStream = useMemo(() => videoStreams[0], [videoStreams]);
  const mainAudioStream = useMemo(() => audioStreams[0], [audioStreams]);

  const activeSubtitle = useMemo(() => (activeSubtitleStreamIndex != null ? subtitlesByStreamId[activeSubtitleStreamIndex] : undefined), [activeSubtitleStreamIndex, subtitlesByStreamId]);
  const activeVideoStream = useMemo(() => (activeVideoStreamIndex != null ? videoStreams.find((stream) => stream.index === activeVideoStreamIndex) : undefined) ?? mainVideoStream, [activeVideoStreamIndex, mainVideoStream, videoStreams]);
  const activeAudioStreams = useMemo(() => {
    let ret: FFprobeStream[] = [];
    if (activeAudioStreamIndexes.size > 0) ret = audioStreams.filter((stream) => activeAudioStreamIndexes.has(stream.index));
    if (ret.length === 0 && mainAudioStream != null) ret = [mainAudioStream];
    return ret;
  }, [activeAudioStreamIndexes, audioStreams, mainAudioStream]);

  // 360 means we don't modify rotation gtrgt
  const isRotationSet = rotation !== 360;
  const effectiveRotation = useMemo(() => (isRotationSet ? rotation : (activeVideoStream?.tags?.rotate ? parseInt(activeVideoStream.tags.rotate, 10) : undefined)), [isRotationSet, activeVideoStream, rotation]);

  const zoomAbs = useCallback((fn: (v: number) => number) => setZoom((z) => Math.min(Math.max(fn(z), 1), zoomMax)), []);
  const zoomRel = useCallback((rel: number) => zoomAbs((z) => z + (rel * (1 + (z / 10)))), [zoomAbs]);

  const comfortZoom = isDurationValid(fileDuration) ? Math.max(fileDuration / 100, 1) : undefined;
  const timelineToggleComfortZoom = useCallback(() => {
    if (!comfortZoom) return;

    zoomAbs((prevZoom) => {
      if (prevZoom === 1) return comfortZoom;
      return 1;
    });
  }, [comfortZoom, zoomAbs]);


  const maxLabelLength = safeOutputFileName ? 100 : 500;

  const checkFileOpened = useCallback(() => {
    if (isFileOpened) return true;
    getSwal().toast.fire({ icon: 'info', title: i18n.t('You need to open a media file first') });
    return false;
  }, [isFileOpened]);

  const {
    cutSegments, cutSegmentsHistory, createSegmentsFromKeyframes, shuffleSegments, detectBlackScenes, detectSilentScenes,
    detectSceneChanges, removeSegment, invertAllSegments, fillSegmentsGaps, combineOverlappingSegments, combineSelectedSegments,
    modifySelectedSegmentTimes, alignSegmentTimesToKeyframes, updateSegOrder, updateSegOrders, reorderSegsByStartTime,
    addSegment, setCutStart, setCutEnd, labelSegment, renameSegments, splitCurrentSegment, focusSegmentAtCursor,
    selectSegmentsAtCursor, createNumSegments, createFixedDurationSegments, createFixedByteSizedSegments, createRandomSegments,
    getSegEstimatedSize, haveInvalidSegs, currentSegIndexSafe, currentCutSeg, inverseCutSegments, clearSegments,
    clearSegColorCounter, loadCutSegments, setCutTime, setCurrentSegIndex, labelSelectedSegments, deselectAllSegments,
    selectAllSegments, selectOnlyCurrentSegment, toggleCurrentSegmentSelected, invertSelectedSegments, removeSelectedSegments,
    restoreCutSegments, replaceSelectedSegments, draftCut, clearDraft, selectSegmentsByLabel, selectSegmentsByExpr,
    selectAllMarkers, mutateSegmentsByExpr, toggleSegmentSelected, selectOnlySegment, selectedSegments, segmentsOrInverse,
    segmentsToExport, duplicateCurrentSegment, duplicateSegment, updateSegAtIndex, findSegmentsAtCursor,
    maybeCreateFullLengthSegment, currentCutSegOrWholeTimeline, segColorCounter,
  } = useSegments({ filePath, workingRef, setWorking, setProgress, videoStream: activeVideoStream, fileDuration, getRelevantTime, maxLabelLength, checkFileOpened, invertCutSegments, segmentsToChaptersOnly, timecodePlaceholder, parseTimecode, appendFfmpegCommandLog, fileDurationNonZero, mainFileMeta: mainFileMeta?.ffprobeMeta, seekAbs, activeVideoStreamIndex, activeAudioStreamIndexes, handleError, showGenericDialog, simpleMode, ffmpegHwaccel });

  const { getEdlFilePath, getLegacyEdlFilePath, projectFileSavePath, getProjectFileSavePath } = useSegmentsAutoSave({ autoSaveProjectFile, storeProjectInWorkingDir, filePath, customOutDir, cutSegments });

  const applyUndoRemoval = useCallback((snapshot: { filePath: string | undefined, segments: StateSegment[], currentSegIndex: number }) => {
    if (snapshot.filePath !== filePath) return;
    restoreCutSegments(snapshot.segments, snapshot.currentSegIndex);
    setUndoRemoval(undefined);
    window.clearTimeout(undoRemovalTimerRef.current);
  }, [filePath, restoreCutSegments]);

  const rememberUndoRemoval = useCallback((count: number) => {
    const snapshot = { filePath, segments: cutSegments, currentSegIndex: currentSegIndexSafe };
    setUndoRemoval(snapshot);
    window.clearTimeout(undoRemovalTimerRef.current);
    undoRemovalTimerRef.current = window.setTimeout(() => setUndoRemoval(undefined), 10000);

    if (!hideAllNotifications) {
      getSwal().toast.fire({
        icon: 'info',
        title: i18n.t('Removed {{count}} segments', { count }),
        showConfirmButton: true,
        confirmButtonText: i18n.t('Undo'),
        timer: 8000,
      }).then((result) => {
        if (result.isConfirmed) applyUndoRemoval(snapshot);
      }).catch(() => undefined);
    }
  }, [applyUndoRemoval, cutSegments, currentSegIndexSafe, filePath, hideAllNotifications]);

  const undoRemovalNow = useCallback(() => {
    if (undoRemoval != null) applyUndoRemoval(undoRemoval);
  }, [applyUndoRemoval, undoRemoval]);

  const removeSelectedSegmentsWithUndo = useCallback(() => {
    if (selectedSegments.length === 0) return;
    rememberUndoRemoval(selectedSegments.length);
    removeSelectedSegments();
  }, [rememberUndoRemoval, removeSelectedSegments, selectedSegments.length]);

  const removeWholeSegmentWithUndo = useCallback((index: number) => {
    if (cutSegments[index] == null) return;
    rememberUndoRemoval(1);
    removeSegment(index, true);
  }, [cutSegments, rememberUndoRemoval, removeSegment]);

  const clearSegmentsWithUndo = useCallback(() => {
    if (cutSegments.length === 0) return;
    rememberUndoRemoval(cutSegments.length);
    clearSegments();
  }, [clearSegments, cutSegments.length, rememberUndoRemoval]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUndoRemoval(undefined);
    window.clearTimeout(undoRemovalTimerRef.current);
  }, [filePath]);

  useEffect(() => () => window.clearTimeout(undoRemovalTimerRef.current), []);

  const { nonCopiedExtraStreams, exportExtraStreams, mainCopiedThumbnailStreams, numStreamsToCopy, toggleStripVideo, toggleStripAudio, toggleStripSubtitle, toggleStripThumbnail, toggleStripAll, copyStreamIdsByFile, setCopyStreamIdsByFile, copyFileStreams, mainCopiedStreams, setCopyStreamIdsForPath, toggleCopyStreamId, isCopyingStreamId, toggleCopyStreamIds, changeEnabledStreamsFilter, applyEnabledStreamsFilter, enabledStreamsFilter, toggleCopyAllStreamsForPath } = useStreamsMeta({ mainStreams, externalFilesMeta, filePath, autoExportExtraStreams, showGenericDialog });

  const onDurationChange = useCallback<ReactEventHandler<HTMLVideoElement>>((e) => {
    // Some files report duration infinity first, then proper duration later
    // Sometimes after seeking to end of file, duration might change
    const { duration: durationNew } = e.currentTarget;
    console.log('onDurationChange', durationNew);
    if (isDurationValid(durationNew)) {
      setFileDuration(durationNew);
      maybeCreateFullLengthSegment(durationNew);
    }
  }, [maybeCreateFullLengthSegment]);

  const segmentsAtCursor = useMemo(() => findSegmentsAtCursor(commandedTime).map((index) => cutSegments[index]), [commandedTime, cutSegments, findSegmentsAtCursor]);
  const firstSegmentAtCursor = useMemo(() => segmentsAtCursor[0], [segmentsAtCursor]);

  const segmentAtCursorRef = useRef<StateSegment>(undefined);
  useEffect(() => {
    segmentAtCursorRef.current = firstSegmentAtCursor;
  }, [firstSegmentAtCursor]);

  const seekRelPercent = useCallback((val: number) => {
    if (!isDurationValid(zoomedDuration)) return;
    seekRel(val * zoomedDuration);
  }, [seekRel, zoomedDuration]);

  const shortStep = useCallback((direction: number) => {
    if (!videoRef.current) return;

    // If we don't know fps, just assume 30 (for example if unknown audio file)
    const fps = detectedFps || 30;

    // try to align with frame
    const currentTimeNearestFrameNumber = getFrameCountRaw(fps, videoRef.current.currentTime);
    invariant(currentTimeNearestFrameNumber != null);
    const nextFrame = currentTimeNearestFrameNumber + direction;
    seekAbs(nextFrame / fps);
  }, [detectedFps, seekAbs, videoRef]);

  const jumpSegStart = useCallback((index: number) => {
    const seg = cutSegments[index];
    if (seg != null) seekAbs(seg.start);
  }, [cutSegments, seekAbs]);
  const jumpSegEnd = useCallback((index: number) => {
    const seg = cutSegments[index];
    if (seg?.end != null) seekAbs(seg.end);
  }, [cutSegments, seekAbs]);
  const jumpCutStart = useCallback(() => jumpSegStart(currentSegIndexSafe), [currentSegIndexSafe, jumpSegStart]);
  const jumpCutEnd = useCallback(() => jumpSegEnd(currentSegIndexSafe), [currentSegIndexSafe, jumpSegEnd]);
  const jumpTimelineStart = useCallback(() => seekAbs(0), [seekAbs]);
  const jumpTimelineEnd = useCallback(() => seekAbs(fileDuration), [fileDuration, seekAbs]);

  // const getSafeCutTime = useCallback((cutTime, next) => ffmpeg.getSafeCutTime(neighbouringFrames, cutTime, next), [neighbouringFrames]);

  const outputDir = getOutDir(customOutDir, filePath);

  const increaseRotation = useCallback(() => {
    setRotation((r) => (r + 90) % 450);
    setHideCompatPlayer(false);
    // Matroska is known not to work, so we warn user. See https://github.com/mifi/lossless-cut/discussions/661
    const supportsRotation = !isMatroska(fileFormat);
    if (!supportsRotation) showNotification({ text: i18n.t('Lossless rotation might not work with this file format. You may try changing to MP4') });
  }, [fileFormat, showNotification]);

  const { ensureWritableOutDir, ensureAccessToSourceDir } = useDirectoryAccess({ setCustomOutDir });

  const toggleCaptureFormat = useCallback(() => setCaptureFormat((f) => {
    const captureFormats: CaptureFormat[] = ['jpeg', 'png', 'webp'];
    let index = captureFormats.indexOf(f);
    if (index === -1) index = 0;
    index += 1;
    if (index >= captureFormats.length) index = 0;
    const newCaptureFormat = captureFormats[index];
    invariant(newCaptureFormat != null);
    return newCaptureFormat;
  }), [setCaptureFormat]);

  const toggleKeyframeCut = useCallback((showMessage?: boolean) => setKeyframeCut((val) => {
    const newVal = !val;
    if (showMessage) {
      if (newVal) showNotification({ title: i18n.t('Keyframe cut enabled'), text: i18n.t('Will now cut at the nearest keyframe before the desired start cutpoint. This is recommended for most files.') });
      else showNotification({ title: i18n.t('Keyframe cut disabled'), text: i18n.t('Will now cut at the exact position, but may leave an empty portion at the beginning of the file. You may have to set the cutpoint a few frames before the next keyframe to achieve a precise cut'), timer: 7000 });
    }
    return newVal;
  }), [showNotification, setKeyframeCut]);

  const toggleSimpleMode = useCallback(() => setSimpleMode((v) => {
    showNotification({ text: v ? i18n.t('Advanced view has been enabled. You will now also see non-essential buttons and functions') : i18n.t('Advanced view disabled. You will now see only the most essential buttons and functions') });
    return !v;
  }), [setSimpleMode, showNotification]);

  const effectiveExportMode = useMemo(() => {
    if (segmentsToChaptersOnly) return 'segments_to_chapters';
    if (autoMerge && autoDeleteMergedSegments) return 'merge';
    if (autoMerge) return 'merge+separate';
    return 'separate';
  }, [autoDeleteMergedSegments, autoMerge, segmentsToChaptersOnly]);

  const changeOutDir = useCallback(async () => {
    const newOutDir = await askForOutDir(outputDir);
    if (newOutDir) setCustomOutDir(newOutDir);
  }, [outputDir, setCustomOutDir]);

  const ensureWritableOutDirWithFilePath = useCallback(async ({ outDir }: { outDir: string | undefined }) => ensureWritableOutDir({ inputPath: filePath, outDir }), [ensureWritableOutDir, filePath]);

  const toggleStoreProjectInWorkingDir = useCallback(async () => {
    const newValue = !storeProjectInWorkingDir;
    const path = getProjectFileSavePath(newValue);
    if (path) { // path will be falsy if no file loaded
      try {
        await ensureAccessToSourceDir(path);
      } catch (err) {
        if (err instanceof DirectoryAccessDeclinedError) return;
        console.error(err);
      }
    }
    setStoreProjectInWorkingDir(newValue);
  }, [ensureAccessToSourceDir, getProjectFileSavePath, setStoreProjectInWorkingDir, storeProjectInWorkingDir]);

  const userSettingsContext = useMemo<UserSettingsContextType>(() => {
    const { settings, ...rest } = allUserSettings;

    return {
      ...settings, ...rest, toggleCaptureFormat, changeOutDir, toggleKeyframeCut, toggleExportConfirmEnabled, toggleSimpleMode, toggleSafeOutputFileName, effectiveExportMode, ensureWritableOutDirWithFilePath,
    };
  }, [allUserSettings, changeOutDir, effectiveExportMode, ensureWritableOutDirWithFilePath, toggleCaptureFormat, toggleExportConfirmEnabled, toggleKeyframeCut, toggleSafeOutputFileName, toggleSimpleMode]);

  const segColorsContext = useMemo<SegColorsContextType>(() => ({
    getSegColor: (seg: SegmentColorIndex | undefined) => {
      const color = getSegColor(seg);
      return preferStrongColors ? color.desaturate(0.2) : color.desaturate(0.6);
    },
    nextSegColorIndex: isInitialSegment(cutSegments) ? segColorCounter : segColorCounter + 1,
  }), [cutSegments, preferStrongColors, segColorCounter]);

  const onActiveSubtitleChange = useCallback(async (index?: number) => {
    if (index == null) {
      setActiveSubtitleStreamIndex(undefined);
      return;
    }
    if (subtitlesByStreamId[index]) { // Already loaded
      setActiveSubtitleStreamIndex(index);
      return;
    }
    const subtitleStream = index != null && subtitleStreams.find((s) => s.index === index);
    if (!subtitleStream || workingRef.current) return;

    setWorking({ text: i18n.t('Loading subtitle') });
    try {
      await withErrorHandling(async () => {
        invariant(filePath != null);
        await loadSubtitle({ filePath, index, subtitleStream });
        setActiveSubtitleStreamIndex(index);
      }, i18n.t('Failed to load subtitles from track {{index}}', { index }));
    } finally {
      setWorking(undefined);
    }
  }, [subtitlesByStreamId, subtitleStreams, workingRef, setWorking, withErrorHandling, filePath, loadSubtitle]);

  const onActiveVideoStreamChange = useCallback((videoStreamIndex?: number) => {
    invariant(videoRef.current);
    setHideCompatPlayer(false);
    enableVideoTrack(videoRef.current, videoStreamIndex);
    setActiveVideoStreamIndex(videoStreamIndex);
  }, [videoRef]);

  const onActiveAudioStreamsChange = useCallback((audioStreamIndexes: Set<number>) => {
    invariant(videoRef.current);
    setHideCompatPlayer(false);
    enableAudioTrack(videoRef.current, [...audioStreamIndexes][0]);
    setActiveAudioStreamIndexes(audioStreamIndexes);
  }, [videoRef]);

  const allFilesMeta = useMemo(() => ({
    ...externalFilesMeta,
    ...(filePath && mainFileMeta != null ? { [filePath]: mainFileMeta.ffprobeMeta } : {}),
  }), [externalFilesMeta, filePath, mainFileMeta]);

  // 第 43 轮：MP4/MOV 的 HEVC 自动补 hvc1（只改 codec tag，不重编码）
  const exportParamsByFile = useMemo(() => {
    if (!autoHvc1Tag) return paramsByFile;

    let changed = false;
    const next = produce(paramsByFile, (draft) => {
      for (const { path, streamIds } of copyFileStreams) {
        const streams = allFilesMeta[path]?.streams ?? [];
        const streamsToTag = streams.filter((stream) => streamIds.includes(stream.index) && needsHvc1Tag({
          stream,
          outFormat: fileFormat,
          customTag: draft.get(path)?.paramsByStream.get(stream.index)?.tag,
        }));

        for (const stream of streamsToTag) {
          if (!draft.has(path)) draft.set(path, { metadata: {}, paramsByStream: new Map() });
          const fileMap = draft.get(path);
          invariant(fileMap != null);
          if (!fileMap.paramsByStream.has(stream.index)) fileMap.paramsByStream.set(stream.index, { metadata: {} });
          const streamParams = fileMap.paramsByStream.get(stream.index);
          invariant(streamParams != null);
          streamParams.tag = 'hvc1';
          changed = true;
        }
      }
    });

    return changed ? next : paramsByFile;
  }, [allFilesMeta, autoHvc1Tag, copyFileStreams, fileFormat, paramsByFile]);

  const hvc1NeededStreamsOriginal = useMemo(() => copyFileStreams.flatMap(({ path, streamIds }) => (allFilesMeta[path]?.streams ?? []).filter((stream) => streamIds.includes(stream.index) && needsHvc1Tag({ stream, outFormat: fileFormat, customTag: paramsByFile.get(path)?.paramsByStream.get(stream.index)?.tag }))), [allFilesMeta, copyFileStreams, fileFormat, paramsByFile]);
  const hvc1NeededStreams = useMemo(() => copyFileStreams.flatMap(({ path, streamIds }) => (allFilesMeta[path]?.streams ?? []).filter((stream) => streamIds.includes(stream.index) && needsHvc1Tag({ stream, outFormat: fileFormat, customTag: exportParamsByFile.get(path)?.paramsByStream.get(stream.index)?.tag }))), [allFilesMeta, copyFileStreams, exportParamsByFile, fileFormat]);
  const autoHvc1AppliedCount = autoHvc1Tag ? hvc1NeededStreamsOriginal.length : 0;

  // total number of streams for ALL files
  const numStreamsTotal = Object.values(allFilesMeta).flatMap(({ streams }) => streams).length;

  const hasAudio = !!mainAudioStream;
  const hasVideo = !!mainVideoStream;

  const forceBigWaveform = !hasVideo && hasAudio;

  const toggleWaveformMode = useCallback(() => {
    if (forceBigWaveform) return;

    // eslint-disable-next-line unicorn/prefer-switch
    if (waveformModePreference === 'waveform') {
      setWaveformMode('big-waveform');
    } else if (waveformModePreference === 'big-waveform') {
      setWaveformMode(undefined);
    } else {
      showNotification({ text: i18n.t('Mini-waveform has been enabled. Click again to enable full-screen waveform') });
      setWaveformMode('waveform');
    }
  }, [forceBigWaveform, setWaveformMode, showNotification, waveformModePreference]);

  const waveformMode = forceBigWaveform ? 'big-waveform' : waveformModePreference;

  const waveformEnabled = hasAudio && waveformMode != null;
  const bigWaveformEnabled = waveformEnabled && waveformMode === 'big-waveform';
  const showThumbnails = thumbnailsEnabled && hasVideo;

  const { thumbnailsSorted, setThumbnails } = useThumbnails({ filePath, zoomedDuration, zoomWindowStartTime, showThumbnails });

  const { neighbouringKeyFrames, findNearestKeyFrameTime, readAllKeyframes, readKeyframesAround, hasKeyframeRangeAround } = useKeyframes({ keyframesEnabled, filePath, commandedTime, videoStream: activeVideoStream, detectedFps, ffmpegExtractWindow, maxKeyframes, currentCutSegOrWholeTimeline, setWorking, setMaxKeyframes, handleError });
  const { waveforms, overviewWaveform, renderOverviewWaveform } = useWaveform({ filePath, relevantTime, waveformEnabled, audioStream: activeAudioStreams[0], ffmpegExtractWindow, fileDuration });

  const generateOverviewWaveform = useCallback(async () => {
    if (working) return;
    try {
      setWorking({ text: t('Generating full overview waveform, this may take a few minutes.') });
      await renderOverviewWaveform();
    } finally {
      setWorking();
    }
  }, [renderOverviewWaveform, setWorking, t, working]);

  const shouldShowKeyframes = keyframesEnabled && hasVideo && calcShouldShowKeyframes(zoomedDuration);
  const shouldShowWaveform = calcShouldShowWaveform(zoomedDuration) || overviewWaveform != null;

  const areWeCutting = useMemo(() => segmentsToExport.some(({ start, end }) => isCuttingStart(start) || isCuttingEnd(end, fileDuration)), [fileDuration, segmentsToExport]);
  const needSmartCut = areWeCutting && enableSmartCut;
  const isEncoding = needSmartCut || lossyMode != null;

  const {
    concatFiles, html5ifyDummy, cutMultiple, concatCutSegments, html5ify, fixInvalidDuration, decimate, extractStreams, tryDeleteFiles, remuxFile,
  } = useFfmpegOperations({ filePath, treatInputFileModifiedTimeAsStart, treatOutputFileModifiedTimeAsStart, isEncoding, lossyMode, enableOverwriteOutput, outputPlaybackRate, cutFromAdjustmentFrames, cutToAdjustmentFrames, appendLastCommandsLog, encCustomBitrate: encBitrate, appendFfmpegCommandLog, ffmpegHwaccel });

  const { previewFilePath, setPreviewFilePath, usingDummyVideo, setUsingDummyVideo, userHtml5ifyCurrentFile, convertFormatBatch, convertFolderFormat, html5ifyAndLoadWithPreferences } = useHtml5ify({
    filePath, hasVideo, hasAudio, workingRef, setWorking, ensureWritableOutDir, customOutDir, selectedBatchFiles, enableAutoHtml5ify, setProgress, html5ify, html5ifyDummy, withErrorHandling, showGenericDialog,
  });

  const compatPlayerRequired = (
    // if user selected an explicit video or audio stream, and the html5 player does not have any track index corresponding to the selected stream index
    (
      (activeVideoStreamIndex != null || activeAudioStreamIndexes.size === 1)
      && videoRef.current != null
      && !canHtml5PlayerPlayStreams(videoRef.current, activeVideoStreamIndex, [...activeAudioStreamIndexes][0])
    )
    // or if selected multiple audio streams (html5 video element doesn't support that)
    || activeAudioStreamIndexes.size > 1
  );
  // if user selected a rotation, but they might want to turn off the rotation preview
  // but allow the user to disable
  const compatPlayerWanted = (isRotationSet && !hideCompatPlayer)
    || usingDummyVideo;

  const compatPlayerEnabled = (compatPlayerRequired || compatPlayerWanted) && (activeVideoStream != null || activeAudioStreams.length > 0);

  useEffect(() => {
    // Reset the user preference when we go from not having compat player to having it
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (compatPlayerEnabled) setHideCompatPlayer(false);
  }, [compatPlayerEnabled]);

  const shouldShowPlaybackStreamSelector = videoStreams.length > 0 || audioStreams.length > 0 || (subtitleStreams.length > 0 && !compatPlayerEnabled);

  const usingPreviewFile = !!previewFilePath;
  const effectiveFilePath = previewFilePath || filePath;
  const imageUrl = useMemo(() => {
    if (imagePath == null) return undefined;
    return `${pathToFileURL(imagePath).href}?v=${imageCacheBuster}`;
  }, [imageCacheBuster, imagePath]);
  useEffect(() => {
    if (!effectiveFilePath) return undefined;
    const url = (() => {
      const baseUrl = pathToFileURL(effectiveFilePath).href;
      // https://github.com/mifi/lossless-cut/issues/1674
      if (cacheBuster !== 0) {
        const qs = new URLSearchParams();
        qs.set('t', String(cacheBuster));
        return `${baseUrl}?${qs.toString()}`;
      }
      return baseUrl;
    })();

    const video = videoRef.current;
    if (video) {
      video.src = url;
    }

    return () => {
      // Apparently this is the correct way to unload a video
      // See commit 260603f613632850c301f72f0fca267b06b688a0
      // and https://github.com/mifi/lossless-cut/issues/2907
      if (video) {
        video.pause();
        video.removeAttribute('src'); // empty source
        video.load();
      }
    };
  }, [cacheBuster, effectiveFilePath, videoRef]);

  const resetState = useCallback(() => {
    console.log('State reset');
    const video = videoRef.current;
    setCommandedTime(0);
    video!.currentTime = 0;
    setPlaybackRate(1);

    // setWorking();
    setPreviewFilePath(undefined);
    setUsingDummyVideo(false);
    setPlaying(false);
    playingRef.current = false;
    setPlaybackMode(undefined);
    setFileDuration(undefined);
    cutSegmentsHistory.history[0] = []; // in case we have exceeded capacity
    cutSegmentsHistory.go(0);
    setDetectedFileFormat(undefined);
    setRotation(360);
    setProgress(undefined);
    setStartTimeOffset(0);
    setFilePath(undefined);
    setExternalFilesMeta({});
    setParamsByFile(new Map());
    setDetectedFps(undefined);
    setMainFileMeta(undefined);
    setCopyStreamIdsByFile({});
    setStreamsSelectorShown(false);
    setZoom(1);
    setThumbnails([]);
    setShortestFlag(false);
    setZoomWindowStartTime(0);
    setSubtitlesByStreamId({});
    setActiveAudioStreamIndexes(new Set());
    setActiveVideoStreamIndex(undefined);
    setActiveSubtitleStreamIndex(undefined);
    setHideCompatPlayer(false);
    setExportConfirmOpen(false);
    setOutputPlaybackRateState(1);
    setCurrentFileExportCount(0);
  }, [videoRef, setCommandedTime, setPlaybackRate, setPreviewFilePath, setUsingDummyVideo, setPlaying, playingRef, setPlaybackMode, cutSegmentsHistory, setDetectedFileFormat, setCopyStreamIdsByFile, setThumbnails, setSubtitlesByStreamId, setOutputPlaybackRateState]);


  const showNotNativelySupportedMessage = useCallback(() => {
    showNotification({ timer: 13000, text: i18n.t('File is not natively supported. Preview playback may be slow and of low quality, but the final export will be lossless. You may convert the file from the menu for a better preview.') });
  }, [showNotification]);

  const showPreviewFileLoadedMessage = useCallback((fileName: string) => {
    showNotification({ icon: 'info', text: i18n.t('Loaded existing preview file: {{ fileName }}', { fileName }) });
  }, [showNotification]);

  const handleHideCompatPlayerClick = useCallback(() => {
    setHideCompatPlayer(true);
    setPreviewFilePath(undefined);
    setUsingDummyVideo(false);
  }, [setHideCompatPlayer, setPreviewFilePath, setUsingDummyVideo]);

  const { captureFrameFromTag, captureFrameFromFfmpeg, captureFrameToClipboard, captureFramesRange } = useFrameCapture({ appendFfmpegCommandLog, formatTimecode, treatInputFileModifiedTimeAsStart, treatOutputFileModifiedTimeAsStart, fileDuration });

  const getNewJumpIndex = (oldIndex: number, direction: -1 | 1) => Math.max(oldIndex + direction, 0);

  const jumpSeg = useCallback((params: ({ abs: number } | { rel: -1 | 1 }) & { seek?: true }) => {
    const clamp = (v: number) => Math.max(0, Math.min(v, cutSegments.length - 1));

    const seek = (index: number) => {
      if (params.seek && cutSegments[index]) seekAbs(cutSegments[index].start);
    };

    if ('abs' in params) {
      const index = clamp(params.abs);
      setCurrentSegIndex(index);
      seek(index);
    } else {
      setCurrentSegIndex((old) => {
        const index = clamp(getNewJumpIndex(old, params.rel));
        seek(index);
        return index;
      });
    }
  }, [cutSegments, seekAbs, setCurrentSegIndex]);

  const togglePlay = useCallback(({ resetPlaybackRate, requestPlaybackMode }: { resetPlaybackRate?: boolean, requestPlaybackMode?: PlaybackMode } | undefined = {}) => {
    setPlaybackMode(requestPlaybackMode);

    if (playingRef.current) {
      pause();
      return;
    }

    // If we are using a special playback mode, we might need to do more:
    if (playbackModeRef.current != null) {
      const selectedSegmentsWithoutMarkers = filterNonMarkers(selectedSegments);
      const selectedSegmentAtCursor = selectedSegmentsWithoutMarkers.find((selectedSegment) => selectedSegment.segId === segmentAtCursorRef.current?.segId);
      const isSomeSegmentAtCursor = selectedSegmentAtCursor != null && commandedTimeRef.current != null && selectedSegmentAtCursor.end != null && selectedSegmentAtCursor.end - commandedTimeRef.current > 0.1;
      if (!isSomeSegmentAtCursor) { // if a segment is already at cursor, don't do anything
        // if no segment at cursor, and looping playback mode, continue looping
        if (playbackModeRef.current === 'play-selected-segments' || playbackModeRef.current === 'loop-selected-segments') {
          const firstSelectedSegment = selectedSegmentsWithoutMarkers[0];
          if (firstSelectedSegment != null) {
            const index = cutSegments.findIndex((segment) => segment.segId === firstSelectedSegment.segId);
            if (index !== -1) setCurrentSegIndex(index);
            seekAbs(firstSelectedSegment.start);
          }
        } else if (currentCutSeg != null) {
          // for all other playback modes, seek to start of current segment
          seekAbs(currentCutSeg.start);
        }
      }
    }
    play(resetPlaybackRate);
  }, [setPlaybackMode, playingRef, playbackModeRef, play, pause, selectedSegments, commandedTimeRef, currentCutSeg, cutSegments, setCurrentSegIndex, seekAbs]);

  const onTimeUpdate = useCallback<ReactEventHandler<HTMLVideoElement>>((e) => {
    const { currentTime } = e.currentTarget;
    if (playerTime === currentTime) return;
    setPlayerTime(currentTime);

    const segmentsAtCursorIndexes = findSegmentsAtCursor(commandedTimeRef.current);
    const firstSegmentAtCursorIndex = segmentsAtCursorIndexes[0];
    const playingSegment = firstSegmentAtCursorIndex != null ? cutSegments[firstSegmentAtCursorIndex] : undefined;

    if (playbackModeRef.current != null && playingRef.current && playingSegment && playingSegment.end != null) {
      const nextAction = getPlaybackAction({ playbackMode: playbackModeRef.current, currentTime, playingSegment: { start: playingSegment.start, end: playingSegment.end } });

      const exit = () => {
        setPlaybackMode(undefined);
        pause();
      };

      if (nextAction != null) {
        console.log(nextAction);
        if (nextAction.nextSegment) {
          const selectedSegmentsWithoutMarkers = filterNonMarkers(selectedSegments);

          const index = selectedSegmentsWithoutMarkers.findIndex((selectedSegment) => selectedSegment.segId === playingSegment.segId);
          let newSelectedSegmentIndex = getNewJumpIndex(index !== -1 ? index : 0, 1);
          if (newSelectedSegmentIndex > selectedSegmentsWithoutMarkers.length - 1) {
            // have reached end of last segment
            if (playbackModeRef.current === 'loop-selected-segments') newSelectedSegmentIndex = 0; // start over
            else if (playbackModeRef.current === 'play-selected-segments') exit();
          }
          const nextSelectedSegment = selectedSegmentsWithoutMarkers[newSelectedSegmentIndex];
          if (nextSelectedSegment != null) {
            seekAbs(nextSelectedSegment.start);
            const newIndex = cutSegments.findIndex((segment) => segment.segId === nextSelectedSegment.segId);
            if (newIndex !== -1) setCurrentSegIndex(newIndex);
          }
        }
        if (nextAction.seekTo != null) {
          seekAbs(nextAction.seekTo);
        }
        if (nextAction.exit) {
          exit();
        }
      }
    }
  }, [commandedTimeRef, cutSegments, findSegmentsAtCursor, pause, playbackModeRef, playerTime, playingRef, seekAbs, selectedSegments, setCurrentSegIndex, setPlaybackMode, setPlayerTime]);

  const closeFileWithConfirm = useCallback(async () => {
    if (!isFileOpened || workingRef.current) return false;

    if (askBeforeClose && !(await confirmDialog({ focusConfirm: true, description: i18n.t('Are you sure you want to close the current file?') }))) return false;

    resetState();
    clearSegments();
    if (filePath != null) setSessionTabs((prev) => prev.filter((tab) => tab.path !== filePath));
    return true;
  }, [isFileOpened, workingRef, askBeforeClose, confirmDialog, resetState, clearSegments, filePath]);

  const closeBatch = useCallback(async () => {
    if (askBeforeClose && !(await confirmDialog({ focusConfirm: true, description: i18n.t('Are you sure you want to close the loaded batch of files?') }))) return;
    setBatchFiles([]);
    setSelectedBatchFiles([]);
  }, [askBeforeClose, confirmDialog]);

  const batchListRemoveFile = useCallback((path: string | undefined) => {
    setBatchFiles((existingBatch) => {
      const index = existingBatch.findIndex((existingFile) => existingFile.path === path);
      if (index === -1) return existingBatch;
      const newBatch = [...existingBatch];
      newBatch.splice(index, 1);
      const newItemAtIndex = newBatch[index];
      if (newItemAtIndex != null) setSelectedBatchFiles([newItemAtIndex.path]);
      else if (newBatch.length > 0) setSelectedBatchFiles([newBatch[0]!.path]);
      else setSelectedBatchFiles([]);
      return newBatch;
    });
  }, []);

  const commonSettings = useMemo(() => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { keyBindings: _keyBindings, ...rest } = allUserSettings.settings;
    return { ...rest, ffmpegVersion: ffmpegInfo?.program_version.version };
  }, [allUserSettings.settings, ffmpegInfo?.program_version.version]);

  const openSendReportDialogWithState = useCallback(async (err?: unknown) => {
    const state = {
      ...commonSettings,

      filePath,
      fileFormat,
      externalFilesMeta,
      mainStreams,
      copyStreamIdsByFile,
      cutSegments: cutSegments.map((s) => ({ start: s.start, end: s.end })),
      mainFileFormat,
      rotation,
      shortestFlag,
      effectiveExportMode,
    };

    openSendReportDialog({ err, state });
  }, [commonSettings, copyStreamIdsByFile, cutSegments, effectiveExportMode, externalFilesMeta, fileFormat, filePath, mainFileFormat, mainStreams, rotation, shortestFlag]);

  const openSendConcatReportDialogWithState = useCallback(async (err: unknown, reportState?: object) => {
    const state = { ...commonSettings, ...reportState };
    openSendReportDialog({ err, state });
  }, [commonSettings]);

  const handleExportFailed = useCallback(async (err: unknown) => {
    const sendErrorReport = await showExportFailedDialog({ fileFormat, safeOutputFileName });
    if (sendErrorReport) openSendReportDialogWithState(err);
  }, [fileFormat, safeOutputFileName, openSendReportDialogWithState]);

  const handleConcatFailed = useCallback(async (err: unknown, reportState: object) => {
    const sendErrorReport = await showConcatFailedDialog({ fileFormat });
    if (sendErrorReport) openSendConcatReportDialogWithState(err, reportState);
  }, [fileFormat, openSendConcatReportDialogWithState]);

  const generateCutFileNames = useCallback(async (template: string, outDirOverride?: string) => {
    const effectiveOutDir = outDirOverride ?? outputDir;
    invariant(fileFormat != null && effectiveOutDir != null && filePath != null);
    return generateCutFileNamesRaw({ fileDuration, exportCount, currentFileExportCount, segmentsToExport, template, formatTimecode, isCustomFormatSelected, fileFormat, sourceFile: { path: filePath, ...mainFileMeta }, outputDir: effectiveOutDir, safeOutputFileName, maxLabelLength, outputFileNameMinZeroPadding });
  }, [currentFileExportCount, exportCount, fileDuration, fileFormat, filePath, formatTimecode, isCustomFormatSelected, mainFileMeta, maxLabelLength, outputDir, outputFileNameMinZeroPadding, safeOutputFileName, segmentsToExport]);

  const generateCutMergedFileNames = useCallback(async (template: string, outDirOverride?: string) => {
    const effectiveOutDir = outDirOverride ?? outputDir;
    invariant(fileFormat != null && effectiveOutDir != null && filePath != null);
    return generateCutMergedFileNamesRaw({ template, isCustomFormatSelected, fileFormat, sourceFile: { path: filePath, ...mainFileMeta }, outputDir: effectiveOutDir, safeOutputFileName, maxLabelLength, exportCount, currentFileExportCount, segLabels: segmentsToExport.map((seg) => seg.name ?? '') });
  }, [currentFileExportCount, exportCount, fileFormat, filePath, isCustomFormatSelected, mainFileMeta, maxLabelLength, outputDir, safeOutputFileName, segmentsToExport]);

  const generateMergedFileNames = useCallback(async (params: GenerateMergedOutFileNamesParams) => (
    generateMergedFileNamesRaw({ ...params, isCustomFormatSelected, safeOutputFileName, maxLabelLength, exportCount })
  ), [exportCount, isCustomFormatSelected, maxLabelLength, safeOutputFileName]);

  const userConcatFiles = useCallback(async ({ paths, includeAllStreams, streams, fileFormat: outFormat, clearBatchFilesAfterConcat, generatedFileNames }: {
    paths: string[],
    includeAllStreams: boolean,
    streams: FFprobeStream[],
    fileFormat: string,
    clearBatchFilesAfterConcat: boolean,
    generatedFileNames: GeneratedOutFileNames,
  }) => {
    if (workingRef.current) return;

    const firstPath = paths[0];
    if (!firstPath) return;

    try {
      // need to ensure the output dir is writable, because the user might not yet have opened a file
      const newCustomOutDir = await ensureWritableOutDir({ inputPath: firstPath, outDir: customOutDir });
      if (newCustomOutDir !== customOutDir) {
        // throw user back to the concat dialog because now things might have changed (which could affect overwriting files etc!)
        // also if the user cancels the dialog, `DirectoryAccessDeclinedError` will be thrown and we will return (see catch below)
        return;
      }

      // only after ensuring out dir access, we can close the concat dialog
      setConcatDialogOpen(false);
      setWorking({ text: i18n.t('Merging') });

      const warnings = new Set<string>();
      const notices = new Set<string>();

      const { fileNames, problems } = generatedFileNames;
      if (problems.error != null) {
        console.warn('Merged file name invalid, using default instead', fileNames[0]);
        warnings.add(problems.error);
        warnings.add(t('Fell back to default output file name'));
      }

      const outDir = getOutDir(customOutDir, firstPath);

      const [fileName] = fileNames;
      invariant(fileName != null);
      const outPath = getOutPath({ customOutDir, filePath: firstPath, fileName });

      const chaptersFromSegments = segmentsToChapters
        ? await createChaptersFromSegments({ paths, defaultChapterNames: paths.map((path) => parsePath(path).name), useFileChapters: true })
        : undefined;

      let inputSize: number;
      try {
        inputSize = sum(await readFileSizes(paths));
      } catch (err) {
        console.warn('Unable to read input file sizes', err);
        throw makeSourceFileAccessError();
      }

      // console.log('merge', paths);
      const metadataFromPath = paths[0];
      invariant(metadataFromPath != null);

      await maybeMkDeepOutDir({ outputDir: outDir, fileOutPath: outPath });

      const { haveExcludedStreams } = await concatFiles({ paths, outPath, outDir, outFormat, metadataFromPath, includeAllStreams, streams, ffmpegExperimental, onProgress: setProgress, preserveMovData, movFastStart, preserveMetadataOnMerge, chapters: chaptersFromSegments });

      const outputSize = await readFileSize(outPath); // * 1.06; // testing:)
      const sizeCheckResult = checkFileSizes(inputSize, outputSize);
      if (sizeCheckResult != null) warnings.add(sizeCheckResult);

      if (clearBatchFilesAfterConcat) closeBatch();
      if (!includeAllStreams && haveExcludedStreams) notices.add(i18n.t('Some extra tracks have been discarded. You can change this option before merging.'));
      if (!enableOverwriteOutput) warnings.add(i18n.t('Overwrite output setting is disabled and some files might have been skipped.'));

      if (!hideAllNotifications) {
        showOsNotification(i18n.t('Merge finished'));
        openConcatFinishedDialog({ filePath: outPath, notices: [...notices], warnings: [...warnings] });
      }
      // fs.watch 偶尔会漏掉ffmpeg写完的瞬间，合并成功后显式再刷一次树
      window.dispatchEvent(new Event('lc:refresh-vault'));
      if (currentVaultDir != null && isSameOrInsidePath(currentVaultDir, outPath)) setSelectedBatchFiles([outPath]);
    } catch (err) {
      if (err instanceof DirectoryAccessDeclinedError || isAbortedError(err)) return;

      showOsNotification(i18n.t('Failed to merge'));

      if (isExecaError(err)) {
        console.log('stdout:', getStdioString(err.stdout));
        console.error('stderr:', getStdioString(err.stderr));

        if (isOutOfSpaceError(err)) {
          showDiskFull();
          return;
        }
        if (isMuxNotSupported(err)) {
          showMuxNotSupported();
          return;
        }
      }

      if (err instanceof OutputNotWritableError) {
        showOutputNotWritable();
        return;
      }

      if (err instanceof UserFacingError) {
        errorToast(err.message);
        return;
      }

      const reportState = { includeAllStreams, streams, outFormat, clearBatchFilesAfterConcat };
      handleConcatFailed(err, reportState);
    } finally {
      setWorking(undefined);
      setProgress(undefined);
    }
  }, [workingRef, ensureWritableOutDir, customOutDir, setWorking, segmentsToChapters, concatFiles, ffmpegExperimental, preserveMovData, movFastStart, preserveMetadataOnMerge, closeBatch, enableOverwriteOutput, hideAllNotifications, t, showOsNotification, openConcatFinishedDialog, handleConcatFailed, currentVaultDir]);

  const cleanupFiles = useCallback(async (cleanupChoices2: CleanupChoicesType) => {
    // Store paths before we reset state
    const savedPaths = { previewFilePath, sourceFilePath: filePath, projectFilePath: projectFileSavePath };

    if (cleanupChoices2.closeFile) {
      batchListRemoveFile(savedPaths.sourceFilePath);

      // close the file
      resetState();
      clearSegments();
    }

    await withErrorHandling(async () => {
      const abortController = new AbortController();
      setWorking({ text: i18n.t('Cleaning up'), abortController });
      console.log('Cleaning up files', cleanupChoices2);

      const pathsToDelete: string[] = [];
      if (cleanupChoices2.trashTmpFiles && savedPaths.previewFilePath) pathsToDelete.push(savedPaths.previewFilePath);
      if (cleanupChoices2.trashProjectFile && savedPaths.projectFilePath) pathsToDelete.push(savedPaths.projectFilePath);
      if (cleanupChoices2.trashSourceFile && savedPaths.sourceFilePath) pathsToDelete.push(savedPaths.sourceFilePath);

      await deleteFiles({ paths: pathsToDelete, deleteIfTrashFails: cleanupChoices2.deleteIfTrashFails, signal: abortController.signal });
    }, i18n.t('Unable to delete file'));
  }, [batchListRemoveFile, clearSegments, filePath, previewFilePath, projectFileSavePath, resetState, setWorking, withErrorHandling]);

  const askForCleanupChoices = useCallback(async () => {
    const trashResponse = await openCleanupFilesDialog(cleanupChoices);
    if (trashResponse != null) setCleanupChoices(trashResponse); // Store for next time, if not canceled
    return trashResponse;
  }, [cleanupChoices, openCleanupFilesDialog, setCleanupChoices]);

  const cleanupFilesDialog = useCallback(async () => {
    if (!isFileOpened || workingRef.current) return;

    try {
      const newCleanupChoices = cleanupChoices.askForCleanup ? await askForCleanupChoices() : cleanupChoices;
      // only if not canceled
      if (newCleanupChoices != null) await cleanupFiles(newCleanupChoices);
    } finally {
      setWorking(undefined);
    }
  }, [askForCleanupChoices, cleanupChoices, cleanupFiles, isFileOpened, setWorking, workingRef]);

  const closeExportConfirm = useCallback(() => setExportConfirmOpen(false), []);

  const willMerge = segmentsToExport.length > 1 && autoMerge;

  const onExportConfirm = useCallback(async () => {
    invariant(filePath != null);

    if (numStreamsToCopy === 0) {
      errorToast(i18n.t('No tracks selected for export'));
      return;
    }

    if (haveInvalidSegs) {
      errorToast(i18n.t('Start time must be before end time'));
      return;
    }

    let exportCustomOutDir = customOutDir;
    if (exportCustomOutDir == null && recentCustomOutDirs.length === 0) {
      const chosenOutDir = await askForOutDir(currentVaultDir ?? dirname(filePath));
      if (chosenOutDir == null) return;
      exportCustomOutDir = chosenOutDir;
      setCustomOutDir(chosenOutDir);
    }
    const exportOutputDir = getOutDir(exportCustomOutDir, filePath);
    if (exportOutputDir == null) return;

    emitEvent({ eventName: 'export-start', path: filePath });

    setStreamsSelectorShown(false);
    setExportConfirmOpen(false);

    if (workingRef.current) return;
    try {
      setWorking({ text: i18n.t('Exporting') });

      // Special segments-to-chapters mode:
      let chaptersToAdd: Chapter[] | undefined;
      if (segmentsToChaptersOnly) {
        const sortedSegments = sortSegments(segmentsOrInverse.selected);
        if (hasAnySegmentOverlap(sortedSegments)) {
          errorToast(i18n.t('Make sure you have no overlapping segments.'));
          return;
        }
        // matroska supports gaps, so we can use segments directly
        chaptersToAdd = isMatroska(fileFormat) ? sortedSegments : convertSegmentsToChaptersWithGaps(sortedSegments);
      }

      console.log('cutFileTemplate', cutFileTemplateOrDefault);

      const notices = new Set<string>();
      const warnings = new Set<string>();

      let cutFileNames: string[];
      // When deleting merged segments, use the default template so that we e.g. don't risk creating a folder structure
      // https://github.com/mifi/lossless-cut/issues/2637
      if (willMerge && autoDeleteMergedSegments) {
        const generated = await generateCutFileNames(defaultCutFileTemplate, exportOutputDir);
        cutFileNames = generated.fileNames;
      } else {
        const generated = await generateCutFileNames(cutFileTemplateOrDefault, exportOutputDir);
        cutFileNames = generated.fileNames;
        if (generated.problems.error != null) {
          console.warn('Output segments file name invalid, using default instead', generated.fileNames);
          warnings.add(generated.problems.error);
          warnings.add(t('Fell back to default output file name'));
        }
      }

      // throw (() => { const err = new Error('test'); err.code = 'ENOENT'; return err; })();
      const outFiles = await cutMultiple({
        outputDir: exportOutputDir,
        customOutDir: exportCustomOutDir,
        outFormat: fileFormat,
        fileDuration,
        rotation: isRotationSet ? effectiveRotation : undefined,
        copyFileStreams,
        allFilesMeta,
        keyframeCut,
        segments: segmentsToExport,
        cutFileNames,
        onProgress: setProgress,
        shortestFlag,
        ffmpegExperimental,
        preserveMetadata,
        preserveMetadataOnMerge,
        preserveMovData,
        preserveChapters,
        movFastStart,
        avoidNegativeTs,
        paramsByFile: exportParamsByFile,
        chapters: chaptersToAdd,
        detectedFps,
      });

      let mergedOutFilePath: string | undefined;

      if (willMerge) {
        console.log('cutMergedFileTemplateOrDefault', cutMergedFileTemplateOrDefault);

        setProgress(0);
        setWorking({ text: i18n.t('Merging') });

        const chapterNames = segmentsToChapters && !invertCutSegments ? segmentsToExport.map((s) => s.name) : undefined;

        const { fileNames, problems } = await generateCutMergedFileNames(cutMergedFileTemplateOrDefault, exportOutputDir);
        if (problems.error != null) {
          console.warn('Merged file name invalid, using default instead', fileNames[0]);
          warnings.add(problems.error);
          warnings.add(t('Fell back to default output file name'));
        }

        const [fileName] = fileNames;
        invariant(fileName != null);
        mergedOutFilePath = getOutPath({ customOutDir: exportCustomOutDir, filePath, fileName });

        await concatCutSegments({
          customOutDir: exportCustomOutDir,
          outFormat: fileFormat,
          segmentPaths: outFiles.map((f) => f.path),
          ffmpegExperimental,
          preserveMovData,
          movFastStart,
          onProgress: setProgress,
          chapterNames,
          preserveMetadataOnMerge,
          mergedOutFilePath,
        });

        // don't delete existing files that were not created by losslesscut now (due to overwrite disabled) https://github.com/mifi/lossless-cut/issues/2436
        const createdOutFiles = outFiles.flatMap((f) => (f.created ? [f.path] : []));
        if (autoDeleteMergedSegments) await tryDeleteFiles(createdOutFiles);
      }

      if (!enableOverwriteOutput) warnings.add(i18n.t('Overwrite output setting is disabled and some files might have been skipped.'));

      if (!exportConfirmEnabled) notices.add(i18n.t('Export options are not shown. You can enable export options by clicking the icon right next to the export button.'));

      invariant(mainFileFormat != null);
      // https://github.com/mifi/lossless-cut/issues/329
      if (isIphoneHevc(mainFileFormat, mainStreams)) warnings.add(i18n.t('There is a known issue with cutting iPhone HEVC videos. The output file may not work in all players.'));

      // https://github.com/mifi/lossless-cut/issues/280
      if (!ffmpegExperimental && isProblematicAvc1(fileFormat, mainStreams)) warnings.add(i18n.t('There is a known problem with this file type, and the output might not be playable. You can work around this problem by enabling the "Experimental flag" under Settings.'));

      if (exportExtraStreams) {
        try {
          setProgress(undefined); // If extracting extra streams takes a long time, prevent loader from being stuck at 100%
          setWorking({ text: i18n.t('Extracting {{count}} unprocessable tracks', { count: nonCopiedExtraStreams.length }) });
          await extractStreams({ customOutDir: exportCustomOutDir, streams: nonCopiedExtraStreams });
          notices.add(i18n.t('Unprocessable streams were exported as separate files.'));
        } catch (err) {
          console.error('Extra stream export failed', err);
          warnings.add(i18n.t('Unable to export unprocessable streams.'));
        }
      }

      if (areWeCutting) notices.add(i18n.t('Cutpoints may be inaccurate.'));

      if (simpleMode && !prefersReducedMotion) shootConfetti({ ticks: 50 });

      if (cleanupChoices.cleanupAfterExport) {
        const newCleanupChoices = cleanupChoices.askForCleanup ? await askForCleanupChoices() : cleanupChoices;
        // only if not canceled
        if (newCleanupChoices) await cleanupFiles(newCleanupChoices);
      }

      // Note: this should be after cleanup, so we don't accidentally open two dialogs at the same time, leading to error *and* success dialog simultaneously https://github.com/mifi/lossless-cut/issues/2609
      const exportedPaths = willMerge && mergedOutFilePath != null ? [mergedOutFilePath] : outFiles.map((f) => f.path);
      const [revealPath] = exportedPaths;
      invariant(revealPath != null);
      if (!hideAllNotifications) {
        showOsNotification(i18n.t('Export finished'));
        openCutFinishedDialog({ filePath: revealPath, warnings: [...warnings], notices: [...notices] });
      }

      setExportCount((c) => c + 1);
      setCurrentFileExportCount((c) => c + 1);

      emitEvent({ eventName: 'export-complete', paths: exportedPaths });
    } catch (err) {
      emitEvent({ eventName: 'export-complete' });

      if (isAbortedError(err)) return;

      showOsNotification(i18n.t('Failed to export'));

      if (isExecaError(err)) {
        console.log('stdout:', getStdioString(err.stdout));
        console.error('stderr:', getStdioString(err.stderr));

        if (isOutOfSpaceError(err)) {
          showDiskFull();
          return;
        }
        if (isMuxNotSupported(err)) {
          showMuxNotSupported();
          return;
        }
      }

      if (err instanceof OutputNotWritableError) {
        showOutputNotWritable();
        return;
      }

      if (err instanceof UserFacingError) {
        errorToast(err.message);
        return;
      }

      handleExportFailed(err);
    } finally {
      setWorking(undefined);
      setProgress(undefined);
    }
  }, [filePath, numStreamsToCopy, haveInvalidSegs, workingRef, setWorking, segmentsToChaptersOnly, cutFileTemplateOrDefault, generateCutFileNames, cutMultiple, customOutDir, recentCustomOutDirs, currentVaultDir, setCustomOutDir, fileFormat, fileDuration, isRotationSet, effectiveRotation, copyFileStreams, allFilesMeta, keyframeCut, segmentsToExport, shortestFlag, ffmpegExperimental, preserveMetadata, preserveMetadataOnMerge, preserveMovData, preserveChapters, movFastStart, avoidNegativeTs, exportParamsByFile, detectedFps, willMerge, enableOverwriteOutput, exportConfirmEnabled, mainFileFormat, mainStreams, exportExtraStreams, areWeCutting, simpleMode, prefersReducedMotion, cleanupChoices, hideAllNotifications, segmentsOrInverse.selected, t, cutMergedFileTemplateOrDefault, segmentsToChapters, invertCutSegments, generateCutMergedFileNames, concatCutSegments, autoDeleteMergedSegments, tryDeleteFiles, nonCopiedExtraStreams, extractStreams, askForCleanupChoices, cleanupFiles, showOsNotification, openCutFinishedDialog, handleExportFailed]);

  const quickExportSegment = useCallback((index: number) => {
    const segment = cutSegments[index];
    if (segment == null) return;
    selectOnlySegment(segment);
    setCurrentSegIndex(index);
    setQuickExportPending(true);
  }, [cutSegments, selectOnlySegment, setCurrentSegIndex]);

  useEffect(() => {
    if (!quickExportPending) return;
    if (segmentsToExport.length === 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setQuickExportPending(false);
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setQuickExportPending(false);
    onExportConfirm().catch(() => undefined);
  }, [onExportConfirm, quickExportPending, segmentsToExport]);

  const onExportPress = useCallback(async () => {
    if (!filePath) return;

    if (!exportConfirmEnabled || exportConfirmOpen) {
      await onExportConfirm();
    } else {
      setExportDialogMode('export');
      setExportConfirmOpen(true);
      setStreamsSelectorShown(false);
    }
  }, [filePath, exportConfirmEnabled, exportConfirmOpen, onExportConfirm]);

  // 第 52 轮：右栏「详细设置」只保存设置（确认关闭），顶栏导出仍保留导出按钮。
  const openExportDetails = useCallback(() => {
    if (!filePath) return;
    setExportDialogMode('settings');
    setExportConfirmOpen(true);
    setStreamsSelectorShown(false);
  }, [filePath]);

  const captureSnapshot = useCallback(async () => {
    if (!filePath || workingRef.current) return;
    try {
      setWorking({ text: i18n.t('Exporting') });

      await withErrorHandling(async () => {
        const currentTime = getRelevantTime();
        const video = videoRef.current;
        invariant(video != null);
        const usingFfmpeg = usingPreviewFile || captureFrameMethod === 'ffmpeg';
        const outPath = usingFfmpeg
          ? await captureFrameFromFfmpeg({ customOutDir, filePath, time: currentTime, captureFormat, quality: captureFrameQuality })
          : await captureFrameFromTag({ customOutDir, filePath, time: currentTime, captureFormat, quality: captureFrameQuality, video });

        if (simpleMode && !prefersReducedMotion) shootConfetti();
        if (!hideAllNotifications) openExportFinishedDialog({ filePath: outPath, children: <div style={{ wordWrap: 'break-word' }}>{i18n.t('Screenshot captured to:')} {outPath}</div> });
      }, i18n.t('Failed to capture frame'));
    } finally {
      setWorking(undefined);
    }
  }, [filePath, workingRef, setWorking, withErrorHandling, getRelevantTime, videoRef, usingPreviewFile, captureFrameMethod, captureFrameFromFfmpeg, customOutDir, captureFormat, captureFrameQuality, captureFrameFromTag, simpleMode, prefersReducedMotion, hideAllNotifications, openExportFinishedDialog]);

  const shiftAllSegmentTimes = useCallback(async () => {
    const shift = await openShiftSegmentsDialog({ inputPlaceholder: timecodePlaceholder, parseTimecode });
    if (shift == null) return;

    const { startShift, endShift } = shift;
    await modifySelectedSegmentTimes((segment) => {
      const newSegment = { ...segment };
      if (startShift != null) {
        newSegment.start += startShift;
      }
      if (endShift != null && newSegment.end != null) {
        newSegment.end += endShift;
      }
      return newSegment;
    });
  }, [modifySelectedSegmentTimes, openShiftSegmentsDialog, parseTimecode, timecodePlaceholder]);

  const captureSnapshotToClipboard = useCallback(async () => {
    if (!filePath || workingRef.current) return;
    try {
      setWorking({ text: i18n.t('Exporting') });

      await withErrorHandling(async () => {
        const currentTime = getRelevantTime();
        await captureFrameToClipboard({ filePath, time: currentTime, quality: captureFrameQuality });

        if (simpleMode && !prefersReducedMotion) shootConfetti();
        if (!hideAllNotifications) getSwal().toast.fire({ icon: 'info', title: t('Screenshot captured clipboard') });
      }, i18n.t('Failed to capture frame'));
    } finally {
      setWorking(undefined);
    }
  }, [captureFrameQuality, captureFrameToClipboard, filePath, getRelevantTime, hideAllNotifications, prefersReducedMotion, setWorking, simpleMode, t, withErrorHandling, workingRef]);

  const extractSegmentsFramesAsImages = useCallback(async (segments: SegmentBase[]) => {
    if (!filePath || detectedFps == null || workingRef.current || segments.length === 0) return;
    const segmentsNumFrames = segments.reduce((acc, { start, end }) => acc + (end == null ? 1 : (getFrameCount(end - start) ?? 0)), 0);
    // If all segments are markers, we shall export every marker as a file and therefore we don't have to ask user
    const areAllSegmentsMarkers = segments.every((seg) => seg.end == null);
    const captureFramesResponse = areAllSegmentsMarkers
      ? { filter: undefined, estimatedMaxNumFiles: segmentsNumFrames }
      : await askExtractFramesAsImages({ segmentsNumFrames, plural: segments.length > 1, fps: detectedFps });

    if (captureFramesResponse == null) return;

    try {
      setWorking({ text: i18n.t('Extracting frames') });
      console.log('Extracting frames as images', { captureFramesResponse });

      setProgress(0);

      let lastOutPath: string | undefined;

      const segmentProgresses: Record<number, number> = {};
      const handleSegmentProgress = (segIndex: number, segmentProgress: number) => {
        segmentProgresses[segIndex] = segmentProgress;
        const totalProgress = segments.reduce((acc, _ignored, index) => acc + (segmentProgresses[index] ?? 0), 0);
        setProgress(totalProgress / segments.length);
      };

      // eslint-disable-next-line no-restricted-syntax
      for (const [index, segment] of segments.entries()) {
        const { start, end } = segment;
        invariant(filePath != null);
        // eslint-disable-next-line no-await-in-loop
        lastOutPath = await captureFramesRange({ customOutDir, filePath, fps: detectedFps, fromTime: start, toTime: end, estimatedMaxNumFiles: captureFramesResponse.estimatedMaxNumFiles, captureFormat, quality: captureFrameQuality, filter: captureFramesResponse.filter, outputTimestamps: captureFrameFileNameFormat === 'timestamp', onProgress: (segmentProgress) => handleSegmentProgress(index, segmentProgress) });
      }
      if (!hideAllNotifications && lastOutPath != null) {
        showOsNotification(i18n.t('Frames have been extracted'));
        openExportFinishedDialog({ filePath: lastOutPath, children: <div style={{ wordWrap: 'break-word' }}>{i18n.t('Frames extracted to: {{path}}', { path: outputDir })}</div> });
      }
    } catch (err) {
      showOsNotification(i18n.t('Failed to extract frames'));
      handleError({ err, title: i18n.t('Failed to extract frames') });
    } finally {
      setWorking(undefined);
      setProgress(undefined);
    }
  }, [filePath, detectedFps, workingRef, getFrameCount, setWorking, hideAllNotifications, captureFramesRange, customOutDir, captureFormat, captureFrameQuality, captureFrameFileNameFormat, showOsNotification, openExportFinishedDialog, outputDir, handleError]);

  const extractCurrentSegmentFramesAsImages = useCallback(() => {
    if (currentCutSeg != null) extractSegmentsFramesAsImages([currentCutSeg]);
  }, [currentCutSeg, extractSegmentsFramesAsImages]);

  const extractSelectedSegmentsFramesAsImages = useCallback(() => extractSegmentsFramesAsImages(selectedSegments), [extractSegmentsFramesAsImages, selectedSegments]);

  const userChangePlaybackRate = useCallback((dir: number, rateMultiplier?: number) => {
    const video = videoRef.current;
    if (!playingRef.current) {
      video!.play();
    } else {
      const newRate = adjustRate(video!.playbackRate, dir, rateMultiplier);
      setPlaybackRate(newRate);
    }
  }, [playingRef, setPlaybackRate, videoRef]);

  const loadEdlFile = useCallback(async ({ path, type, append = false }: { path: string, type: EdlFileType, append?: boolean }) => {
    console.log('Loading EDL file', type, path, append);
    // cannot clamDuration because the duration is null (if no file loaded) or duration of a different file (if switching files)
    // because of how react state works
    loadCutSegments({ segments: await readEdlFile({ type, path, fps: detectedFps }), append });
  }, [detectedFps, loadCutSegments]);

  const loadSubtitleTrackToSegments = useCallback(async (streamId: number) => {
    invariant(filePath != null);
    setWorking(true);
    try {
      setStreamsSelectorShown(false);
      loadCutSegments({ segments: await extractSubtitleTrackToSegments(filePath, streamId), append: true, clampDuration: fileDuration });
    } finally {
      setWorking(undefined);
    }
  }, [fileDuration, filePath, loadCutSegments, setWorking]);

  const loadMedia = useCallback(async ({ filePath: fp, projectPath, tabMode = 'replace' }: { filePath: string, projectPath?: string | undefined, tabMode?: OpenTabMode }): Promise<boolean> => {
    async function tryOpenProjectPath(path: string) {
      if (!(await mainApi.pathExists(path))) return false;
      await loadEdlFile({ path, type: 'cmproj' });
      return true;
    }

    const storeProjectInSourceDir = !storeProjectInWorkingDir;

    async function tryFindAndLoadProjectFile({ chapters, cod }: { chapters: FFprobeChapter[], cod: string | undefined }) {
      async function tryOpenSourceProjectPath(path: string) {
        // Check first if the file exists, so we don't need to annoy the user if the project file doesn't exist
        if (!(await mainApi.pathExists(path))) return false;
        await ensureAccessToSourceDir(fp);
        await loadEdlFile({ path, type: 'cmproj' });
        return true;
      }

      try {
        const workingProjectPath = getEdlFilePath(fp, cod);
        if (workingProjectPath != null && await tryOpenProjectPath(workingProjectPath)) return;

        const sourceProjectPath = getEdlFilePath(fp);
        if (sourceProjectPath != null && sourceProjectPath !== workingProjectPath && await tryOpenSourceProjectPath(sourceProjectPath)) return;

        // 兼容旧版本：工程文件直接放在工作目录/媒体文件旁边
        const legacyWorkingProjectPath = getLegacyEdlFilePath(fp, cod);
        if (legacyWorkingProjectPath != null && legacyWorkingProjectPath !== workingProjectPath && await tryOpenProjectPath(legacyWorkingProjectPath)) return;

        const legacySourceProjectPath = getLegacyEdlFilePath(fp);
        if (legacySourceProjectPath != null && legacySourceProjectPath !== sourceProjectPath && await tryOpenSourceProjectPath(legacySourceProjectPath)) return;

        // OK, we didn't find a project file, instead maybe try to create project (segments) from chapters
        const edl = tryMapChaptersToEdl(chapters);
        if (edl.length > 0 && (enableImportChapters === 'always' || (enableImportChapters === 'ask' && (await askForImportChapters())))) {
          console.log('Convert chapters to segments', edl);
          loadCutSegments({ segments: edl, append: false });
        }
      } catch (err) {
        if (err instanceof DirectoryAccessDeclinedError) throw err;
        console.error('EDL load failed, but continuing', err);
        errorToast(`${i18n.t('Failed to load segments')} (${err instanceof Error && err.message})`);
      }
    }

    setWorking({ text: i18n.t('Loading file') });
    try {
      // Need to check if file is actually readable
      const pathReadAccessErrorCode = await getPathReadAccessError(fp);
      if (pathReadAccessErrorCode != null) {
        let errorMessage: string | undefined;
        if (pathReadAccessErrorCode === 'ENOENT') errorMessage = i18n.t('The media you tried to open does not exist');
        else if (['EACCES', 'EPERM'].includes(pathReadAccessErrorCode)) errorMessage = i18n.t('You do not have permission to access this file');
        else errorMessage = i18n.t('Could not open media due to error {{errorCode}}', { errorCode: pathReadAccessErrorCode });
        errorToast(errorMessage);
        return false;
      }

      // Not sure why this one is needed, but I think sometimes fs.access doesn't fail but it fails when actually trying to read
      if (!(await havePermissionToReadFile(fp))) {
        errorToast(i18n.t('You do not have permission to access this file'));
        return false;
      }

      const ffprobeMeta = await readFileFfprobeMeta(fp);
      const fileStats = await readFileStats(fp);
      // console.log('file meta read', fileMeta);

      const fileFormatNew = await getDefaultOutFormat({ filePath: fp, fileMeta: ffprobeMeta });
      if (!fileFormatNew) throw new Error('Unable to determine file format');

      const timecode = autoLoadTimecode ? getTimecodeFromStreams(ffprobeMeta.streams) : undefined;

      const [firstVideoStream] = getRealVideoStreams(ffprobeMeta.streams);
      const [firstAudioStream] = getAudioStreams(ffprobeMeta.streams);

      const copyStreamIdsForPathNew = fromPairs(ffprobeMeta.streams.map((stream) => [
        stream.index, shouldCopyStreamByDefault(stream),
      ]));

      const validDuration = isDurationValid(parseFloat(ffprobeMeta.format.duration));

      const hevcPlaybackSupported = enableNativeHevc && await hevcPlaybackSupportedPromise;

      // need to ensure we have access to write to working directory
      const cod = await ensureWritableOutDir({ inputPath: fp, outDir: customOutDir });

      // if storeProjectInSourceDir is true, we will be writing project file to input path's dir, so ensure that one too
      if (storeProjectInSourceDir) await ensureAccessToSourceDir(fp);

      const existingHtml5FriendlyFile = await findExistingHtml5FriendlyFile(fp, cod);

      const needsAutoHtml5ify = !existingHtml5FriendlyFile && !willPlayerProperlyHandleVideo({ streams: ffprobeMeta.streams, hevcPlaybackSupported }) && validDuration;

      console.log('loadMedia', { filePath: fp, customOutDir: cod, projectPath });

      // BEGIN STATE UPDATES:

      resetState();
      clearSegColorCounter();

      if (existingHtml5FriendlyFile) {
        console.log('Found existing html5 friendly file', existingHtml5FriendlyFile.path);
        setUsingDummyVideo(existingHtml5FriendlyFile.usingDummyVideo);
        setPreviewFilePath(existingHtml5FriendlyFile.path);
      }

      if (needsAutoHtml5ify) {
        // Try to auto-html5ify if there are known issues with this file
        // 'fastest' works with almost all video files
        await html5ifyAndLoadWithPreferences(cod, fp, 'fastest', firstVideoStream != null, firstAudioStream != null);
      }

      // eslint-disable-next-line unicorn/prefer-ternary
      if (projectPath) {
        await loadEdlFile({ path: projectPath, type: 'cmproj' });
      } else {
        await tryFindAndLoadProjectFile({ chapters: ffprobeMeta.chapters, cod });
      }

      // throw new Error('test');

      // eslint-disable-next-line no-inner-declarations
      function getFps() {
        if (firstVideoStream != null) return getStreamFps(firstVideoStream);
        if (firstAudioStream != null) return getStreamFps(firstAudioStream);
        return undefined;
      }

      if (timecode) setStartTimeOffset(timecode);
      setDetectedFps(getFps());
      setMainFileMeta({ ffprobeMeta, stats: { size: fileStats.size, atime: fileStats.atimeMs, mtime: fileStats.mtimeMs, ctime: fileStats.ctimeMs, birthtime: fileStats.birthtimeMs } });
      setCopyStreamIdsForPath(fp, () => copyStreamIdsForPathNew);
      setDetectedFileFormat(fileFormatNew);
      if (outFormatLocked) {
        setFileFormat(outFormatLocked);
      } else {
        const recommendedDefaultFormat = mapRecommendedDefaultFormat({ sourceFormat: fileFormatNew, streams: ffprobeMeta.streams });
        if (recommendedDefaultFormat.message) showNotification({ icon: 'info', text: recommendedDefaultFormat.message });
        setFileFormat(recommendedDefaultFormat.format);
      }

      // only show one toast, or else we will only show the last one
      if (existingHtml5FriendlyFile && !existingHtml5FriendlyFile.usingDummyVideo) {
        showPreviewFileLoadedMessage(basename(existingHtml5FriendlyFile.path));
      } else if (needsAutoHtml5ify) {
        showNotNativelySupportedMessage();
      } else if (isAudioDefinitelyNotSupported(ffprobeMeta.streams)) {
        showNotification({ icon: 'info', text: i18n.t('The audio track is not supported while previewing. You can convert to a supported format from the menu') });
      } else if (!validDuration) {
        getSwal().toast.fire({ icon: 'warning', timer: 10000, text: i18n.t('This file does not have a valid duration. This may cause issues. You can try to fix the file\'s duration from the File menu') });
      }

      // 成功后更新标签：switch = 切到已有标签；replace = 替换当前标签；new = 追加新标签
      setSessionTabs((prev) => {
        if (tabMode === 'switch') return prev;
        if (prev.some((tab) => tab.path === fp)) return prev;

        const newTab = { path: fp, name: basename(fp) };

        if (tabMode === 'replace' && filePath != null) {
          const activeIndex = prev.findIndex((tab) => tab.path === filePath);
          if (activeIndex !== -1) {
            const next = [...prev];
            next[activeIndex] = newTab;
            return next;
          }
        }

        return [...prev, newTab];
      });

      // This needs to be last, because it triggers <video> to load the video
      // If not, onVideoError might be triggered before setWorking() has been cleared.
      // https://github.com/mifi/lossless-cut/issues/515
      setFilePath(fp);
      return true;
    } catch (err) {
      if (err instanceof DirectoryAccessDeclinedError) return false;
      resetState();
      throw err;
    } finally {
      // 第 38 轮：某些早期 return / 异常路径会让「Loading file」遮罩一直挂着，
      // 看起来像黑屏卡死。在 loadMedia 退出时兜底清掉，调用方再清一次也无害。
      setWorking(undefined);
    }
  }, [storeProjectInWorkingDir, setWorking, loadEdlFile, getEdlFilePath, getLegacyEdlFilePath, enableImportChapters, ensureAccessToSourceDir, loadCutSegments, autoLoadTimecode, enableNativeHevc, ensureWritableOutDir, customOutDir, resetState, clearSegColorCounter, setCopyStreamIdsForPath, setDetectedFileFormat, outFormatLocked, setUsingDummyVideo, setPreviewFilePath, html5ifyAndLoadWithPreferences, setFileFormat, showNotification, showPreviewFileLoadedMessage, showNotNativelySupportedMessage, filePath]);

  const toggleLastCommands = useCallback(() => setLastCommandsVisible((val) => !val), []);
  const toggleSettings = useCallback(() => setSettingsVisible((val) => !val), []);

  const keyframeSeekBusyRef = useRef(false);

  const seekClosestKeyframe = useCallback(async (direction: number) => {
    if (filePath == null) return;

    const sigma = detectedFps ? (1 / detectedFps) : 0.1; // because we don't want it to find the keyframe we're currently at.
    const centerTime = getRelevantTime();

    if (direction < 0 && centerTime <= 0) {
      seekAbs(0);
      return;
    }
    if (direction > 0 && fileDuration != null && centerTime >= fileDuration) {
      seekAbs(fileDuration);
      return;
    }

    const targetTime = centerTime + direction * sigma;

    if (activeVideoStream == null) {
      seekRel(direction * keyframeSeekFallback);
      return;
    }

    const windowHalf = ffmpegExtractWindow / 2;
    const isCovered = hasKeyframeRangeAround(targetTime);
    const getLocalFrames = (frames: Frame[]) => frames.filter((frame) => (
      frame.keyframe && frame.time >= centerTime - windowHalf && frame.time <= centerTime + windowHalf
    ));

    let time = isCovered
      ? findNearestKeyFrameTimeRaw({ frames: getLocalFrames(neighbouringKeyFrames), time: targetTime, direction })
      : undefined;

    if (time == null && !isCovered) {
      // keyframesEnabled=false 时不会后台读取；按关键帧跳转时再按需读一次
      if (keyframeSeekBusyRef.current) return;
      keyframeSeekBusyRef.current = true;
      try {
        const frames = await readKeyframesAround(centerTime);
        time = findNearestKeyFrameTimeRaw({ frames: getLocalFrames(frames), time: targetTime, direction });
      } finally {
        keyframeSeekBusyRef.current = false;
      }
    }

    if (time == null) {
      seekRel(direction * keyframeSeekFallback);
      return;
    }
    seekAbs(time);
  }, [activeVideoStream, detectedFps, fileDuration, filePath, getRelevantTime, hasKeyframeRangeAround, neighbouringKeyFrames, readKeyframesAround, seekAbs, seekRel]);

  const onTimelineWheel = useTimelineScroll({ wheelSensitivity, mouseWheelZoomModifierKey, mouseWheelFrameSeekModifierKey, mouseWheelKeyframeSeekModifierKey, invertTimelineScroll, zoomRel, seekRel, shortStep, seekClosestKeyframe });

  const seekAccelerationRef = useRef(1);

  const userOpenSingleFile = useCallback(async ({ path: pathIn, isProject, tabMode = 'replace' }: { path: string, isProject?: boolean, tabMode?: OpenTabMode }): Promise<boolean> => {
    let path = pathIn;
    let projectPath: string | undefined;

    // Open .cmproj / legacy .llc AND media referenced within
    if (isProject) {
      console.log('Loading ClipManager project', path);
      const project = await loadClipManagerProject(path);
      const { mediaFileName } = project;

      console.log({ mediaFileName });
      if (!mediaFileName) return false;

      const projectDir = dirname(path);
      const mediaSearchDir = basename(projectDir) === projectSubdir ? dirname(projectDir) : projectDir;
      const mediaFilePath = pathJoin(mediaSearchDir, mediaFileName);

      if (!(await mainApi.pathExists(mediaFilePath))) {
        errorToast(i18n.t('The media file referenced by the project file you tried to open does not exist in the same directory as the project file: {{mediaFileName}}', { mediaFileName }));
        return false;
      }

      projectPath = path;

      // We might need to get user's access to the project file's directory, in order to read the media file
      try {
        await ensureAccessToSourceDir(mediaFilePath);
      } catch (err) {
        if (err instanceof DirectoryAccessDeclinedError) return false;
      }
      path = mediaFilePath;
    }

    return loadMedia({ filePath: path, projectPath, tabMode });
  }, [ensureAccessToSourceDir, loadMedia]);

  // 第 40 轮：图片查看器。媒体状态保留，图片作为独立标签页叠加显示。
  const openImageFile = useCallback((path: string, tabMode: OpenTabMode = 'replace') => {
    setImagePath(path);
    if (playingRef.current) pause();

    setSessionTabs((prev) => {
      if (prev.some((tab) => tab.path === path)) return prev;
      const newTab = { path, name: basename(path) };
      if (tabMode === 'replace' && imagePath != null) {
        const index = prev.findIndex((tab) => tab.path === imagePath);
        if (index !== -1) {
          const next = [...prev];
          next[index] = newTab;
          return next;
        }
      }
      return [...prev, newTab];
    });
  }, [imagePath, pause, playingRef]);

  const copyImagePath = useCallback(async () => {
    if (imagePath == null) return;
    await copyEntryPath(imagePath);
    getSwal().toast.fire({ title: t('Path copied'), timer: 2000, showConfirmButton: false });
  }, [imagePath, t]);

  const showImageInFolder = useCallback(() => {
    if (imagePath != null) showEntryInFolder(imagePath);
  }, [imagePath]);

  const copyActivePath = useCallback(async () => {
    const path = imagePath ?? filePath;
    if (path == null) return;
    await copyEntryPath(path);
    getSwal().toast.fire({ title: t('Path copied'), timer: 2000, showConfirmButton: false });
  }, [filePath, imagePath, t]);

  const showActiveInFolder = useCallback(() => {
    const path = imagePath ?? filePath;
    if (path != null) showEntryInFolder(path);
  }, [filePath, imagePath]);

  const reloadImage = useCallback(() => {
    setImageInfo(undefined);
    setImageCacheBuster((value) => value + 1);
  }, []);

  // todo merge with userOpenFiles?
  const batchOpenSingleFile = useCallback(async (path: string, tabMode: OpenTabMode = 'replace') => {
    if (isImagePath(path)) {
      openImageFile(path, tabMode);
      return;
    }
    if (workingRef.current) return;
    if (filePath === path) {
      setImagePath(undefined);
      return;
    }
    setImagePath(undefined);
    setWorking({ text: i18n.t('Loading file') });
    try {
      await withErrorHandling(async () => {
        await userOpenSingleFile({ path, tabMode });
      }, i18n.t('Failed to open file'));
    } finally {
      setWorking(undefined);
    }
  }, [workingRef, filePath, openImageFile, setWorking, withErrorHandling, userOpenSingleFile]);

  const batchFileJump = useCallback((direction: number, alsoOpen: boolean) => {
    if (batchFiles.length === 0) return;

    let newSelectedBatchFiles: [string];
    if (selectedBatchFiles.length === 0) {
      newSelectedBatchFiles = [batchFiles[0]!.path];
    } else {
      const selectedFilePath = selectedBatchFiles[direction > 0 ? selectedBatchFiles.length - 1 : 0];
      const pathIndex = batchFiles.findIndex(({ path }) => path === selectedFilePath);
      if (pathIndex === -1) return;
      const nextFile = batchFiles[pathIndex + direction];
      if (!nextFile) return;
      newSelectedBatchFiles = [nextFile.path];
    }

    setSelectedBatchFiles(newSelectedBatchFiles);
    if (alsoOpen) batchOpenSingleFile(newSelectedBatchFiles[0]);
  }, [batchFiles, batchOpenSingleFile, selectedBatchFiles]);

  const batchOpenSelectedFile = useCallback(() => {
    const [firstSelectedBatchFile] = selectedBatchFiles;
    if (firstSelectedBatchFile == null) return;
    batchOpenSingleFile(firstSelectedBatchFile);
  }, [batchOpenSingleFile, selectedBatchFiles]);

  const onBatchFileOpen = useCallback((path: string, newTab: boolean) => {
    batchOpenSingleFile(path, newTab ? 'new' : 'replace');
  }, [batchOpenSingleFile]);

  const goToTimecode = useCallback(async () => {
    if (!filePath) return;
    const timecode = await promptTimecode({
      initialValue: formatTimecode({ seconds: commandedTimeRef.current }),
      title: i18n.t('Seek to timecode'),
      description: i18n.t('Use + and - for relative seek'),
      allowRelative: true,
      inputPlaceholder: timecodePlaceholder,
    });

    if (timecode === undefined) return;

    if (timecode.relDirection != null) seekRel(timecode.duration * timecode.relDirection);
    else seekAbs(timecode.duration);
  }, [filePath, promptTimecode, formatTimecode, commandedTimeRef, timecodePlaceholder, seekRel, seekAbs]);

  const goToTimecodeDirect = useCallback(async ({ time: timeStr }: { time: string }) => {
    if (!filePath) return;
    invariant(timeStr != null);
    const timecode = parseTimecode(timeStr);
    invariant(timecode != null);
    seekAbs(timecode);
  }, [filePath, parseTimecode, seekAbs]);

  const toggleStreamsSelector = useCallback(() => setStreamsSelectorShown((v) => !v), []);

  const handleShowStreamsSelectorClick = useCallback(() => {
    setStreamsSelectorShown(true);
  }, []);

  const extractAllStreams = useCallback(async () => {
    if (!filePath) return;

    if (!(await confirmDialog({ focusConfirm: true, description: t('Please confirm that you want to extract all tracks as separate files'), confirmButtonText: t('Extract all tracks') }))) return;

    if (workingRef.current) return;
    try {
      setWorking({ text: i18n.t('Extracting all streams') });
      setStreamsSelectorShown(false);
      const [firstExtractedPath] = await extractStreams({ customOutDir, streams: mainCopiedStreams });
      if (!hideAllNotifications && firstExtractedPath != null) {
        showOsNotification(i18n.t('All tracks have been extracted'));
        openExportFinishedDialog({ filePath: firstExtractedPath, children: i18n.t('All streams have been extracted as separate files') });
      }
    } catch (err) {
      showOsNotification(i18n.t('Failed to extract tracks'));

      if (err instanceof RefuseOverwriteError) {
        showRefuseToOverwrite();
      } else if (err instanceof UserFacingError) {
        errorToast(err.message);
      } else {
        errorToast(i18n.t('Failed to extract all streams'));
        console.error('Failed to extract all streams', err);
      }
    } finally {
      setWorking(undefined);
    }
  }, [confirmDialog, customOutDir, extractStreams, filePath, hideAllNotifications, mainCopiedStreams, openExportFinishedDialog, setWorking, showOsNotification, t, workingRef]);


  const askStartTimeOffset = useCallback(async () => {
    const newStartTimeOffset = await promptTimecode({
      initialValue: startTimeOffset !== undefined ? formatTimecode({ seconds: startTimeOffset }) : undefined,
      title: i18n.t('Set custom start time offset'),
      description: i18n.t('Instead of video apparently starting at 0, you can offset by a specified value. This only applies to the preview inside LosslessCut and does not modify the file in any way. (Useful for viewing/cutting videos according to timecodes)'),
      inputPlaceholder: timecodePlaceholder,
      allowRelative: true,
    });

    if (newStartTimeOffset === undefined || newStartTimeOffset.duration < 0) return;

    const duration = newStartTimeOffset.relDirection != null ? newStartTimeOffset.duration * newStartTimeOffset.relDirection : newStartTimeOffset.duration;
    setStartTimeOffset(duration);
  }, [formatTimecode, promptTimecode, startTimeOffset, timecodePlaceholder]);

  const toggleKeyboardShortcuts = useCallback(() => setKeyboardShortcutsVisible((v) => !v), []);

  const runAndReloadFile = useCallback(async ({ operation, loadingText, errorText = i18n.t('The operation failed'), nameSuffix }: { operation: (params: { filePath: string, outPath: string }) => Promise<string>, loadingText: string, errorText?: string, nameSuffix: string }) => {
    if (!checkFileOpened() || workingRef.current) return;
    try {
      setWorking({ text: loadingText });
      setProgress(0);
      await withErrorHandling(async () => {
        invariant(fileFormat != null);
        invariant(filePath != null);
        const ext = getOutFileExtension({ outFormat: fileFormat, filePath });
        const outPath = getSuffixedOutPath({ customOutDir, filePath, nameSuffix: `${nameSuffix}${ext}` });
        const newPath = await operation({ filePath, outPath });
        await transferTimestamps({ inPath: filePath, outPath, duration: undefined, treatInputFileModifiedTimeAsStart, treatOutputFileModifiedTimeAsStart });

        await loadMedia({ filePath: newPath });
      }, errorText);
    } finally {
      setWorking(undefined);
      setProgress(undefined);
    }
  }, [checkFileOpened, customOutDir, fileFormat, filePath, loadMedia, setWorking, treatInputFileModifiedTimeAsStart, treatOutputFileModifiedTimeAsStart, withErrorHandling, workingRef]);

  const tryFixInvalidDuration = useCallback(async () => runAndReloadFile({
    operation: async ({ filePath: fp, outPath }) => {
      const path = await fixInvalidDuration({ filePath: fp, outPath, onProgress: setProgress });
      showNotification({ icon: 'info', text: i18n.t('Duration has been fixed') });
      return path;
    },
    loadingText: i18n.t('Fixing file duration'),
    nameSuffix: 'reformatted',
  }), [fixInvalidDuration, runAndReloadFile, showNotification]);

  const tryDecimate = useCallback(async () => {
    if (!checkFileOpened()) return;
    const params = await openDecimateDialog();
    if (params == null) return;
    await runAndReloadFile({
      operation: async ({ filePath: fp, outPath }) => decimate({ filePath: fp, outPath, ...params }),
      loadingText: i18n.t('Decimating video'),
      nameSuffix: 'decimated',
    });
  }, [checkFileOpened, decimate, openDecimateDialog, runAndReloadFile]);

  const addStreamSourceFile = useCallback(async (path: string) => {
    if (allFilesMeta[path]) return undefined; // Already added?
    const fileMeta = await readFileFfprobeMeta(path);
    // console.log('streams', fileMeta.streams);
    setExternalFilesMeta((old) => ({ ...old, [path]: fileMeta }));
    setCopyStreamIdsForPath(path, () => fromPairs(fileMeta.streams.map(({ index }) => [index, true])));
    return fileMeta;
  }, [allFilesMeta, setCopyStreamIdsForPath]);

  const updateStreamParams = useCallback<Parameters<typeof StreamsSelector>[0]['updateStreamParams']>((fileId, streamId, setter) => setParamsByFile(produce((draft) => {
    if (!draft.has(fileId)) draft.set(fileId, { metadata: {}, paramsByStream: new Map() });
    const fileMap = draft.get(fileId);
    invariant(fileMap != null);
    if (!fileMap.paramsByStream.has(streamId)) fileMap.paramsByStream.set(streamId, { metadata: {} });

    const params = fileMap.paramsByStream.get(streamId);
    invariant(params != null);
    setter(params);
  })), [setParamsByFile]);

  const captureSnapshotAsCoverArt = useCallback(async () => {
    if (!filePath) return;
    await withErrorHandling(async () => {
      const currentTime = getRelevantTime();
      const path = await captureFrameFromFfmpeg({ customOutDir, filePath, time: currentTime, captureFormat, quality: captureFrameQuality });
      const fileMeta = await addStreamSourceFile(path);
      if (!fileMeta) return;
      const firstIndex = fileMeta.streams[0]!.index;
      // eslint-disable-next-line no-param-reassign
      updateStreamParams(path, firstIndex, (params) => { params.disposition = 'attached_pic'; });
      showNotification({ text: i18n.t('Current frame has been set as cover art') });
    }, i18n.t('Failed to capture frame'));
  }, [addStreamSourceFile, captureFormat, captureFrameFromFfmpeg, captureFrameQuality, customOutDir, filePath, getRelevantTime, showNotification, updateStreamParams, withErrorHandling]);

  const batchLoadPaths = useCallback((newPaths: string[], append?: boolean) => {
    setBatchFiles((existingFiles) => {
      const mapPathsToFiles = (paths: string[]) => paths.map((path) => ({ path, name: basename(path) }));
      if (append) {
        const newUniquePaths = newPaths.filter((newPath) => !existingFiles.some(({ path: existingPath }) => newPath === existingPath));
        const [firstNewUniquePath] = newUniquePaths;
        if (firstNewUniquePath == null) return existingFiles;
        setSelectedBatchFiles([firstNewUniquePath]);
        return [...existingFiles, ...mapPathsToFiles(newUniquePaths)];
      }
      const [firstNewPath] = newPaths;
      invariant(firstNewPath != null);
      setSelectedBatchFiles([firstNewPath]);
      return mapPathsToFiles(newPaths);
    });
  }, []);

  const userOpenFiles = useCallback(async (newFilePathsIn?: string[]) => {
    await withErrorHandling(async () => {
      let newFilePaths = newFilePathsIn;
      if (!newFilePaths || newFilePaths.length === 0) return;

      console.log('userOpenFiles');
      console.log(newFilePaths.join('\n'));

      lastOpenedPathRef.current = newFilePaths[0]!;

      let firstNewFilePath = newFilePaths[0]!;

      // first check if it is a single directory, and if so, read it recursively
      if (newFilePaths.length === 1 && (await lstat(firstNewFilePath)).isDirectory()) {
        console.log('Reading directory...');
        invariant(firstNewFilePath != null);
        newFilePaths = await readDirRecursively(firstNewFilePath);
      }

      // Only allow opening regular files
      for (const path of newFilePaths) {
        const fileStat = await lstat(path);

        if (!fileStat.isFile()) {
          errorToast(i18n.t('Cannot open anything else than regular files'));
          console.warn('Not a file:', path);
          return;
        }
      }

      // 第 40 轮：图片走独立查看器，不进入 ffprobe/播放器流程
      const imagePaths = newFilePaths.filter((path) => isImagePath(path));
      if (imagePaths.length > 0) {
        newFilePaths = newFilePaths.filter((path) => !isImagePath(path));
        if (newFilePaths.length === 0) {
          openImageFile(imagePaths[0]!, 'new');
          return;
        }
      }

      if (newFilePaths.length > 1 && alwaysConcatMultipleFiles) {
        batchLoadPaths(newFilePaths);
        setConcatPaths(newFilePaths);
        setConcatDialogOpen(true);
        return;
      }

      firstNewFilePath = newFilePaths[0]!;
      invariant(firstNewFilePath != null);

      // https://en.wikibooks.org/wiki/Inside_DVD-Video/Directory_Structure
      if (newFilePaths.length === 1 && /^video_ts$/i.test(basename(firstNewFilePath))) {
        newFilePaths = await readVideoTs(firstNewFilePath);
      }

      if (workingRef.current) return;
      try {
        setWorking({ text: i18n.t('Loading file') });

        // If it's a project file and we have an already opened file, import segments from the project
        const matchingImportProjectType = getImportProjectType(firstNewFilePath);
        if (matchingImportProjectType) {
          if (!checkFileOpened()) return;
          await loadEdlFile({ path: firstNewFilePath, type: matchingImportProjectType, append: true });
          return;
        }

        const filePathLowerCase = firstNewFilePath.toLowerCase();
        const isProject = filePathLowerCase.endsWith('.cmproj') || filePathLowerCase.endsWith('.llc');

        // Need to ask the user what to do if more than one option
        const inputOptions: { open?: string, project?: string, tracks?: string, subtitles?: string, addToBatch?: string, mergeWithCurrentFile?: string } = {};

        if (newFilePaths.length === 1) {
          inputOptions.open = isFileOpened ? i18n.t('Open the file instead of the current one') : i18n.t('Open the file');
        }

        if (isFileOpened && newFilePaths.length === 1) {
          if (isProject) inputOptions.project = i18n.t('Load segments from the new file, but keep the current media');
          else if (filePathLowerCase.endsWith('.srt')) inputOptions.subtitles = i18n.t('Convert subtitiles into segments');
          inputOptions.tracks = i18n.t('Include all tracks from the new file');
        }

        if (isFileOpened) inputOptions.mergeWithCurrentFile = i18n.t('Merge/concatenate with current file');
        if (batchFiles.length > 0 || newFilePaths.length > 1) inputOptions.addToBatch = i18n.t('Add the file to the batch list');

        const inputOptionsKeys = Object.keys(inputOptions) as (keyof typeof inputOptions)[];

        let openFileResponse: OpenFileResponse | undefined;
        if (inputOptionsKeys.length === 1) [openFileResponse] = inputOptionsKeys;
        if (!enableAskForFileOpenAction && inputOptionsKeys.length > 1) openFileResponse = 'addToBatch';
        if (enableAskForFileOpenAction && inputOptionsKeys.length > 1) openFileResponse = await askForFileOpenAction(Object.entries(inputOptions) as [OpenFileResponse, string][]);
        else if (newFilePaths.length === 1) openFileResponse = 'open';

        if (openFileResponse === 'open') {
          await userOpenSingleFile({ path: firstNewFilePath, isProject, tabMode: 'new' });
          return;
        }
        if (openFileResponse === 'project') {
          await loadEdlFile({ path: firstNewFilePath, type: 'cmproj' });
          return;
        }
        if (openFileResponse === 'subtitles') {
          await loadEdlFile({ path: firstNewFilePath, type: 'srt' });
          return;
        }
        if (openFileResponse === 'tracks') {
          await addStreamSourceFile(firstNewFilePath);
          setStreamsSelectorShown(true);
          return;
        }
        if (openFileResponse === 'addToBatch') {
          batchLoadPaths(newFilePaths, true);
          return;
        }
        if (openFileResponse === 'mergeWithCurrentFile') {
          const batchPaths = new Set<string>();
          if (filePath) batchPaths.add(filePath);
          newFilePaths.forEach((path) => batchPaths.add(path));
          batchLoadPaths([...batchPaths]);
          if (batchPaths.size > 1) {
            setConcatPaths([...batchPaths]);
            setConcatDialogOpen(true);
          }
        }
        // else: no match means dialog canceled or nothing useful to do:
      } finally {
        setWorking(undefined);
      }
    }, i18n.t('Failed to open file'));
  }, [withErrorHandling, alwaysConcatMultipleFiles, workingRef, batchLoadPaths, setWorking, isFileOpened, batchFiles.length, enableAskForFileOpenAction, checkFileOpened, loadEdlFile, userOpenSingleFile, openImageFile, addStreamSourceFile, filePath]);

  const openFilesDialog = useCallback(async () => {
    // On Windows and Linux an open dialog can not be both a file selector and a directory selector, so if you set `properties` to `['openFile', 'openDirectory']` on these platforms, a directory selector will be shown. #1995
    const { canceled, filePaths } = await showOpenDialog({ properties: ['openFile', 'multiSelections'], defaultPath: lastOpenedPathRef.current!, title: t('Open file') });
    if (canceled) return;
    userOpenFiles(filePaths);
  }, [t, userOpenFiles]);

  // P1.22 切仓库 = **只换列表**：不递归、不选中、不开文件。
  // （递归 + 自动加载会把上千个文件塞进列表并卡在「加载文件」，用户实测中招）
  const switchVault = useCallback(async (dir: string) => {
    await withErrorHandling(async () => {
      const { folders, files, images, truncated } = await listVaultEntries(dir);
      setVaultFolders(folders);
      setVaultTruncated(truncated);
      setBatchFiles([...files, ...images].map((path) => ({ path, name: basename(path) })));
      setSelectedBatchFiles([]);
      setCurrentVaultDir(dir);
      lastOpenedPathRef.current = dir;
    }, i18n.t('Failed to open folder'));
  }, [withErrorHandling]);

  const refreshVaultEntries = useCallback(async (dir?: string) => {
    const targetDir = dir ?? currentVaultDir;
    if (!targetDir) return;
    await withErrorHandling(async () => {
      const { folders, files, images, truncated } = await listVaultEntries(targetDir);
      setVaultFolders(folders);
      setVaultTruncated(truncated);
      setBatchFiles([...files, ...images].map((path) => ({ path, name: basename(path) })));
      const fileSet = new Set([...files, ...images].map((path) => path.toLowerCase()));
      setSelectedBatchFiles((prev) => {
        const next = prev.filter((path) => fileSet.has(path.toLowerCase()));
        return next.length === prev.length ? prev : next;
      });
    }, i18n.t('Failed to open folder'));
  }, [currentVaultDir, withErrorHandling]);

  const handleVaultMutation = useCallback(async (mutation: VaultMutation) => {
    let targetDir = currentVaultDir;

    if (mutation.kind === 'rename' || mutation.kind === 'move') {
      const remap = (value: string | undefined) => remapEntryPath(value, mutation.oldPath, mutation.newPath, mutation.isDirectory);

      setSelectedBatchFiles((prev) => prev.map((path) => remap(path) ?? path));
      setSessionTabs((prev) => prev.map((tab) => {
        const nextPath = remap(tab.path) ?? tab.path;
        return nextPath === tab.path ? tab : { path: nextPath, name: basename(nextPath) };
      }));
      if (filePath != null) setFilePath(remap(filePath));
      if (imagePath != null) setImagePath(remap(imagePath));

      if (currentVaultDir != null) {
        const nextDir = remap(currentVaultDir);
        if (nextDir != null && nextDir !== currentVaultDir) {
          targetDir = nextDir;
          setCurrentVaultDir(nextDir);
        }
      }

      setRecentDirs((prev) => {
        const next = prev.map((dir) => remap(dir) ?? dir);
        return next.filter((dir, index) => next.indexOf(dir) === index);
      });
    }

    await refreshVaultEntries(targetDir);
  }, [currentVaultDir, filePath, imagePath, refreshVaultEntries]);

  const refreshCurrentVault = useCallback(() => refreshVaultEntries(), [refreshVaultEntries]);

  // 目录树即时刷新：磁盘里新建/改名/删除/移动后在 350ms 内重新列目录
  useEffect(() => {
    if (!currentVaultDir) return undefined;
    let watcher: { close: () => void } | undefined;
    let timer: number | undefined;
    try {
      watcher = window.require('node:fs').watch(currentVaultDir, { recursive: true }, () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(() => { refreshCurrentVault().catch(() => undefined); }, 350);
      });
    } catch {
      return undefined;
    }
    return () => {
      window.clearTimeout(timer);
      watcher?.close();
    };
  }, [currentVaultDir, refreshCurrentVault]);

  useEffect(() => {
    const refresh = () => { refreshCurrentVault().catch(() => undefined); };
    window.addEventListener('lc:refresh-vault', refresh);
    return () => window.removeEventListener('lc:refresh-vault', refresh);
  }, [refreshCurrentVault]);

  const handleTrashEntries = useCallback(async (paths: string[]) => {
    const uniquePaths = [...new Set(paths)];
    if (uniquePaths.length === 0) return;

    const infos = await Promise.all(uniquePaths.map(async (path) => {
      try {
        return await getEntryInfo(path);
      } catch {
        return undefined;
      }
    }));
    const totalSize = infos.reduce((total, info) => total + (info?.size ?? 0), 0);
    const hasDirectory = infos.some((info) => info?.isDirectory);

    const names = uniquePaths.slice(0, 6).map((path) => basename(path)).join('\n');
    const more = uniquePaths.length > 6 ? `\n… +${uniquePaths.length - 6}` : '';
    const description = [
      uniquePaths.length === 1
        ? t('Move this item to the Recycle Bin?')
        : t('Move {{count}} items to the Recycle Bin?', { count: uniquePaths.length }),
      `${names}${more}`,
      totalSize > 0 ? t('Total size: {{size}}', { size: formatSize(totalSize) }) : undefined,
      hasDirectory ? t('Moving a folder to the Recycle Bin may take a while.') : undefined,
      totalSize > LARGE_TRASH_SIZE ? t('The files are large. Moving them to the Recycle Bin may take a while.') : undefined,
      t('You can restore them from the Recycle Bin.'),
    ].filter(Boolean).join('\n\n');

    if (!(await confirmDialog({
      focusConfirm: true,
      description,
      confirmButtonText: t('Move to Recycle Bin'),
    }))) return;

    await withErrorHandling(async () => {
      setWorking({ text: t('Moving to Recycle Bin...') });
      try {
        for (const path of uniquePaths) {
          await trashEntry(path);

          if (filePath != null && isSameOrInsidePath(path, filePath)) {
            resetState();
            clearSegments();
            setFilePath(undefined);
          }

          if (imagePath != null && isSameOrInsidePath(path, imagePath)) {
            setImagePath(undefined);
            setImageInfo(undefined);
            setImageSize(undefined);
          }

          setSessionTabs((prev) => prev.filter((tab) => !isSameOrInsidePath(path, tab.path)));
          setSelectedBatchFiles((prev) => prev.filter((selected) => !isSameOrInsidePath(path, selected)));
        }

        await refreshVaultEntries();
      } finally {
        setWorking(undefined);
      }
    }, t('Failed to move to Recycle Bin'));
  }, [clearSegments, confirmDialog, filePath, imagePath, refreshVaultEntries, resetState, setWorking, t, withErrorHandling]);

  // 「打开文件夹」也走同一条路：选完目录只看列表，不自动加载任何文件
  const openDirDialog = useCallback(async () => {
    const { canceled, filePaths } = await showOpenDialog({ properties: ['openDirectory'], defaultPath: lastOpenedPathRef.current!, title: t('Open folder') });
    if (canceled || filePaths.length === 0) return;
    await switchVault(filePaths[0]!);
  }, [t, switchVault]);

  // P1.22 启动恢复：**只恢复目录列表，不自动打开文件**
  // （启动瞬间自动 open 会和播放器初始化撞车 → 卡在 Loading file 永不结束，用户实测中招）
  const startupRestoredRef = useRef(false);
  useEffect(() => {
    if (startupRestoredRef.current) return;
    startupRestoredRef.current = true;
    if (!startupSession?.dir) return;
    sendRendererMark('session-restore-start');
    (async () => {
      try {
        sendRendererMark('vault-scan-start');
        const { folders, files, images, truncated } = await listVaultEntries(startupSession.dir!);
        sendRendererMark('vault-scan-end');
        if (folders.length === 0 && files.length === 0 && images.length === 0) {
          sendRendererMark('session-restore-end');
          return;
        }
        setVaultFolders(folders);
        setVaultTruncated(truncated);
        setBatchFiles([...files, ...images].map((path) => ({ path, name: basename(path) })));
        const fileSet = new Set([...files, ...images].map((path) => path.toLowerCase()));
        setSelectedBatchFiles((prev) => {
          const next = prev.filter((path) => fileSet.has(path.toLowerCase()));
          return next.length === prev.length ? prev : next;
        });
        setCurrentVaultDir(startupSession.dir);
        sendRendererMark('session-restore-end');
      } catch {
        // 目录不存在/移动硬盘拔掉 / 权限问题：下次启动重新弹管理仓库
        sendRendererMark('session-restore-end');
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const concatBatch = useCallback(() => {
    const paths = selectedMediaBatchFiles;
    if (paths.length < 2) return;

    setConcatPaths(paths);
    setConcatDialogOpen(true);
  }, [selectedMediaBatchFiles]);

  const openRemuxFiles = useCallback((paths: string[]) => {
    const mediaPaths = paths.filter((path) => !isImagePath(path));
    if (mediaPaths.length === 0) return;
    setRemuxRequest({ paths: mediaPaths });
  }, []);

  const openRemuxFolder = useCallback(async (folderPath: string) => {
    await withErrorHandling(async () => {
      const { files } = await listVaultEntries(folderPath);
      if (files.length === 0) {
        getSwal().toast.fire({ title: t('No files found in folder'), timer: 3000, showConfirmButton: false });
        return;
      }
      setRemuxRequest({ paths: files, rootDir: folderPath });
    }, t('Failed to list folder'));
  }, [t, withErrorHandling]);

  const executeRemux = useCallback(async ({ fileNameTemplate, plans }: RemuxStartPayload) => {
    const rootDir = remuxRequest?.rootDir;
    setRemuxRequest(undefined);

    const validPlans = plans.filter((plan) => plan.streamIds.length > 0);
    if (validPlans.length === 0) return;

    setWorking({ text: i18n.t('Remuxing'), inline: true });
    setProgress(0);

    const failedFiles: string[] = [];
    let i = 0;
    const total = validPlans.length;
    const setTotalProgress = (fileProgress = 0) => setProgress((i + fileProgress) / total);

    try {
      await withErrorHandling(async () => {
        const targetRoot = rootDir != null ? await createUniqueFolder(customOutDir ?? dirname(rootDir), basename(rootDir)) : undefined;

        for (const plan of validPlans) {
          setWorking({ text: `${i18n.t('Remuxing')} ${i + 1}/${total}: ${basename(plan.path)}`, inline: true });
          try {
            let outDir: string;
            if (targetRoot != null && rootDir != null) {
              const relativePath = plan.path.slice(rootDir.length).replace(/^[\\/]+/u, '');
              const relativeDir = dirname(relativePath);
              outDir = relativeDir === '.' ? targetRoot : pathJoin(targetRoot, relativeDir);
              if (outDir !== targetRoot) await mkdir(outDir, { recursive: true });
            } else {
              outDir = customOutDir ?? dirname(plan.path);
            }

            await ensureWritableOutDir({ inputPath: plan.path, outDir });

            const ext = plan.outFormat === 'mp4' ? 'mp4' : 'mkv';
            const fileName = getRemuxFileName(fileNameTemplate, plan.path, ext);
            let outPath = pathJoin(outDir, fileName);
            if (!enableOverwriteOutput) {
              const parsed = parsePath(fileName);
              let n = 2;
              while (await mainApi.pathExists(outPath)) {
                outPath = pathJoin(outDir, `${parsed.name} (${n})${parsed.ext}`);
                n += 1;
              }
            }

            await remuxFile({
              inputPath: plan.path,
              outPath,
              outFormat: plan.outFormat,
              streamIds: plan.streamIds,
              onProgress: setTotalProgress,
            });
          } catch (err) {
            if (err instanceof DirectoryAccessDeclinedError) return;
            console.error('Failed to remux', plan.path, err);
            failedFiles.push(plan.path);
          }

          i += 1;
          setTotalProgress();
        }

        if (failedFiles.length > 0) {
          getSwal().toast.fire({
            icon: 'error',
            title: `${i18n.t('Failed to remux files:')} ${failedFiles.join(' ')}`,
            showConfirmButton: true,
            timer: undefined,
          });
        } else {
          getSwal().toast.fire({ icon: 'success', title: i18n.t('Remux finished'), timer: 3000, showConfirmButton: false });
        }
      }, i18n.t('Failed to remux'));
    } finally {
      setWorking(undefined);
      setProgress(undefined);
      window.dispatchEvent(new Event('lc:refresh-vault'));
    }
  }, [customOutDir, enableOverwriteOutput, ensureWritableOutDir, remuxFile, remuxRequest?.rootDir, setProgress, setWorking, withErrorHandling]);

  const openRemuxCurrentFile = useCallback(() => {
    if (filePath != null) openRemuxFiles([filePath]);
  }, [filePath, openRemuxFiles]);

  const togglePlaySelectedSegments = useCallback(() => togglePlay({ resetPlaybackRate: false, requestPlaybackMode: 'play-selected-segments' }), [togglePlay]);
  const toggleLoopSelectedSegments = useCallback(() => togglePlay({ resetPlaybackRate: false, requestPlaybackMode: 'loop-selected-segments' }), [togglePlay]);

  const copySegmentsToClipboard = useCallback(async () => {
    if (!isFileOpened || selectedSegments.length === 0) return;
    mainApi.writeClipboardText(formatTsvHuman(selectedSegments));
  }, [isFileOpened, selectedSegments]);

  const showIncludeExternalStreamsDialog = useCallback(async () => {
    await withErrorHandling(async () => {
      const { canceled, filePaths } = await showOpenDialog({
        properties: ['openFile'],
        title: t('Include more tracks from other file'),
        ...(filePath != null ? { defaultPath: dirname(filePath) } : {}),
      });
      const [firstFilePath] = filePaths;
      if (canceled || firstFilePath == null) return;
      await addStreamSourceFile(firstFilePath);
    }, i18n.t('Failed to include track'));
  }, [addStreamSourceFile, filePath, t, withErrorHandling]);

  const toggleFullscreenVideo = useCallback(async () => {
    if (!screenfull.isEnabled) {
      console.warn('Fullscreen not allowed');
      return;
    }
    try {
      if (videoRef.current == null) {
        console.warn('No video tag to full screen');
        return;
      }
      invariant(videoContainerRef.current != null);
      await screenfull.toggle(videoContainerRef.current, { navigationUI: 'hide' });
    } catch (err) {
      console.error('Failed to toggle fullscreen', err);
    }
  }, [videoContainerRef, videoRef]);

  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    const onFullscreenChange = () => setFullscreen(screenfull.isFullscreen);
    if (!screenfull.isEnabled) return undefined;
    screenfull.on('change', onFullscreenChange);
    return () => screenfull.off('change', onFullscreenChange);
  }, []);

  const onEditSegmentTags = useCallback((index: number) => {
    setEditingSegmentTagsSegmentIndex(index);
    const seg = cutSegments[index];
    invariant(seg != null);
    setEditingSegmentTags(getSegmentTags(seg));
  }, [cutSegments]);

  const editCurrentSegmentTags = useCallback(() => {
    onEditSegmentTags(currentSegIndexSafe);
  }, [currentSegIndexSafe, onEditSegmentTags]);

  const promptDownloadMediaUrlWrapper = useCallback(async () => {
    try {
      setWorking({ text: t('Downloading URL') });
      await withErrorHandling(async () => {
        const newCustomOutDir = await ensureWritableOutDir({ outDir: customOutDir });
        if (newCustomOutDir == null) {
          errorToast(i18n.t('Please select a working directory first'));
          return;
        }
        const outPath = getDownloadMediaOutPath(newCustomOutDir, `downloaded-media-${Date.now()}.mkv`);
        const downloaded = await promptDownloadMediaUrl(outPath);
        if (downloaded) await loadMedia({ filePath: outPath });
      }, i18n.t('Failed to download URL'));
    } finally {
      setWorking();
    }
  }, [customOutDir, ensureWritableOutDir, loadMedia, setWorking, t, withErrorHandling]);

  type MainKeyboardAction = Exclude<KeyboardAction, 'goToTimecodeDirect'>;

  const mainActions = useMemo(() => {
    async function exportYouTube() {
      if (!checkFileOpened()) return;
      await openYouTubeChaptersDialog(formatYouTube(cutSegments));
    }

    function seekRelAccelerated(amount: number) {
      seekRel(seekAccelerationRef.current * amount);
      seekAccelerationRef.current *= keyboardSeekAccFactor;
    }

    const ret: Record<MainKeyboardAction, () => void> = {
      // NOTE: Do not change these keys because users have bound keys by these names in their config files
      // For actions, see also KeyboardShortcuts.jsx
      togglePlayNoResetSpeed: () => togglePlay(),
      togglePlayResetSpeed: () => togglePlay({ resetPlaybackRate: true }),
      togglePlayOnlyCurrentSegment: () => togglePlay({ resetPlaybackRate: true, requestPlaybackMode: 'play-segment-once' }),
      toggleLoopOnlyCurrentSegment: () => togglePlay({ resetPlaybackRate: true, requestPlaybackMode: 'loop-segment' }),
      toggleLoopStartEndOnlyCurrentSegment: () => togglePlay({ resetPlaybackRate: true, requestPlaybackMode: 'loop-segment-start-end' }),
      togglePlaySelectedSegments,
      toggleLoopSelectedSegments,
      play: () => play(),
      pause,
      reducePlaybackRate: () => userChangePlaybackRate(-1),
      reducePlaybackRateMore: () => userChangePlaybackRate(-1, 2),
      increasePlaybackRate: () => userChangePlaybackRate(1),
      increasePlaybackRateMore: () => userChangePlaybackRate(1, 2),
      timelineToggleComfortZoom,
      captureSnapshot,
      captureSnapshotAsCoverArt,
      captureSnapshotToClipboard,
      setCutStart,
      setCutEnd,
      cleanupFilesDialog,
      splitCurrentSegment,
      focusSegmentAtCursor,
      selectSegmentsAtCursor,
      increaseRotation,
      goToTimecode: () => goToTimecode(),
      seekBackwards: () => seekRelAccelerated(-1 * keyboardNormalSeekSpeed),
      seekBackwards2: () => seekRelAccelerated(-1 * keyboardSeekSpeed2),
      seekBackwards3: () => seekRelAccelerated(-1 * keyboardSeekSpeed3),
      seekForwards: () => seekRelAccelerated(keyboardNormalSeekSpeed),
      seekForwards2: () => seekRelAccelerated(keyboardSeekSpeed2),
      seekForwards3: () => seekRelAccelerated(keyboardSeekSpeed3),
      seekBackwardsPercent: () => seekRelPercent(-0.01),
      seekForwardsPercent: () => seekRelPercent(0.01),
      seekBackwardsKeyframe: () => { seekClosestKeyframe(-1).catch(() => undefined); },
      seekForwardsKeyframe: () => { seekClosestKeyframe(1).catch(() => undefined); },
      seekPreviousFrame: () => shortStep(-1),
      seekNextFrame: () => shortStep(1),
      jumpPrevSegment: () => jumpSeg({ rel: -1 }),
      jumpSeekPrevSegment: () => jumpSeg({ rel: -1, seek: true }),
      jumpNextSegment: () => jumpSeg({ rel: 1 }),
      jumpSeekNextSegment: () => jumpSeg({ rel: 1, seek: true }),
      jumpFirstSegment: () => jumpSeg({ abs: 0 }),
      jumpSeekFirstSegment: () => jumpSeg({ abs: 0, seek: true }),
      jumpLastSegment: () => jumpSeg({ abs: cutSegments.length - 1 }),
      jumpSeekLastSegment: () => jumpSeg({ abs: cutSegments.length - 1, seek: true }),
      jumpCutStart,
      jumpCutEnd,
      jumpTimelineStart,
      jumpTimelineEnd,
      timelineZoomIn: () => zoomRel(1),
      timelineZoomOut: () => zoomRel(-1),
      batchPreviousFile: () => batchFileJump(-1, false),
      batchNextFile: () => batchFileJump(1, false),
      batchOpenPreviousFile: () => batchFileJump(-1, true),
      batchOpenNextFile: () => batchFileJump(1, true),
      batchOpenSelectedFile,
      closeBatch,
      removeCurrentSegment: () => removeWholeSegmentWithUndo(currentSegIndexSafe),
      removeCurrentCutpoint: () => removeSegment(currentSegIndexSafe),
      undo: () => cutSegmentsHistory.back(),
      redo: () => cutSegmentsHistory.forward(),
      labelCurrentSegment: () => labelSegment(currentSegIndexSafe),
      addSegment,
      duplicateCurrentSegment,
      toggleLastCommands,
      export: () => onExportPress(),
      extractCurrentSegmentFramesAsImages,
      extractSelectedSegmentsFramesAsImages,
      reorderSegsByStartTime,
      invertAllSegments,
      fillSegmentsGaps,
      combineOverlappingSegments,
      combineSelectedSegments,
      createFixedDurationSegments,
      createNumSegments,
      createFixedByteSizedSegments,
      createRandomSegments,
      alignSegmentTimesToKeyframes,
      shuffleSegments,
      clearSegments: clearSegmentsWithUndo,
      toggleSegmentsList,
      toggleStreamsSelector,
      extractAllStreams,
      convertFormatCurrentFile: () => userHtml5ifyCurrentFile(),
      convertFormatBatch,
      concatBatch,
      toggleKeyframeCutMode: () => toggleKeyframeCut(true),
      toggleCaptureFormat,
      toggleStripAudio,
      toggleStripVideo,
      toggleStripSubtitle,
      toggleStripThumbnail,
      toggleStripCurrentFilter: () => applyEnabledStreamsFilter(),
      toggleStripAll,
      toggleDarkMode,
      setStartTimeOffset: askStartTimeOffset,
      deselectAllSegments,
      selectAllSegments,
      selectOnlyCurrentSegment,
      editCurrentSegmentTags,
      toggleCurrentSegmentSelected,
      invertSelectedSegments,
      removeSelectedSegments: removeSelectedSegmentsWithUndo,
      fixInvalidDuration: tryFixInvalidDuration,
      decimate: tryDecimate,
      shiftAllSegmentTimes,
      increaseVolume: () => setPlaybackVolume((val) => Math.min(1, val + 0.07)),
      decreaseVolume: () => setPlaybackVolume((val) => Math.max(0, val - 0.07)),
      makeCursorTimeZero: () => setStartTimeOffset(-commandedTimeRef.current),
      toggleMuted,
      copySegmentsToClipboard,
      reloadFile: () => setCacheBuster((v) => v + 1),
      quit: () => mainApi.quitApp(),
      closeCurrentFile: () => { closeFileWithConfirm(); },
      exportYouTube,
      showStreamsSelector: handleShowStreamsSelectorClick,
      html5ify: () => userHtml5ifyCurrentFile({ ignoreRememberedValue: true }),
      openFilesDialog,
      openDirDialog,
      toggleSettings,
      openSendReportDialog: () => { openSendReportDialogWithState(); },
      detectBlackScenes,
      detectSilentScenes,
      detectSceneChanges,
      readAllKeyframes,
      createSegmentsFromKeyframes,
      toggleWaveformMode,
      toggleShowThumbnails,
      toggleShowKeyframes,
      showIncludeExternalStreamsDialog,
      toggleFullscreenVideo,
      selectAllMarkers,
      selectSegmentsByLabel,
      selectSegmentsByExpr,
      labelSelectedSegments,
      mutateSegmentsByExpr,

      // also called from menu (note: no longer a toggle. Esc must be used to close it because it's a dialog now):
      toggleKeyboardShortcuts,
      generateOverviewWaveform,
    };

    return ret;
  }, [togglePlaySelectedSegments, toggleLoopSelectedSegments, pause, timelineToggleComfortZoom, captureSnapshot, captureSnapshotAsCoverArt, captureSnapshotToClipboard, setCutStart, setCutEnd, cleanupFilesDialog, splitCurrentSegment, focusSegmentAtCursor, selectSegmentsAtCursor, increaseRotation, jumpCutStart, jumpCutEnd, jumpTimelineStart, jumpTimelineEnd, batchOpenSelectedFile, closeBatch, addSegment, duplicateCurrentSegment, toggleLastCommands, extractCurrentSegmentFramesAsImages, extractSelectedSegmentsFramesAsImages, reorderSegsByStartTime, invertAllSegments, fillSegmentsGaps, combineOverlappingSegments, combineSelectedSegments, createFixedDurationSegments, createNumSegments, createFixedByteSizedSegments, createRandomSegments, alignSegmentTimesToKeyframes, shuffleSegments, clearSegmentsWithUndo, toggleSegmentsList, toggleStreamsSelector, extractAllStreams, convertFormatBatch, concatBatch, toggleCaptureFormat, toggleStripAudio, toggleStripVideo, toggleStripSubtitle, toggleStripThumbnail, toggleStripAll, toggleDarkMode, askStartTimeOffset, deselectAllSegments, selectAllSegments, selectOnlyCurrentSegment, editCurrentSegmentTags, toggleCurrentSegmentSelected, invertSelectedSegments, removeSelectedSegmentsWithUndo, removeWholeSegmentWithUndo, tryFixInvalidDuration, tryDecimate, shiftAllSegmentTimes, toggleMuted, copySegmentsToClipboard, handleShowStreamsSelectorClick, openFilesDialog, openDirDialog, toggleSettings, detectBlackScenes, detectSilentScenes, detectSceneChanges, readAllKeyframes, createSegmentsFromKeyframes, toggleWaveformMode, toggleShowThumbnails, toggleShowKeyframes, showIncludeExternalStreamsDialog, toggleFullscreenVideo, selectAllMarkers, selectSegmentsByLabel, selectSegmentsByExpr, labelSelectedSegments, mutateSegmentsByExpr, toggleKeyboardShortcuts, generateOverviewWaveform, checkFileOpened, cutSegments, seekRel, keyboardSeekAccFactor, togglePlay, play, userChangePlaybackRate, goToTimecode, keyboardNormalSeekSpeed, keyboardSeekSpeed2, keyboardSeekSpeed3, seekRelPercent, seekClosestKeyframe, shortStep, jumpSeg, zoomRel, batchFileJump, removeSegment, currentSegIndexSafe, cutSegmentsHistory, labelSegment, onExportPress, userHtml5ifyCurrentFile, toggleKeyframeCut, applyEnabledStreamsFilter, setPlaybackVolume, commandedTimeRef, closeFileWithConfirm, openSendReportDialogWithState]);

  const getKeyboardAction = useCallback((action: MainKeyboardAction) => {
    if (isImageActive) return () => undefined;
    return mainActions[action];
  }, [isImageActive, mainActions]);

  const keyUpActions = useMemo(() => {
    function seekReset() {
      seekAccelerationRef.current = 1;
    }
    return {
      seekBackwards: () => seekReset(),
      seekBackwards2: () => seekReset(),
      seekBackwards3: () => seekReset(),
      seekForwards: () => seekReset(),
      seekForwards2: () => seekReset(),
      seekForwards3: () => seekReset(),
    };
  }, []);

  const { keyboardLayoutMap, updateKeyboardLayout } = useKeyboard({ keyBindings, keyUpActions, getKeyboardAction, closeExportConfirm, exportConfirmOpen });

  useEffect(() => {
    // eslint-disable-next-line unicorn/prefer-add-event-listener
    document.ondragover = dragPreventer;
    // eslint-disable-next-line unicorn/prefer-add-event-listener
    document.ondragend = dragPreventer;

    sendRendererMark('app-mount');
    ipcRenderer.send('renderer-ready');
  }, []);

  useEffect(() => {
    ipcRenderer.send('setAskBeforeClose', askBeforeClose && isFileOpened);
  }, [askBeforeClose, isFileOpened]);

  const extractSingleStream = useCallback(async (index: number) => {
    if (!filePath) return;

    if (workingRef.current) return;
    try {
      setWorking({ text: i18n.t('Extracting track') });
      // setStreamsSelectorShown(false);
      const [firstExtractedPath] = await extractStreams({ customOutDir, streams: mainStreams.filter((s) => s.index === index) });
      if (!hideAllNotifications && firstExtractedPath != null) {
        showOsNotification(i18n.t('Track has been extracted'));
        openExportFinishedDialog({ filePath: firstExtractedPath, children: i18n.t('Track has been extracted') });
      }
    } catch (err) {
      showOsNotification(i18n.t('Failed to extract track'));

      if (err instanceof RefuseOverwriteError) {
        showRefuseToOverwrite();
      } else if (err instanceof UserFacingError) {
        errorToast(err.message);
      } else {
        errorToast(i18n.t('Failed to extract track'));
        console.error('Failed to extract track', err);
      }
    } finally {
      setWorking(undefined);
    }
  }, [customOutDir, extractStreams, filePath, hideAllNotifications, mainStreams, openExportFinishedDialog, setWorking, showOsNotification, workingRef]);


  const onVideoError = useCallback(async () => {
    const error = videoRef.current?.error;
    if (!error) return;

    console.error('onVideoError', error.message, error.code);

    try {
      const PIPELINE_ERROR_READ = 2; // e.g. file has been moved after opening https://github.com/mifi/lossless-cut/issues/2423
      const PIPELINE_ERROR_DECODE = 3; // This usually happens when the user presses play or seeks, but the video is not actually playable. To reproduce: "RX100VII PCM audio timecode.MP4" or see https://github.com/mifi/lossless-cut/issues/804
      const MEDIA_ERR_SRC_NOT_SUPPORTED = 4; // Test: issue-668-3.20.1.m2ts - NOTE: DEMUXER_ERROR_COULD_NOT_OPEN and DEMUXER_ERROR_NO_SUPPORTED_STREAMS is also 4

      if (
        (
          (
            // MEDIA_ERR_SRC_NOT_SUPPORTED generally means we need to convert to supported format,
            error.code === MEDIA_ERR_SRC_NOT_SUPPORTED
            // _however_ this error can also happen half way into playback if the file has some corruption
            // but in that case we also get: "DEMUXER_ERROR_COULD_NOT_PARSE: FFmpegDemuxer: PTS is not defined 4"
            // and we don't want to auto convert in that case:
            && !error.message?.startsWith('DEMUXER_ERROR_COULD_NOT_PARSE')
          )
          || error.code === PIPELINE_ERROR_DECODE
        )
        && !usingPreviewFile // if we are already using preview file, we shouldn't try to do it again
        && filePath
        && !(error.code === MEDIA_ERR_SRC_NOT_SUPPORTED && error.message?.startsWith('DEMUXER_ERROR_COULD_NOT_PARSE'))
      ) {
        if (workingRef.current) return;
        try {
          setWorking({ text: i18n.t('Converting to supported format') });

          console.log('Trying to convert to supported format');

          // A valid duration is needed to create a html5ified dummy (`fastest`).
          if (!isDurationValid(parseFfprobeDuration(mainFileFormat?.duration))) {
            throw new UserFacingError(i18n.t('Invalid duration'));
          }

          if (hasVideo || hasAudio) {
            await html5ifyAndLoadWithPreferences(customOutDir, filePath, 'fastest', hasVideo, hasAudio);
            showNotNativelySupportedMessage();
          }
        } catch (err) {
          if (err instanceof UserFacingError) {
            throw err;
          }
          console.error(err);
          showPlaybackFailedMessage();
        } finally {
          setWorking(undefined);
        }
      } else if (error.code === PIPELINE_ERROR_READ) { // file is not readable or was removed
        getSwal().toast.fire({ icon: 'error', timer: 10000, text: i18n.t('Failed to read file. Perhaps it has been moved?') });
      }
    } catch (err) {
      toastError(err);
    }
  }, [videoRef, usingPreviewFile, filePath, workingRef, setWorking, mainFileFormat?.duration, hasVideo, hasAudio, html5ifyAndLoadWithPreferences, customOutDir, showNotNativelySupportedMessage]);

  const onVideoFocus = useCallback<FocusEventHandler<HTMLVideoElement>>((e) => {
    // prevent video element from stealing focus in fullscreen mode https://github.com/mifi/lossless-cut/issues/543#issuecomment-1868167775
    e.target.blur();
  }, []);

  const onVideoClick = useCallback(() => togglePlay(), [togglePlay]);

  const tryExportEdlFile = useCallback(async (type: EdlExportType) => {
    if (!checkFileOpened() || selectedSegments.length === 0) return;
    await withErrorHandling(async () => {
      await exportEdlFile({ type, cutSegments: selectedSegments, customOutDir, filePath, getFrameCount });
    }, i18n.t('Failed to export project'));
  }, [checkFileOpened, customOutDir, filePath, getFrameCount, selectedSegments, withErrorHandling]);

  const importEdlFile = useCallback(async (type: EdlImportType) => {
    if (!checkFileOpened()) return;

    await withErrorHandling(async () => {
      const edl = await askForEdlImport({ type, fps: detectedFps, fileDuration, defaultPath: type === 'cmproj' ? getOutDir(customOutDir, filePath) : getFileDir(filePath) });
      if (edl.length > 0) loadCutSegments({ segments: edl, append: true, clampDuration: fileDuration });
    }, i18n.t('Failed to import project file'));
  }, [checkFileOpened, customOutDir, detectedFps, fileDuration, filePath, loadCutSegments, withErrorHandling]);

  useEffect(() => {
    const openFiles = async (filePaths: string[]) => userOpenFiles(filePaths.map((p) => resolvePathIfNeeded(p)));

    async function actionWithCatch(fn: () => Promise<void>) {
      try {
        await fn();
      } catch (err) {
        handleError({ err });
      }
    }

    const allActions = [
      // actions with arguments:
      [
        'openFiles',
        async (...argsRaw: unknown[]) => {
          await openFiles(...openFilesActionArgsSchema.parse(argsRaw));
        },
      ] as const,
      [
        'goToTimecodeDirect',
        async (...argsRaw: unknown[]) => {
          await goToTimecodeDirect(...goToTimecodeDirectArgsSchema.parse(argsRaw));
        },
      ] as const,
      ...Object.entries({
        // todo separate actions per type and move them into mainActions? https://github.com/mifi/lossless-cut/issues/254#issuecomment-932649424
        importEdlFile,
        exportEdlFile: tryExportEdlFile,
        promptDownloadMediaUrl: promptDownloadMediaUrlWrapper,
      }).map(([key, fn]) => [
        key,
        async (...args: unknown[]) => {
          await (fn as (...args2: unknown[]) => Promise<void>)(...args);
        },
      ] as const),
      // all main actions (no arguments):
      ...Object.entries(mainActions).map(([key, fn]) => [
        key,
        async () => {
          fn();
        },
      ] as const),
    ];

    const allActionsMap = Object.fromEntries(allActions);

    const actionsWithCatch = allActions.map(([key, fn]) => [
      key,
      (...args: Parameters<typeof fn>) => actionWithCatch(() => fn(...args)),
    ] as const);

    async function tryApiAction(event: IpcRendererEvent, { id, action, args }: ApiActionRequest) {
      console.log('API action:', action, args);
      try {
        const fn = allActionsMap[action];
        if (!fn) throw new Error(`Action not found: ${action}`);
        // todo validate arguments
        await (args != null ? fn(...args) : fn());
      } catch (err) {
        console.error(err);
      } finally {
        // todo correlation ids
        event.sender.send('apiActionResponse', { id });
      }
    }

    const ipcActions = actionsWithCatch.map(([key, fn]) => [
      key,
      (_event: IpcRendererEvent, ...args: Parameters<typeof fn>) => actionWithCatch(() => fn(...args)),
    ] as const);

    ipcActions.forEach(([key, action]) => ipcRenderer.on(key, action));
    ipcRenderer.on('apiAction', tryApiAction);

    return () => {
      ipcActions.forEach(([key, action]) => ipcRenderer.off(key, action));
      ipcRenderer.off('apiAction', tryApiAction);
    };
  }, [checkFileOpened, customOutDir, detectedFps, filePath, getFrameCount, getKeyboardAction, goToTimecodeDirect, handleError, importEdlFile, loadCutSegments, mainActions, promptDownloadMediaUrlWrapper, selectedSegments, toggleKeyboardShortcuts, tryExportEdlFile, userOpenFiles]);

  const handleBatchFilesDrop = useCallback<DragEventHandler<HTMLDivElement>>(async (ev) => {
    ev.preventDefault();
    if (!ev.dataTransfer) return;
    await withErrorHandling(async () => {
      const filePaths = [...ev.dataTransfer.files].map((f) => webUtils.getPathForFile(f));
      await mainApi.focusWindow();
      batchLoadPaths(filePaths, true);
    });
  }, [batchLoadPaths, withErrorHandling]);

  const handleStreamSourceFileDrop = useCallback<DragEventHandler<HTMLDivElement>>(async (ev) => {
    ev.preventDefault();
    if (!ev.dataTransfer) return;
    await withErrorHandling(async () => {
      const filePaths = [...ev.dataTransfer.files].map((f) => webUtils.getPathForFile(f));
      if (filePaths.length !== 1) return;
      await mainApi.focusWindow();
      addStreamSourceFile(filePaths[0]!);
    });
  }, [addStreamSourceFile, withErrorHandling]);

  useEffect(() => {
    async function onDrop(ev: DragEvent) {
      ev.preventDefault();
      if (!ev.dataTransfer) return;
      const filePaths = [...ev.dataTransfer.files].map((f) => webUtils.getPathForFile(f));
      await mainApi.focusWindow();
      userOpenFiles(filePaths);
    }
    const element = videoContainerRef.current;
    element?.addEventListener('drop', onDrop);
    return () => element?.removeEventListener('drop', onDrop);
  }, [userOpenFiles, videoContainerRef]);

  useEffect(() => {
    function onDrop(ev: DragEvent) {
      // default drop handler to prevent new electron window from popping up https://github.com/electron/electron/issues/39839
      ev.preventDefault();
    }
    document.body.addEventListener('drop', onDrop);
    return () => document.body.removeEventListener('drop', onDrop);
  }, []);

  const renderOutFmt = useCallback((style: CSSProperties) => (
    <OutputFormatSelect style={style} detectedFileFormat={detectedFileFormat} fileFormat={fileFormat} onOutputFormatUserChange={onOutputFormatUserChange} />
  ), [detectedFileFormat, fileFormat, onOutputFormatUserChange]);

  const onTunerRequested = useCallback((type: TunerType) => {
    setSettingsVisible(false);
    setTunerVisible(type);
    if (type === 'waveformHeight') {
      setWaveformMode('waveform');
    }
  }, [setWaveformMode]);


  useEffect(() => {
    // 第 46 轮：FFmpeg 自检会 spawn 两个进程（冷启动受 Defender 扫描影响），
    // 改为首屏后延迟执行，避免和 renderer 首次挂载抢 I/O。
    let cancelled = false;
    const timer = window.setTimeout(() => {
      runStartupCheck({ customFfPath, onError: ({ title, message }) => setGenericError({ title, err: message }) })
        .then((info) => { if (!cancelled) setFfmpegInfo(info); })
        .catch(() => undefined);
    }, 1500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [customFfPath, setGenericError]);

  const appContext = useMemo<AppContextType>(() => ({
    working,
    setWorking,
    handleError,
    showGenericDialog,
    confirmDialog,
    keyboardLayoutMap,
    updateKeyboardLayout,
  }), [confirmDialog, handleError, keyboardLayoutMap, setWorking, showGenericDialog, updateKeyboardLayout, working]);


  const toggleLeftBar = useCallback(() => setLeftBarVisible((val) => !val), []);

  // P1.11：左栏宽度拖拽（与 LocalBase 同：拖动中 body.is-resizing 整窗 col-resize，松手才写 localStorage）
  useEffect(() => {
    if (!draggingSide) return undefined;
    const onMove = (e: MouseEvent) => {
      const ribbonWidth = 44;
      const maxW = Math.max(200, window.innerWidth - 420);
      const w = Math.round(Math.min(Math.max(e.clientX - ribbonWidth, 200), maxW));
      sideWRef.current = w;
      setSideW(w);
    };
    const onUp = () => {
      setDraggingSide(false);
      localStorage.setItem('lc-sidebar-width', String(sideWRef.current));
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    document.body.classList.add('is-resizing');
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      document.body.classList.remove('is-resizing');
    };
  }, [draggingSide]);

  // 第 37 轮：右栏宽度拖拽（从窗口右缘往左量，松手才写 localStorage）
  useEffect(() => {
    if (!draggingRight) return undefined;
    const onMove = (e: MouseEvent) => {
      const maxW = Math.max(200, window.innerWidth - 420);
      const w = Math.round(Math.min(Math.max(window.innerWidth - e.clientX, 200), maxW));
      rightWRef.current = w;
      setRightW(w);
    };
    const onUp = () => {
      setDraggingRight(false);
      localStorage.setItem('lc-right-sidebar-width', String(rightWRef.current));
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    document.body.classList.add('is-resizing');
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      document.body.classList.remove('is-resizing');
    };
  }, [draggingRight]);

  // 记住最近打开的文件夹（左栏底部的库切换菜单用）
  useEffect(() => {
    const dir = currentVaultDir ?? (filePath ? dirname(filePath) : undefined);
    if (dir == null) return;
    setRecentDirs((prev) => {
      // 已有仓库：切换只换当前目录，绝不改变列表顺序
      if (prev.includes(dir)) return prev;
      // 新仓库：置顶，保留最多 8 条（满了挤掉最旧的一条）
      const next = [dir, ...prev].slice(0, 8);
      try {
        localStorage.setItem('lc-recent-dirs', JSON.stringify(next));
      } catch {
        // 忽略存储失败
      }
      return next;
    });
  }, [currentVaultDir, filePath]);

  // P1.22 记住工作区（下次启动用）：当前目录 + 当前文件；**不存整份列表**（旧版存了上千条，启动自己把自己卡住）
  useEffect(() => {
    try {
      const dir = currentVaultDir ?? (filePath ? dirname(filePath) : (batchFiles[0] ? dirname(batchFiles[0].path) : undefined));
      if (!dir && !filePath) {
        if (hadVaultSessionRef.current) localStorage.removeItem(SESSION_KEY);
        return;
      }
      hadVaultSessionRef.current = true;
      localStorage.setItem(SESSION_KEY, JSON.stringify({ dir, open: filePath }));
    } catch {
      // 忽略存储失败
    }
  }, [batchFiles, filePath, currentVaultDir]);

  // 库面板：只加入列表（不切换当前库）
  const addFolderToListOnly = useCallback(async () => {
    const { canceled, filePaths } = await showOpenDialog({ properties: ['openDirectory'], defaultPath: lastOpenedPathRef.current!, title: t('Open folder') });
    if (canceled || filePaths.length === 0) return;
    const dir = filePaths[0]!;
    setRecentDirs((prev) => {
      if (prev.includes(dir)) return prev;
      const next = [dir, ...prev].slice(0, 8);
      try {
        localStorage.setItem('lc-recent-dirs', JSON.stringify(next));
      } catch {
        // 忽略存储失败
      }
      return next;
    });
  }, [t]);

  // 管理仓库：拖动排序后落盘（只改顺序，不切换当前库）
  const reorderRecentDirs = useCallback((dirs: string[]) => {
    setRecentDirs(dirs);
    try {
      localStorage.setItem('lc-recent-dirs', JSON.stringify(dirs));
    } catch {
      // 忽略存储失败
    }
  }, []);

  // 管理仓库：从最近列表里移除一条（只动 localStorage 的 lc-recent-dirs，不删任何文件）
  const removeRecentDir = useCallback((dir: string) => {
    setRecentDirs((prev) => {
      const next = prev.filter((d) => d !== dir);
      try {
        localStorage.setItem('lc-recent-dirs', JSON.stringify(next));
      } catch {
        // 忽略存储失败
      }
      return next;
    });
  }, []);

  const handleCloseTab = useCallback(async (path: string) => {
    const tabIndex = sessionTabs.findIndex((tab) => tab.path === path);
    if (tabIndex === -1) return;

    if (isImagePath(path)) {
      setSessionTabs((prev) => prev.filter((tab) => tab.path !== path));
      if (path !== imagePath) return;

      const neighbor = sessionTabs[tabIndex + 1] ?? sessionTabs[tabIndex - 1];
      setImagePath(undefined);
      if (neighbor != null) {
        if (isImagePath(neighbor.path)) openImageFile(neighbor.path, 'switch');
        else await batchOpenSingleFile(neighbor.path, 'switch');
      }
      return;
    }

    if (path !== filePath) {
      setSessionTabs((prev) => prev.filter((tab) => tab.path !== path));
      return;
    }

    const neighbor = sessionTabs[tabIndex + 1] ?? sessionTabs[tabIndex - 1];
    const closed = await closeFileWithConfirm();
    if (!closed) return;
    setSessionTabs((prev) => prev.filter((tab) => tab.path !== path));
    if (neighbor != null) {
      if (isImagePath(neighbor.path)) openImageFile(neighbor.path, 'switch');
      else await batchOpenSingleFile(neighbor.path, 'switch');
    }
  }, [sessionTabs, filePath, imagePath, openImageFile, closeFileWithConfirm, batchOpenSingleFile]);

  const selectSessionTab = useCallback((path: string) => {
    if (isImagePath(path)) {
      openImageFile(path, 'switch');
      return;
    }
    setImagePath(undefined);
    batchOpenSingleFile(path, 'switch');
  }, [batchOpenSingleFile, openImageFile]);

  // 左栏底栏显示的「当前仓库/目录」：优先用切仓库选定的目录，其次才看当前文件所在目录
  const currentFolderName = useMemo(() => {
    if (currentVaultDir) return basename(currentVaultDir);
    const p = batchFiles[0]?.path ?? filePath;
    if (p == null) return undefined;
    return basename(dirname(p));
  }, [batchFiles, filePath, currentVaultDir]);

  function renderSubtitles() {
    if (!activeSubtitle) return null;
    return <track default kind="subtitles" label={activeSubtitle.lang} srcLang="en" src={activeSubtitle.url} />;
  }

  // throw new Error('Test error boundary');

  // P1.10：tokens.css（从 LocalBase 原样搬来）用 :root[data-theme] 切明暗，跟 LocalBase 同一写法
  useEffect(() => {
    document.documentElement.dataset['theme'] = darkMode ? 'dark' : 'light';
  }, [darkMode]);

  // P1.10：正文底色/文字色改用 tokens 语义变量（和 LocalBase 同一套）——
  // 这样「选中标签 = 正文底色」才能真正连成一体，而不是 gray-1 vs background-primary 两套灰
  const baseColorStyle = useMemo(() => ({ color: 'var(--text-normal)', background: 'var(--background-primary)', colorScheme: darkMode ? 'only dark' : 'only light' }), [darkMode]);

  const rootClass = useMemo(() => [
    'lb',
    ...(darkMode ? ['dark-theme'] : []),
    ...(prefersReducedMotion ? ['no-animations'] : []),
  ].join(' '), [darkMode, prefersReducedMotion]);

  const rootStyle = useMemo<CSSProperties>(() => ({ ...baseColorStyle, display: 'flex', flexDirection: 'column', height: '100vh', transition: darkModeTransition, ['--sidebar-width' as never]: `${sideW}px`, ['--outline-width' as never]: `${rightW}px` }), [baseColorStyle, rightW, sideW]);

  // 第 44 轮：片段列表在「片段 / 捕获帧 / 导出」三个页签共用，避免空页和重复实现。
  function renderSegmentList() {
    return (
      <SegmentList
        key={filePath ?? 'no-file'}
        width={rightW}
        currentSegIndex={currentSegIndexSafe}
        cutSegments={cutSegments}
        inverseCutSegments={inverseCutSegments}
        getFrameCount={getFrameCount}
        formatTimecode={formatTimecode}
        parseTimecode={parseTimecode}
        fileDuration={fileDuration ?? 0}
        setCutStart={setCutStart}
        setCutEnd={setCutEnd}
        onSegClick={setCurrentSegIndex}
        updateSegOrder={updateSegOrder}
        updateSegOrders={updateSegOrders}
        onLabelSegment={labelSegment}
        onRenameSegments={renameSegments}
        maxLabelLength={maxLabelLength}
        firstSegmentAtCursor={firstSegmentAtCursor}
        addSegment={addSegment}
        onDuplicateSegmentClick={duplicateSegment}
        removeSegment={removeSegment}
        onRemoveWholeWithUndo={removeWholeSegmentWithUndo}
        onQuickExportForIndex={quickExportSegment}
        draftCut={draftCut}
        onClearDraft={clearDraft}
        exportSegments={segmentsToExport}
        splitCurrentSegment={splitCurrentSegment}
        selectedSegments={selectedSegments}
        onSelectSingleSegment={selectOnlySegment}
        onToggleSegmentSelected={toggleSegmentSelected}
        onReplaceSelectedSegments={replaceSelectedSegments}
        onDeselectAllSegments={deselectAllSegments}
        onSelectAllSegments={selectAllSegments}
        onInvertSelectedSegments={invertSelectedSegments}
        onExtractSegmentsFramesAsImages={extractSegmentsFramesAsImages}
        onExtractSelectedSegmentsFramesAsImages={extractSelectedSegmentsFramesAsImages}
        jumpSegStart={jumpSegStart}
        jumpSegEnd={jumpSegEnd}
        onSelectSegmentsByLabel={selectSegmentsByLabel}
        onSelectSegmentsByExpr={selectSegmentsByExpr}
        onSelectAllMarkers={selectAllMarkers}
        onMutateSegmentsByExpr={mutateSegmentsByExpr}
        updateSegAtIndex={updateSegAtIndex}
        editingSegmentTags={editingSegmentTags}
        editingSegmentTagsSegmentIndex={editingSegmentTagsSegmentIndex}
        setEditingSegmentTags={setEditingSegmentTags}
        setEditingSegmentTagsSegmentIndex={setEditingSegmentTagsSegmentIndex}
        onEditSegmentTags={onEditSegmentTags}
        getSegEstimatedSize={getSegEstimatedSize}
      />
    );
  }

  function renderRightPanelBody() {
    if (effectiveRightView === 'details') {
      if (imagePath != null) return <ImageInfoPanel filePath={imagePath} info={imageInfo} size={imageSize} />;
      if (isFileOpened && filePath != null) {
        return (
          <VideoInfoPanel
            filePath={filePath}
            stats={mainFileMeta?.stats}
            ffprobeMeta={mainFileMeta?.ffprobeMeta}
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
        {renderSegmentList()}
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
            onClick={openExportDetails}
          >
            {t('Detailed settings')}…
          </button>
        </div>
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion={reducedMotion}>
      <AppContext.Provider value={appContext}>
        <SegColorsContext.Provider value={segColorsContext}>
          <UserSettingsContext.Provider value={userSettingsContext}>
            <div className={rootClass} style={rootStyle} id="app-root">
              {/* P1.10：40px 单行顶栏（折叠 + 标签 + 右栏页签 + 窗口按钮） */}
              <TitleBar
                leftBarVisible={leftBarVisible}
                onToggleLeftBar={toggleLeftBar}
                rightBarVisible={showRightBar}
                onToggleRightBar={toggleSegmentsList}
                rightView={effectiveRightView}
                onRightViewChange={setRightView}
                imageActive={isImageActive}
                tabs={sessionTabs}
                activePath={activePath}
                onSelectTab={selectSessionTab}
                onCloseTab={handleCloseTab}
              />

              <div style={{ flexGrow: 1, display: 'flex', overflowY: 'hidden', minHeight: 0 }}>
                {/* P1 骨架：最左 Ribbon 图标条 */}
                <Ribbon
                  isFileOpened={isFileOpened}
                  canMerge={selectedMediaBatchFiles.length >= 2}
                  onOpenFile={openFilesDialog}
                  onOpenFolder={openDirDialog}
                  onMergeFiles={concatBatch}
                  onExport={onExportPress}
                  onToggleDarkMode={toggleDarkMode}
                  darkMode={darkMode}
                />

                <AnimatePresence>
                  {leftBarVisible && (
                  <BatchFilesList
                    key="batch-files"
                    selectedBatchFiles={selectedBatchFiles}
                    filePath={activePath}
                    width={sideW}
                    batchFiles={batchFiles}
                    setBatchFiles={setBatchFiles}
                    vaultFolders={vaultFolders}
                    vaultTruncated={vaultTruncated}
                    onSelectedBatchFilesChange={setSelectedBatchFiles}
                    onBatchFileOpen={onBatchFileOpen}
                    onTrashEntries={handleTrashEntries}
                    onMergeFilesClick={concatBatch}
                    onConvertFiles={convertFormatBatch}
                    onConvertFolder={convertFolderFormat}
                    onRemuxFiles={openRemuxFiles}
                    onRemuxFolder={openRemuxFolder}
                    onDrop={handleBatchFilesDrop}
                    folderName={currentFolderName}
                    activeDir={currentVaultDir ?? (filePath ? dirname(filePath) : undefined)}
                    recentDirs={recentDirs}
                    onOpenFolder={openDirDialog}
                    onSwitchVault={switchVault}
                    startManagerOpen={startupSession == null}
                    onReorderDirs={reorderRecentDirs}
                    onAddOnlyDir={addFolderToListOnly}
                    onRemoveDir={removeRecentDir}
                    onSettings={toggleSettings}
                    onVaultMutation={handleVaultMutation}
                    onRefreshVault={refreshCurrentVault}
                  />
                  )}
                </AnimatePresence>

                {/* P1.11：左栏拖宽手柄（照 LocalBase .rs-handle：3px、通窗高、hover 变强调色） */}
                {leftBarVisible && (
                // eslint-disable-next-line jsx-a11y/no-static-element-interactions
                <div
                  className={`rs-handle left${draggingSide ? ' dragging' : ''}`}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setDraggingSide(true);
                  }}
                />
                )}

                {/* 第 37 轮：主列 = 二级工具条 + 视频 + 底部时间轴；右栏移到主列外，通高 */}
                <div className="main-col" style={{ display: 'flex', flexDirection: 'column', flexGrow: 1, minWidth: 0, minHeight: 0, overflow: 'hidden' }}>
                  {imagePath != null ? (
                    <ImagePanelHeader
                      filePath={imagePath}
                      rootDir={breadcrumbRootDir}
                      info={imageInfo}
                      size={imageSize}
                      onCopyPath={() => { copyImagePath().catch(() => undefined); }}
                      onShowInFolder={showImageInFolder}
                      onReload={reloadImage}
                    />
                  ) : (
                    <MainPanelHeader
                      filePath={filePath}
                      rootDir={breadcrumbRootDir}
                      isFileOpened={isFileOpened}
                      hasVideo={hasVideo}
                      hasAudio={hasAudio}
                      zoom={zoom}
                      setZoom={zoomAbs}
                      playbackRate={playbackRate}
                      outputPlaybackRate={outputPlaybackRate}
                      setOutputPlaybackRate={setOutputPlaybackRate}
                      detectedFps={detectedFps}
                      rotation={rotation}
                      isRotationSet={isRotationSet}
                      increaseRotation={increaseRotation}
                      waveformMode={waveformMode}
                      showThumbnails={showThumbnails}
                      keyframesEnabled={keyframesEnabled}
                      toggleWaveformMode={toggleWaveformMode}
                      toggleShowThumbnails={toggleShowThumbnails}
                      toggleShowKeyframes={toggleShowKeyframes}
                      jumpTimelineStart={jumpTimelineStart}
                      jumpTimelineEnd={jumpTimelineEnd}
                      jumpPrevSegment={() => jumpSeg({ rel: -1, seek: true })}
                      jumpNextSegment={() => jumpSeg({ rel: 1, seek: true })}
                      jumpCutStart={jumpCutStart}
                      jumpCutEnd={jumpCutEnd}
                      seekClosestKeyframe={seekClosestKeyframe}
                      timelineToggleComfortZoom={timelineToggleComfortZoom}
                      toggleLoopSelectedSegments={toggleLoopSelectedSegments}
                      cleanupFilesDialog={cleanupFilesDialog}
                      onRemuxCurrentFile={openRemuxCurrentFile}
                      fullscreen={fullscreen}
                      onToggleFullscreen={toggleFullscreenVideo}
                      extraTools={isFileOpened ? (
                        <HeaderMediaControls
                          numStreamsToCopy={numStreamsToCopy}
                          numStreamsTotal={numStreamsTotal}
                          enabledStreamsFilter={enabledStreamsFilter}
                          onOpenStreams={() => setStreamsSelectorShown(true)}
                          onChangeFilter={changeEnabledStreamsFilter}
                          onApplyFilter={applyEnabledStreamsFilter}
                          playbackVolume={playbackVolume}
                          setPlaybackVolume={setPlaybackVolume}
                          onToggleMutedClick={toggleMuted}
                          shouldShowPlaybackStreamSelector={shouldShowPlaybackStreamSelector}
                          subtitleStreams={subtitleStreams}
                          videoStreams={videoStreams}
                          audioStreams={audioStreams}
                          activeSubtitleStreamIndex={activeSubtitleStreamIndex}
                          activeVideoStreamIndex={activeVideoStreamIndex}
                          activeAudioStreamIndexes={activeAudioStreamIndexes}
                          onActiveSubtitleChange={onActiveSubtitleChange}
                          onActiveVideoStreamChange={onActiveVideoStreamChange}
                          onActiveAudioStreamsChange={onActiveAudioStreamsChange}
                        />
                      ) : undefined}
                    />
                  )}

                  {isImageActive && imageUrl != null && <ImageViewer imageUrl={imageUrl} onInfo={setImageInfo} />}

                  {/* Middle part (also shown in fullscreen): */}
                  <div style={{ position: 'relative', flexGrow: 1, minHeight: 0, overflow: 'hidden', display: isImageActive ? 'none' : undefined }} ref={videoContainerRef}>
                    {!isFileOpened && <NoFileLoaded onOpenPicker={() => setFilePickerOpen(true)} />}

                    {working?.inline && <TaskProgress text={working.text} progress={progress} onAbortClick={abortWorking} />}

                    <div className="no-user-select" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, visibility: !isFileOpened || !hasVideo || bigWaveformEnabled ? 'hidden' : undefined }} onWheel={onTimelineWheel}>
                      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
                      <video
                        className={styles['video']}
                        tabIndex={-1}
                        muted={playbackVolume === 0 || compatPlayerEnabled}
                        ref={videoRef}
                        style={mainVideoStyle}
                        onPlay={onStartPlaying}
                        onPause={onStopPlaying}
                        onAbort={onVideoAbort}
                        onDurationChange={onDurationChange}
                        onTimeUpdate={onTimeUpdate}
                        onError={onVideoError}
                        onClick={onVideoClick}
                        onDoubleClick={toggleFullscreenVideo}
                        onFocusCapture={onVideoFocus}
                        onSeeked={onSeeked}
                      >
                        {renderSubtitles()}
                      </video>

                      {filePath != null && compatPlayerEnabled && <MediaSourcePlayer rotate={effectiveRotation} filePath={filePath} videoStream={activeVideoStream} audioStreams={activeAudioStreams} masterVideoRef={videoRef} mediaSourceQuality={mediaSourceQuality} ffmpegHwaccel={ffmpegHwaccel} baseVideoStyle={mainVideoStyle} />}
                    </div>

                    {bigWaveformEnabled && <BigWaveform waveforms={waveforms} relevantTime={relevantTime} playing={playing} fileDurationNonZero={fileDurationNonZero} zoom={zoomUnrounded} seekRel={seekRel} darkMode={darkMode} />}

                    {compatPlayerEnabled && (
                      <div style={{ position: 'absolute', top: 0, right: 0, left: 0, marginTop: '1em', marginLeft: '1em', color: 'var(--text-normal)', opacity: 0.7, display: 'flex', alignItems: 'center', pointerEvents: 'none' }}>
                        {isRotationSet ? (
                          <>
                            <RotateCcwIcon size={26} style={{ marginRight: 5 }} />
                            {t('Rotation preview')}
                          </>
                        ) : (
                          <>
                            {t('FFmpeg-assisted playback')}
                          </>
                        )}

                        <div style={{ cursor: 'pointer', pointerEvents: 'initial', color: 'var(--text-normal)', opacity: 0.7, padding: '.2em', marginLeft: '.5em' }} role="button" onClick={() => incrementMediaSourceQuality()} title={t('Select playback quality')}>{mediaSourceQualities[mediaSourceQuality]}</div>

                        {!compatPlayerRequired && <CircleXIcon role="button" style={{ cursor: 'pointer', pointerEvents: 'initial', verticalAlign: 'middle', padding: '.2em' }} onClick={handleHideCompatPlayerClick} />}
                      </div>
                    )}

                    {/* 右下角状态气泡（对齐 LocalBase .status-bar：不占布局高度） */}
                    <StatusBar
                      fileDuration={fileDuration ?? 0}
                      displayTime={displayTime}
                      isFileOpened={isFileOpened}
                      numSegments={cutSegments.length}
                      formatTimecode={formatTimecode}
                      getFrameCount={getFrameCount}
                    />

                    {fullscreen && isFileOpened && hasVideo && (
                    <FullscreenScrubber
                      duration={fileDurationNonZero}
                      time={playerTime}
                      seekAbs={seekAbs}
                      formatTimecode={formatTimecode}
                    />
                    )}
                  </div>

                  <div style={{ ...bottomStyle, display: isImageActive ? 'none' : undefined }}>
                    <Timeline
                      shouldShowKeyframes={shouldShowKeyframes}
                      waveforms={waveforms}
                      overviewWaveform={overviewWaveform}
                      shouldShowWaveform={shouldShowWaveform}
                      waveformEnabled={waveformEnabled}
                      waveformHeight={waveformHeight}
                      showThumbnails={showThumbnails}
                      neighbouringKeyFrames={neighbouringKeyFrames}
                      thumbnails={thumbnailsSorted}
                      playerTime={playerTime}
                      commandedTime={commandedTime}
                      relevantTime={relevantTime}
                      commandedTimeRef={commandedTimeRef}
                      startTimeOffset={startTimeOffset}
                      zoom={zoom}
                      seekAbs={seekAbs}
                      fileDurationNonZero={fileDurationNonZero}
                      cutSegments={cutSegments}
                      draftCut={draftCut}
                      setCurrentSegIndex={(index) => {
                        setCurrentSegIndex(index);
                        const segment = cutSegments[index];
                        if (segment != null) selectOnlySegment(segment);
                      }}
                      currentSegIndexSafe={currentSegIndexSafe}
                      currentCutSeg={currentCutSeg}
                      inverseCutSegments={inverseCutSegments}
                      formatTimecode={formatTimecode}
                      zoomWindowStartTime={zoomWindowStartTime}
                      zoomWindowEndTime={zoomWindowEndTime}
                      onZoomWindowStartTimeChange={setZoomWindowStartTime}
                      onGenerateOverviewWaveformClick={generateOverviewWaveform}
                      playing={playing}
                      isFileOpened={isFileOpened}
                      onWheel={onTimelineWheel}
                      goToTimecode={goToTimecode}
                      darkMode={darkMode}
                      setCutTime={setCutTime}
                      setHoveringTime={setHoveringTime}
                    />

                    <BottomBar
                      playing={playing}
                      shortStep={shortStep}
                      seekClosestKeyframe={seekClosestKeyframe}
                      togglePlay={togglePlay}
                      isFileOpened={isFileOpened}
                    />

                  </div>
                </div>

                {/* 第 37 轮：右栏通高、可拖宽、常驻；页签已回到顶栏 */}
                {showRightBar && (
                // eslint-disable-next-line jsx-a11y/no-static-element-interactions
                <div
                  className={`rs-handle right${draggingRight ? ' dragging' : ''}`}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setDraggingRight(true);
                  }}
                />
                )}

                {showRightBar && (
                <div className="right-panel-shell" style={{ width: rightW }}>
                  <RightPanelSubBar
                    view={effectiveRightView}
                    isImage={imagePath != null}
                    isFileOpened={isFileOpened}
                    selectedCount={selectedSegments.length}
                    onRemoveSelected={removeSelectedSegmentsWithUndo}
                    onSelectAll={selectAllSegments}
                    onDeselectAll={deselectAllSegments}
                    onInvertSelected={invertSelectedSegments}
                    onClearSegments={clearSegmentsWithUndo}
                    onUndoRemove={undoRemovalNow}
                    canUndoRemove={undoRemoval != null}
                    onCapture={captureSnapshot}
                    onCaptureToClipboard={captureSnapshotToClipboard}
                    onCaptureAsCoverArt={captureSnapshotAsCoverArt}
                    onCopyPath={() => { copyActivePath().catch(() => undefined); }}
                    onShowInFolder={showActiveInFolder}
                    onReloadImage={reloadImage}
                  />

                  <div className="right-panel-body">
                    {renderRightPanelBody()}
                  </div>
                </div>
                )}
              </div>

              {tunerVisible != null && <ValueTuners type={tunerVisible} onFinished={() => setTunerVisible(undefined)} />}

              {/* Dialogs */}

              {exportConfirmOpen && (
                <Suspense fallback={null}>
                  <LazyExportConfirm areWeCutting={areWeCutting} segmentsOrInverse={segmentsOrInverse} segmentsToExport={segmentsToExport} willMerge={willMerge} visible={exportConfirmOpen} mode={exportDialogMode} onClosePress={closeExportConfirm} onExportConfirm={onExportConfirm} renderOutFmt={renderOutFmt} outputDir={outputDir} numStreamsTotal={numStreamsTotal} numStreamsToCopy={numStreamsToCopy} onShowStreamsSelectorClick={handleShowStreamsSelectorClick} outFormat={fileFormat} cutFileTemplate={cutFileTemplateOrDefault} cutMergedFileTemplate={cutMergedFileTemplateOrDefault} generateCutFileNames={generateCutFileNames} generateCutMergedFileNames={generateCutMergedFileNames} currentSegIndexSafe={currentSegIndexSafe} mainCopiedThumbnailStreams={mainCopiedThumbnailStreams} hvc1NeededStreams={hvc1NeededStreams} autoHvc1AppliedCount={autoHvc1AppliedCount} needSmartCut={needSmartCut} isEncoding={isEncoding} encBitrate={encBitrate} setEncBitrate={setEncBitrate} outputPlaybackRate={outputPlaybackRate} lossyMode={lossyMode} neighbouringKeyFrames={neighbouringKeyFrames} findNearestKeyFrameTime={findNearestKeyFrameTime} formatTimecode={formatTimecode} />
                </Suspense>
              )}

              <Dialog.Root open={streamsSelectorShown} onOpenChange={setStreamsSelectorShown}>
                <Dialog.Portal>
                  <Dialog.Overlay />
                  <Dialog.Content style={{ width: '80em' }}>
                    <Dialog.Title>{t('Tracks')}</Dialog.Title>
                    <Dialog.Description>{t('Click to select which tracks to keep when exporting:')}</Dialog.Description>

                    {mainStreams && filePath != null && (
                      <Suspense fallback={null}>
                        <LazyStreamsSelector
                          mainFilePath={filePath}
                          mainFileFormat={mainFileFormat}
                          mainFileChapters={mainFileChapters}
                          allFilesMeta={allFilesMeta}
                          externalFilesMeta={externalFilesMeta}
                          setExternalFilesMeta={setExternalFilesMeta}
                          showAddStreamSourceDialog={showIncludeExternalStreamsDialog}
                          mainFileStreams={mainStreams}
                          isCopyingStreamId={isCopyingStreamId}
                          toggleCopyStreamId={toggleCopyStreamId}
                          setCopyStreamIdsForPath={setCopyStreamIdsForPath}
                          onExtractAllStreamsPress={extractAllStreams}
                          onExtractStreamPress={extractSingleStream}
                          shortestFlag={shortestFlag}
                          setShortestFlag={setShortestFlag}
                          nonCopiedExtraStreams={nonCopiedExtraStreams}
                          paramsByFile={paramsByFile}
                          setParamsByFile={setParamsByFile}
                          updateStreamParams={updateStreamParams}
                          formatTimecode={formatTimecode}
                          loadSubtitleTrackToSegments={loadSubtitleTrackToSegments}
                          toggleCopyStreamIds={toggleCopyStreamIds}
                          changeEnabledStreamsFilter={changeEnabledStreamsFilter}
                          toggleCopyAllStreamsForPath={toggleCopyAllStreamsForPath}
                          onStreamSourceFileDrop={handleStreamSourceFileDrop}
                          outFormat={fileFormat}
                          confirmDialog={confirmDialog}
                        />
                      </Suspense>
                    )}

                    <Dialog.CloseButton />
                  </Dialog.Content>
                </Dialog.Portal>
              </Dialog.Root>

              <LastCommands visible={lastCommandsVisible} onTogglePress={toggleLastCommands} ffmpegCommandLog={ffmpegCommandLog} setFfmpegCommandLog={setFfmpegCommandLog} />

              <Dialog.Root open={settingsVisible} onOpenChange={toggleSettings}>
                <Dialog.Portal>
                  <Dialog.Overlay className="lb-overlay" />
                  <Dialog.Content className="lb-settings">
                    <div className="lb-settings-header">
                      <Dialog.Title>{t('Settings')}</Dialog.Title>
                      <Dialog.Description className="lb-settings-desc">{t('Hover mouse over buttons in the main interface to see which function they have')}</Dialog.Description>
                    </div>

                    <Suspense fallback={null}>
                      <LazySettings
                        onTunerRequested={onTunerRequested}
                        onKeyboardShortcutsDialogRequested={toggleKeyboardShortcuts}
                        askForCleanupChoices={askForCleanupChoices}
                        toggleStoreProjectInWorkingDir={toggleStoreProjectInWorkingDir}
                        showAdvancedSettings={showAdvancedSettings}
                        setShowAdvancedSettings={setShowAdvancedSettings}
                        renderOutFmt={renderOutFmt}
                        renderExportMode={<ExportModeButton selectedSegments={segmentsOrInverse.selected} style={{ maxWidth: 160, flexGrow: 0 }} />}
                      />
                    </Suspense>
                    <Dialog.CloseButton />
                  </Dialog.Content>
                </Dialog.Portal>
              </Dialog.Root>

              {concatPaths.length > 0 && concatDialogOpen && (
                <Suspense fallback={null}>
                  <LazyConcatDialog isShown={concatPaths.length > 0 && concatDialogOpen} onHide={() => setConcatDialogOpen(false)} paths={concatPaths} mergedFileTemplate={mergedFileTemplateOrDefault} generateMergedFileNames={generateMergedFileNames} onConcat={userConcatFiles} setAlwaysConcatMultipleFiles={setAlwaysConcatMultipleFiles} alwaysConcatMultipleFiles={alwaysConcatMultipleFiles} fileFormat={fileFormat} setFileFormat={setFileFormat} detectedFileFormat={detectedFileFormat} setDetectedFileFormat={setDetectedFileFormat} onOutputFormatUserChange={onOutputFormatUserChange} />
                </Suspense>
              )}

              <RemuxDialog
                open={remuxRequest != null}
                files={remuxRequest?.paths ?? []}
                defaultFormat={remuxFormat ?? 'mp4'}
                defaultFileNameTemplate={remuxFileNameTemplate ?? '{name}-remux.{ext}'}
                onClose={() => setRemuxRequest(undefined)}
                onStart={(payload) => { executeRemux(payload).catch(() => undefined); }}
              />

              {keyboardShortcutsVisible && (
                <Suspense fallback={null}>
                  <LazyKeyboardShortcuts isShown={keyboardShortcutsVisible} onHide={() => setKeyboardShortcutsVisible(false)} keyBindings={keyBindings} setKeyBindings={setKeyBindings} currentCutSeg={currentCutSeg} resetKeyBindings={resetKeyBindings} getKeyboardAction={getKeyboardAction} />
                </Suspense>
              )}

              {/* This should probably be last, so that it's always on top */}
              <AnimatePresence>
                {working && !working.inline && <Working text={working.text} progress={progress} onAbortClick={abortWorking} />}
              </AnimatePresence>

              {filePickerOpen && (
              <FilePicker
                files={batchFiles}
                currentPath={activePath}
                onOpen={onBatchFileOpen}
                onClose={() => setFilePickerOpen(false)}
              />
              )}

              <GenericDialog dialog={genericDialog} onOpenChange={(open) => !open && closeGenericDialog()} />

              <ErrorDialog error={genericError} onOpenChange={(open) => !open && setGenericError(undefined)} />
            </div>

            <SwalContainer darkMode={darkMode} style={baseColorStyle} />
          </UserSettingsContext.Provider>
        </SegColorsContext.Provider>
      </AppContext.Provider>
    </MotionConfig>
  );
}

export default memo(App);

import i18n from 'i18next';
import { useCallback, useEffect, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { useTranslation } from 'react-i18next';
import invariant from 'tiny-invariant';

import type { FFprobeFormat, FFprobeStream } from '../../common/ffprobe.js';
import type { AvoidNegativeTs, PreserveMetadata } from '../../common/types.js';
import { UserFacingError } from '../../errors';
import type { CleanupChoicesType } from '../dialogs';
import { askForOutDir, showDiskFull, showMuxNotSupported, showOutputNotWritable } from '../dialogs';
import { isIphoneHevc, isProblematicAvc1 } from '../ffmpeg';
import { convertSegmentsToChaptersWithGaps, hasAnySegmentOverlap, sortSegments } from '../segments';
import { errorToast } from '../swal';
import type { AllFilesMeta, Chapter, CopyfileStreams, ParamsByFile, SegmentToExport, StateSegment } from '../types';
import { getOutDir, getOutPath, getStdioString, isAbortedError, isExecaError, isMuxNotSupported, isOutOfSpaceError, shootConfetti } from '../util';
import emitEvent from '../util/appEvents';
import { defaultCutFileTemplate } from '../util/outputNameTemplate';
import type { GeneratedOutFileNames } from '../util/outputNameTemplate';
import { dirname } from '../util/path';
import { isMatroska } from '../util/streams';
import { OutputNotWritableError } from './useFfmpegOperations';
import type { FfmpegOperations } from './useFfmpegOperations';
import type { SetWorking } from './useLoading';
import type { UseSegments } from './useSegments';

export default function useExportController({
  filePath,
  numStreamsToCopy,
  haveInvalidSegs,
  workingRef,
  setWorking,
  segmentsToChaptersOnly,
  cutFileTemplateOrDefault,
  generateCutFileNames,
  cutMultiple,
  customOutDir,
  recentCustomOutDirs,
  currentVaultDir,
  setCustomOutDir,
  fileFormat,
  fileDuration,
  isRotationSet,
  effectiveRotation,
  copyFileStreams,
  allFilesMeta,
  keyframeCut,
  segmentsToExport,
  shortestFlag,
  ffmpegExperimental,
  preserveMetadata,
  preserveMetadataOnMerge,
  preserveMovData,
  preserveChapters,
  movFastStart,
  avoidNegativeTs,
  exportParamsByFile,
  detectedFps,
  willMerge,
  enableOverwriteOutput,
  exportConfirmEnabled,
  mainFileFormat,
  mainStreams,
  exportExtraStreams,
  areWeCutting,
  simpleMode,
  prefersReducedMotion,
  cleanupChoices,
  hideAllNotifications,
  segmentsSelected,
  cutMergedFileTemplateOrDefault,
  segmentsToChapters,
  invertCutSegments,
  generateCutMergedFileNames,
  concatCutSegments,
  autoDeleteMergedSegments,
  tryDeleteFiles,
  nonCopiedExtraStreams,
  extractStreams,
  askForCleanupChoices,
  cleanupFiles,
  showOsNotification,
  openCutFinishedDialog,
  handleExportFailed,
  setStreamsSelectorShown,
  setExportConfirmOpen,
  setExportDialogMode,
  exportConfirmOpen,
  setProgress,
  setExportCount,
  setCurrentFileExportCount,
  cutSegments,
  selectOnlySegment,
  setCurrentSegIndex,
}: {
  filePath: string | undefined,
  numStreamsToCopy: number,
  haveInvalidSegs: boolean,
  workingRef: { current: boolean },
  setWorking: SetWorking,
  segmentsToChaptersOnly: boolean,
  cutFileTemplateOrDefault: string,
  generateCutFileNames: (template: string, outDirOverride?: string) => Promise<GeneratedOutFileNames>,
  cutMultiple: FfmpegOperations['cutMultiple'],
  customOutDir: string | undefined,
  recentCustomOutDirs: string[],
  currentVaultDir: string | undefined,
  setCustomOutDir: (dir: string | undefined) => void,
  fileFormat: string | undefined,
  fileDuration: number | undefined,
  isRotationSet: boolean,
  effectiveRotation: number | undefined,
  copyFileStreams: CopyfileStreams,
  allFilesMeta: AllFilesMeta,
  keyframeCut: boolean,
  segmentsToExport: SegmentToExport[],
  shortestFlag: boolean,
  ffmpegExperimental: boolean,
  preserveMetadata: PreserveMetadata,
  preserveMetadataOnMerge: boolean,
  preserveMovData: boolean,
  preserveChapters: boolean,
  movFastStart: boolean,
  avoidNegativeTs: AvoidNegativeTs,
  exportParamsByFile: ParamsByFile,
  detectedFps: number | undefined,
  willMerge: boolean,
  enableOverwriteOutput: boolean,
  exportConfirmEnabled: boolean,
  mainFileFormat: FFprobeFormat | undefined,
  mainStreams: FFprobeStream[],
  exportExtraStreams: boolean,
  areWeCutting: boolean,
  simpleMode: boolean,
  prefersReducedMotion: boolean,
  cleanupChoices: CleanupChoicesType,
  hideAllNotifications: boolean,
  segmentsSelected: SegmentToExport[],
  cutMergedFileTemplateOrDefault: string,
  segmentsToChapters: boolean,
  invertCutSegments: boolean,
  generateCutMergedFileNames: (template: string, outDirOverride?: string) => Promise<GeneratedOutFileNames>,
  concatCutSegments: FfmpegOperations['concatCutSegments'],
  autoDeleteMergedSegments: boolean,
  tryDeleteFiles: FfmpegOperations['tryDeleteFiles'],
  nonCopiedExtraStreams: FFprobeStream[],
  extractStreams: FfmpegOperations['extractStreams'],
  askForCleanupChoices: () => Promise<CleanupChoicesType | undefined>,
  cleanupFiles: (choices: CleanupChoicesType) => Promise<void>,
  showOsNotification: (text: string) => void,
  openCutFinishedDialog: (params: { filePath: string, warnings: string[], notices: string[] }) => void,
  handleExportFailed: (err: unknown) => void,
  setStreamsSelectorShown: Dispatch<SetStateAction<boolean>>,
  setExportConfirmOpen: Dispatch<SetStateAction<boolean>>,
  setExportDialogMode: Dispatch<SetStateAction<'export' | 'settings'>>,
  exportConfirmOpen: boolean,
  setProgress: Dispatch<SetStateAction<number | undefined>>,
  setExportCount: Dispatch<SetStateAction<number>>,
  setCurrentFileExportCount: Dispatch<SetStateAction<number>>,
  cutSegments: StateSegment[],
  selectOnlySegment: UseSegments['selectOnlySegment'],
  setCurrentSegIndex: Dispatch<SetStateAction<number>>,
}) {
  const { t } = useTranslation();
  const [quickExportPending, setQuickExportPending] = useState(false);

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
        const sortedSegments = sortSegments(segmentsSelected);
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
  }, [filePath, numStreamsToCopy, haveInvalidSegs, workingRef, setWorking, segmentsToChaptersOnly, cutFileTemplateOrDefault, generateCutFileNames, cutMultiple, customOutDir, recentCustomOutDirs, currentVaultDir, setCustomOutDir, fileFormat, fileDuration, isRotationSet, effectiveRotation, copyFileStreams, allFilesMeta, keyframeCut, segmentsToExport, shortestFlag, ffmpegExperimental, preserveMetadata, preserveMetadataOnMerge, preserveMovData, preserveChapters, movFastStart, avoidNegativeTs, exportParamsByFile, detectedFps, willMerge, enableOverwriteOutput, exportConfirmEnabled, mainFileFormat, mainStreams, exportExtraStreams, areWeCutting, simpleMode, prefersReducedMotion, cleanupChoices, hideAllNotifications, segmentsSelected, t, cutMergedFileTemplateOrDefault, segmentsToChapters, invertCutSegments, generateCutMergedFileNames, concatCutSegments, autoDeleteMergedSegments, tryDeleteFiles, nonCopiedExtraStreams, extractStreams, askForCleanupChoices, cleanupFiles, showOsNotification, openCutFinishedDialog, handleExportFailed, setStreamsSelectorShown, setExportConfirmOpen, setProgress, setExportCount, setCurrentFileExportCount]);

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
  }, [filePath, exportConfirmEnabled, exportConfirmOpen, onExportConfirm, setExportDialogMode, setExportConfirmOpen, setStreamsSelectorShown]);

  // 第 52 轮：右栏「详细设置」只保存设置（确认关闭），顶栏导出仍保留导出按钮。
  const openExportDetails = useCallback(() => {
    if (!filePath) return;
    setExportDialogMode('settings');
    setExportConfirmOpen(true);
    setStreamsSelectorShown(false);
  }, [filePath, setExportDialogMode, setExportConfirmOpen, setStreamsSelectorShown]);

  return { onExportConfirm, quickExportSegment, onExportPress, openExportDetails };
}

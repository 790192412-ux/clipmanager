import i18n from 'i18next';
import sum from 'lodash/sum';
import { useCallback } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { useTranslation } from 'react-i18next';
import invariant from 'tiny-invariant';

import type { FFprobeStream } from '../../common/ffprobe';
import { DirectoryAccessDeclinedError, UserFacingError } from '../../errors';
import { isSameOrInsidePath } from '../custom/vaultFs';
import { showDiskFull, showMuxNotSupported, showOutputNotWritable } from '../dialogs';
import { errorToast } from '../swal';
import { createChaptersFromSegments } from '../ffmpeg';
import {
  checkFileSizes,
  getOutDir,
  getOutPath,
  getStdioString,
  isAbortedError,
  isExecaError,
  isMuxNotSupported,
  isOutOfSpaceError,
  makeSourceFileAccessError,
  readFileSize,
  readFileSizes,
} from '../util';
import type { GeneratedOutFileNames } from '../util/outputNameTemplate';
import { parse as parsePath } from '../util/path';
import type { EnsureWritableOutDir } from './useDirectoryAccess';
import { maybeMkDeepOutDir, OutputNotWritableError } from './useFfmpegOperations';
import type { FfmpegOperations } from './useFfmpegOperations';
import type { SetWorking } from './useLoading';

export default function useConcatController({
  selectedMediaBatchFiles,
  setConcatPaths,
  setConcatDialogOpen,
  workingRef,
  ensureWritableOutDir,
  customOutDir,
  setWorking,
  segmentsToChapters,
  concatFiles,
  ffmpegExperimental,
  preserveMovData,
  movFastStart,
  preserveMetadataOnMerge,
  closeBatch,
  enableOverwriteOutput,
  hideAllNotifications,
  showOsNotification,
  openConcatFinishedDialog,
  handleConcatFailed,
  currentVaultDir,
  setProgress,
  setSelectedBatchFiles,
}: {
  selectedMediaBatchFiles: string[],
  setConcatPaths: Dispatch<SetStateAction<string[]>>,
  setConcatDialogOpen: Dispatch<SetStateAction<boolean>>,
  workingRef: { current: boolean },
  ensureWritableOutDir: EnsureWritableOutDir,
  customOutDir: string | undefined,
  setWorking: SetWorking,
  segmentsToChapters: boolean,
  concatFiles: FfmpegOperations['concatFiles'],
  ffmpegExperimental: boolean,
  preserveMovData: boolean,
  movFastStart: boolean,
  preserveMetadataOnMerge: boolean,
  closeBatch: () => void | Promise<void>,
  enableOverwriteOutput: boolean,
  hideAllNotifications: boolean,
  showOsNotification: (text: string) => void,
  openConcatFinishedDialog: (params: { filePath: string, notices: string[], warnings: string[] }) => void,
  handleConcatFailed: (err: unknown, reportState: object) => void,
  currentVaultDir: string | undefined,
  setProgress: Dispatch<SetStateAction<number | undefined>>,
  setSelectedBatchFiles: Dispatch<SetStateAction<string[]>>,
}) {
  const { t } = useTranslation();

  const concatBatch = useCallback(() => {
    const paths = selectedMediaBatchFiles;
    if (paths.length < 2) return;

    setConcatPaths(paths);
    setConcatDialogOpen(true);
  }, [selectedMediaBatchFiles, setConcatPaths, setConcatDialogOpen]);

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
  }, [workingRef, ensureWritableOutDir, customOutDir, setWorking, segmentsToChapters, concatFiles, ffmpegExperimental, preserveMovData, movFastStart, preserveMetadataOnMerge, closeBatch, enableOverwriteOutput, hideAllNotifications, t, showOsNotification, openConcatFinishedDialog, handleConcatFailed, currentVaultDir, setConcatDialogOpen, setProgress, setSelectedBatchFiles]);

  return { concatBatch, userConcatFiles };
}

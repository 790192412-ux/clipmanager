import i18n from 'i18next';
import { useCallback } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { useTranslation } from 'react-i18next';
import invariant from 'tiny-invariant';

import { isImagePath } from '../custom/vault';
import type { OpenFileResponse } from '../dialogs';
import { askForFileOpenAction, showOpenDialog } from '../dialogs';
import { errorToast } from '../swal';
import type { BatchFile, EdlFileType, OpenTabMode } from '../types';
import { getImportProjectType, readDirRecursively, readVideoTs } from '../util';
import { basename } from '../util/path';
import type { WithErrorHandling } from './useErrorHandling';
import type { SetWorking } from './useLoading';

const { lstat } = window.require('node:fs/promises');

export default function useFileOpenActions({
  withErrorHandling,
  lastOpenedPathRef,
  alwaysConcatMultipleFiles,
  setConcatPaths,
  setConcatDialogOpen,
  setBatchFiles,
  setSelectedBatchFiles,
  setStreamsSelectorShown,
  openImageFile,
  workingRef,
  setWorking,
  isFileOpened,
  batchFiles,
  enableAskForFileOpenAction,
  checkFileOpened,
  loadEdlFile,
  userOpenSingleFile,
  addStreamSourceFile,
  filePath,
}: {
  withErrorHandling: WithErrorHandling,
  lastOpenedPathRef: { current: string | undefined },
  alwaysConcatMultipleFiles: boolean,
  setConcatPaths: Dispatch<SetStateAction<string[]>>,
  setConcatDialogOpen: Dispatch<SetStateAction<boolean>>,
  setBatchFiles: Dispatch<SetStateAction<BatchFile[]>>,
  setSelectedBatchFiles: Dispatch<SetStateAction<string[]>>,
  setStreamsSelectorShown: Dispatch<SetStateAction<boolean>>,
  openImageFile: (path: string, tabMode?: OpenTabMode) => void,
  workingRef: { current: boolean },
  setWorking: SetWorking,
  isFileOpened: boolean,
  batchFiles: BatchFile[],
  enableAskForFileOpenAction: boolean,
  checkFileOpened: () => boolean,
  loadEdlFile: (params: { path: string, type: EdlFileType, append?: boolean }) => Promise<void>,
  userOpenSingleFile: (params: { path: string, isProject?: boolean, tabMode?: OpenTabMode }) => Promise<boolean>,
  addStreamSourceFile: (path: string) => Promise<void>,
  filePath: string | undefined,
}) {
  const { t } = useTranslation();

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
  }, [setBatchFiles, setSelectedBatchFiles]);

  const userOpenFiles = useCallback(async (newFilePathsIn?: string[]) => {
    await withErrorHandling(async () => {
      let newFilePaths = newFilePathsIn;
      if (!newFilePaths || newFilePaths.length === 0) return;

      console.log('userOpenFiles');
      console.log(newFilePaths.join('\n'));

      // eslint-disable-next-line no-param-reassign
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
  }, [withErrorHandling, lastOpenedPathRef, alwaysConcatMultipleFiles, setConcatPaths, setConcatDialogOpen, openImageFile, setStreamsSelectorShown, batchLoadPaths, workingRef, setWorking, isFileOpened, batchFiles.length, enableAskForFileOpenAction, checkFileOpened, loadEdlFile, userOpenSingleFile, addStreamSourceFile, filePath]);

  const openFilesDialog = useCallback(async () => {
    // On Windows and Linux an open dialog can not be both a file selector and a directory selector, so if you set `properties` to `['openFile', 'openDirectory']` on these platforms, a directory selector will be shown. #1995
    const { canceled, filePaths } = await showOpenDialog({ properties: ['openFile', 'multiSelections'], defaultPath: lastOpenedPathRef.current!, title: t('Open file') });
    if (canceled) return;
    userOpenFiles(filePaths);
  }, [t, userOpenFiles, lastOpenedPathRef]);

  return { batchLoadPaths, userOpenFiles, openFilesDialog };
}

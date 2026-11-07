import i18n from 'i18next';
import { useCallback } from 'react';

import { deleteFiles } from '../dialogs';
import type { CleanupChoicesType } from '../dialogs';
import type { UseSegments } from './useSegments';
import type { WithErrorHandling } from './useErrorHandling';
import type { SetWorking } from './useLoading';

export default function useCleanupFiles({
  previewFilePath,
  filePath,
  projectFileSavePath,
  batchListRemoveFile,
  resetState,
  clearSegments,
  setWorking,
  withErrorHandling,
  openCleanupFilesDialog,
  cleanupChoices,
  setCleanupChoices,
  isFileOpened,
  workingRef,
}: {
  previewFilePath: string | undefined,
  filePath: string | undefined,
  projectFileSavePath: string | undefined,
  batchListRemoveFile: (path: string | undefined) => void,
  resetState: () => void,
  clearSegments: UseSegments['clearSegments'],
  setWorking: SetWorking,
  withErrorHandling: WithErrorHandling,
  openCleanupFilesDialog: (choices: CleanupChoicesType) => Promise<CleanupChoicesType | undefined>,
  cleanupChoices: CleanupChoicesType,
  setCleanupChoices: (choices: CleanupChoicesType) => void,
  isFileOpened: boolean,
  workingRef: { current: boolean },
}) {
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

  return { cleanupFiles, askForCleanupChoices, cleanupFilesDialog };
}

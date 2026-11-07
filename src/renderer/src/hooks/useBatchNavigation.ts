import i18n from 'i18next';
import { useCallback } from 'react';
import type { Dispatch, SetStateAction } from 'react';

import type { SessionTab } from '../custom/TabStrip';
import { isImagePath } from '../custom/vault';
import type { BatchFile, OpenTabMode } from '../types';
import { basename } from '../util/path';
import type { WithErrorHandling } from './useErrorHandling';
import type { SetWorking } from './useLoading';

export default function useBatchNavigation({
  imagePath,
  setImagePath,
  pause,
  playingRef,
  setSessionTabs,
  userOpenSingleFile,
  workingRef,
  filePath,
  setWorking,
  withErrorHandling,
  batchFiles,
  selectedBatchFiles,
  setSelectedBatchFiles,
}: {
  imagePath: string | undefined,
  setImagePath: Dispatch<SetStateAction<string | undefined>>,
  pause: () => void,
  playingRef: { current: boolean },
  setSessionTabs: Dispatch<SetStateAction<SessionTab[]>>,
  userOpenSingleFile: (params: { path: string, isProject?: boolean, tabMode?: OpenTabMode }) => Promise<boolean>,
  workingRef: { current: boolean },
  filePath: string | undefined,
  setWorking: SetWorking,
  withErrorHandling: WithErrorHandling,
  batchFiles: BatchFile[],
  selectedBatchFiles: string[],
  setSelectedBatchFiles: Dispatch<SetStateAction<string[]>>,
}) {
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
  }, [imagePath, pause, playingRef, setSessionTabs, setImagePath]);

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
  }, [workingRef, filePath, openImageFile, setWorking, withErrorHandling, userOpenSingleFile, setImagePath]);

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
  }, [batchFiles, batchOpenSingleFile, selectedBatchFiles, setSelectedBatchFiles]);

  const batchOpenSelectedFile = useCallback(() => {
    const [firstSelectedBatchFile] = selectedBatchFiles;
    if (firstSelectedBatchFile == null) return;
    batchOpenSingleFile(firstSelectedBatchFile);
  }, [batchOpenSingleFile, selectedBatchFiles]);

  const onBatchFileOpen = useCallback((path: string, newTab: boolean) => {
    batchOpenSingleFile(path, newTab ? 'new' : 'replace');
  }, [batchOpenSingleFile]);

  return { openImageFile, batchOpenSingleFile, batchFileJump, batchOpenSelectedFile, onBatchFileOpen };
}

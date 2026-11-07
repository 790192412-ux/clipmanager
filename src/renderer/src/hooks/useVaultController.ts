import i18n from 'i18next';
import { useCallback, useEffect, useRef } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { useTranslation } from 'react-i18next';

import type { ImageInfo } from '../custom/ImageViewer';
import type { SessionTab } from '../custom/TabStrip';
import { listVaultEntries } from '../custom/vault';
import { getEntryInfo, isSameOrInsidePath, remapEntryPath, trashEntry } from '../custom/vaultFs';
import type { VaultMutation } from '../custom/vaultFs';
import { showOpenDialog } from '../dialogs';
import type { BatchFile } from '../types';
import { basename } from '../util/path';
import sendRendererMark from '../util/rendererMark';
import type { ConfirmDialog } from '../components/GenericDialog';
import type { WithErrorHandling } from './useErrorHandling';
import type { SetWorking } from './useLoading';
import type { UseSegments } from './useSegments';
import type { StartupSession } from './useSessionPersistence';

const LARGE_TRASH_SIZE = 2 * 1024 ** 3;

function formatSize(bytes: number) {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}

export default function useVaultController({
  currentVaultDir,
  setCurrentVaultDir,
  setVaultFolders,
  setVaultTruncated,
  setBatchFiles,
  setSelectedBatchFiles,
  filePath,
  setFilePath,
  imagePath,
  setImagePath,
  setImageInfo,
  setImageSize,
  setSessionTabs,
  setRecentDirs,
  startupSession,
  lastOpenedPathRef,
  withErrorHandling,
  confirmDialog,
  clearSegments,
  resetState,
  setWorking,
}: {
  currentVaultDir: string | undefined,
  setCurrentVaultDir: Dispatch<SetStateAction<string | undefined>>,
  setVaultFolders: Dispatch<SetStateAction<string[]>>,
  setVaultTruncated: Dispatch<SetStateAction<boolean>>,
  setBatchFiles: Dispatch<SetStateAction<BatchFile[]>>,
  setSelectedBatchFiles: Dispatch<SetStateAction<string[]>>,
  filePath: string | undefined,
  setFilePath: Dispatch<SetStateAction<string | undefined>>,
  imagePath: string | undefined,
  setImagePath: Dispatch<SetStateAction<string | undefined>>,
  setImageInfo: Dispatch<SetStateAction<ImageInfo | undefined>>,
  setImageSize: Dispatch<SetStateAction<number | undefined>>,
  setSessionTabs: Dispatch<SetStateAction<SessionTab[]>>,
  setRecentDirs: Dispatch<SetStateAction<string[]>>,
  startupSession: StartupSession | undefined,
  lastOpenedPathRef: { current: string | undefined },
  withErrorHandling: WithErrorHandling,
  confirmDialog: ConfirmDialog,
  clearSegments: UseSegments['clearSegments'],
  resetState: () => void,
  setWorking: SetWorking,
}) {
  const { t } = useTranslation();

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
      // eslint-disable-next-line no-param-reassign
      lastOpenedPathRef.current = dir;
    }, i18n.t('Failed to open folder'));
  }, [withErrorHandling, setVaultFolders, setVaultTruncated, setBatchFiles, setSelectedBatchFiles, setCurrentVaultDir, lastOpenedPathRef]);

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
  }, [currentVaultDir, withErrorHandling, setVaultFolders, setVaultTruncated, setBatchFiles, setSelectedBatchFiles]);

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
  }, [currentVaultDir, filePath, imagePath, refreshVaultEntries, setSelectedBatchFiles, setSessionTabs, setFilePath, setImagePath, setCurrentVaultDir, setRecentDirs]);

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
  }, [clearSegments, confirmDialog, filePath, imagePath, refreshVaultEntries, resetState, setWorking, t, withErrorHandling, setFilePath, setImagePath, setImageInfo, setImageSize, setSessionTabs, setSelectedBatchFiles]);

  // 「打开文件夹」也走同一条路：选完目录只看列表，不自动加载任何文件
  const openDirDialog = useCallback(async () => {
    const { canceled, filePaths } = await showOpenDialog({ properties: ['openDirectory'], defaultPath: lastOpenedPathRef.current!, title: t('Open folder') });
    if (canceled || filePaths.length === 0) return;
    await switchVault(filePaths[0]!);
  }, [t, switchVault, lastOpenedPathRef]);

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

  return {
    switchVault,
    refreshVaultEntries,
    refreshCurrentVault,
    handleVaultMutation,
    handleTrashEntries,
    openDirDialog,
  };
}

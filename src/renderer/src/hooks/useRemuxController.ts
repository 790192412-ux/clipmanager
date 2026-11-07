import i18n from 'i18next';
import { useCallback, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { useTranslation } from 'react-i18next';

import { DirectoryAccessDeclinedError } from '../../errors';
import type { RemuxStartPayload } from '../custom/RemuxDialog';
import { isImagePath, listVaultEntries } from '../custom/vault';
import { createUniqueFolder } from '../custom/vaultFs';
import mainApi from '../mainApi.js';
import getSwal from '../swal';
import { basename, dirname, join as pathJoin, parse as parsePath } from '../util/path';
import type { EnsureWritableOutDir } from './useDirectoryAccess';
import type { WithErrorHandling } from './useErrorHandling';
import type { FfmpegOperations } from './useFfmpegOperations';
import type { SetWorking } from './useLoading';

const { mkdir } = window.require('node:fs/promises');

function getRemuxFileName(template: string | undefined, inputPath: string, ext: string) {
  const { name } = parsePath(inputPath);
  const effectiveTemplate = template == null || template.trim() === '' ? '{name}-remux.{ext}' : template;
  let fileName = effectiveTemplate.replaceAll('{name}', name).replaceAll('{ext}', ext);
  if (!fileName.toLowerCase().endsWith(`.${ext}`)) fileName += `.${ext}`;
  return fileName;
}

export default function useRemuxController({
  filePath,
  customOutDir,
  enableOverwriteOutput,
  ensureWritableOutDir,
  remuxFile,
  setProgress,
  setWorking,
  withErrorHandling,
}: {
  filePath: string | undefined,
  customOutDir: string | undefined,
  enableOverwriteOutput: boolean,
  ensureWritableOutDir: EnsureWritableOutDir,
  remuxFile: FfmpegOperations['remuxFile'],
  setProgress: Dispatch<SetStateAction<number | undefined>>,
  setWorking: SetWorking,
  withErrorHandling: WithErrorHandling,
}) {
  const { t } = useTranslation();
  const [remuxRequest, setRemuxRequest] = useState<{ paths: string[], rootDir?: string }>();

  const openRemuxFiles = useCallback((paths: string[]) => {
    const mediaPaths = paths.filter((path) => !isImagePath(path));
    if (mediaPaths.length === 0) return;
    setRemuxRequest({ paths: mediaPaths });
  }, [setRemuxRequest]);

  const openRemuxFolder = useCallback(async (folderPath: string) => {
    await withErrorHandling(async () => {
      const { files } = await listVaultEntries(folderPath);
      if (files.length === 0) {
        getSwal().toast.fire({ title: t('No files found in folder'), timer: 3000, showConfirmButton: false });
        return;
      }
      setRemuxRequest({ paths: files, rootDir: folderPath });
    }, t('Failed to list folder'));
  }, [t, withErrorHandling, setRemuxRequest]);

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

  return {
    remuxRequest,
    setRemuxRequest,
    openRemuxFiles,
    openRemuxFolder,
    executeRemux,
    openRemuxCurrentFile,
  };
}

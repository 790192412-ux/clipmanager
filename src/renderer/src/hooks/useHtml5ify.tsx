import type { ChangeEventHandler } from 'react';
import { useState, useCallback } from 'react';
import i18n from 'i18next';
import { useTranslation } from 'react-i18next';

import type { Html5ifyMode } from '../../../common/types';
import { DirectoryAccessDeclinedError } from '../../errors';
import { isExecaError, isOutOfSpaceError } from '../util';
import { askForOutDir, showDiskFull } from '../dialogs';
import getSwal from '../swal';
import Checkbox from '../components/Checkbox';
import type { SetWorking } from './useLoading';
import type { WithErrorHandling } from './useErrorHandling';
import type { FfmpegOperations } from './useFfmpegOperations';
import type { ShowGenericDialog } from '../components/GenericDialog';
import { useGenericDialogContext } from '../components/GenericDialog';
import * as Dialog from '../components/Dialog';
import { ButtonRow } from '../components/Dialog';
import { DialogButton } from '../components/Button';
import { isImagePath, listVaultEntries } from '../custom/vault';
import { createUniqueFolder, isSameOrInsidePath } from '../custom/vaultFs';
import { basename, dirname, join } from '../util/path';

const { mkdir, rm } = window.require('node:fs/promises');

const batchConvertOptions: Html5ifyMode[] = ['fast-audio-remux', 'fast-audio', 'fast', 'slow', 'slow-audio', 'slowest'];


export default function useHtml5ify({ filePath, hasVideo, hasAudio, workingRef, setWorking, ensureWritableOutDir, customOutDir, selectedBatchFiles, enableAutoHtml5ify, setProgress, html5ify, withErrorHandling, showGenericDialog }: {
  filePath: string | undefined,
  hasVideo: boolean,
  hasAudio: boolean,
  workingRef: React.MutableRefObject<boolean>,
  setWorking: SetWorking,
  ensureWritableOutDir: (options: { inputPath: string, outDir: string | undefined }) => Promise<string | undefined>,
  customOutDir: string | undefined,
  selectedBatchFiles: string[],
  enableAutoHtml5ify: boolean,
  setProgress: (progress: number | undefined) => void,
  html5ify: FfmpegOperations['html5ify'],
  html5ifyDummy: FfmpegOperations['html5ifyDummy'],
  withErrorHandling: WithErrorHandling,
  showGenericDialog: ShowGenericDialog,
}) {
  const [previewFilePath, setPreviewFilePath] = useState<string>();
  const [usingDummyVideo, setUsingDummyVideo] = useState(false);
  const [rememberConvertToSupportedFormat, setRememberConvertToSupportedFormat] = useState<Html5ifyMode>();

  const html5ifyAndLoad = useCallback(async (cod: string | undefined, fp: string, speed: Html5ifyMode, hv: boolean, ha: boolean) => {
    try {
      setProgress(0);
      const path = await html5ify({ customOutDir: cod, filePath: fp, speed, hasAudio: ha, hasVideo: hv, onProgress: setProgress });
      if (!path) return;

      setPreviewFilePath(path);
      setUsingDummyVideo(speed === 'fastest');
    } finally {
      setProgress(undefined);
    }
  }, [html5ify, setProgress]);

  const askForHtml5ifySpeed = useCallback(async ({ allowedOptions, showRemember, initialOption, fileCount }: {
    allowedOptions: Html5ifyMode[],
    showRemember?: boolean | undefined,
    initialOption?: Html5ifyMode | undefined,
    fileCount?: number | undefined,
  }) => {
    const availOptions: Record<Html5ifyMode, string> = {
      fastest: i18n.t('Fastest: FFmpeg-assisted playback'),
      fast: i18n.t('Fast: Full quality remux (no audio), likely to fail'),
      'fast-audio-remux': i18n.t('Fast: Full quality remux, likely to fail'),
      'fast-audio': i18n.t('Fast: Remux video, encode audio (fails if unsupported video codec)'),
      slow: i18n.t('Slow: Low quality encode (no audio)'),
      'slow-audio': i18n.t('Slow: Low quality encode'),
      slowest: i18n.t('Slowest: High quality encode'),
    };
    const inputOptions: Partial<Record<Html5ifyMode, string>> = {};
    allowedOptions.forEach((allowedOption) => {
      inputOptions[allowedOption] = availOptions[allowedOption];
    });

    const response = await new Promise<{ selectedOption: Html5ifyMode, rememberChoice: boolean } | undefined>((resolve) => {
      function AskForHtml5ifySpeed() {
        const { onOpenChange } = useGenericDialogContext();
        const { t } = useTranslation();

        const [option, setOption] = useState(initialOption != null && inputOptions[initialOption] ? initialOption : Object.keys(inputOptions)[0]! as Html5ifyMode);
        const [remember, setRemember] = useState(!!initialOption);

        const onOptionChange = useCallback<ChangeEventHandler<HTMLInputElement>>((e) => setOption(e.currentTarget.value as Html5ifyMode), []);

        const onRememberChange = useCallback((checked: boolean) => setRemember(checked), []);

        const handleConfirmClick = useCallback(() => {
          resolve({ selectedOption: option, rememberChoice: remember });
          onOpenChange(false);
        }, [onOpenChange, option, remember]);

        return (
          <Dialog.Content aria-describedby={undefined} style={{ width: '80vw' }}>
            <Dialog.Title>
              {i18n.t('Convert to supported format')}{fileCount != null ? ` (${fileCount})` : ''}
            </Dialog.Title>

            <Dialog.Description>
              {i18n.t('These options will let you convert files to a format that is supported by the player. You can try different options and see which works with your file. Note that the conversion is for preview only. When you run an export, the output will still be lossless with full quality')}
            </Dialog.Description>

            {Object.entries(inputOptions).map(([value, label]) => {
              const id = `html5ify-${value}`;
              return (
                <div key={value}>
                  <input
                    id={id}
                    type="radio"
                    name="html5ify-speed"
                    value={value}
                    checked={option === value}
                    onChange={onOptionChange}
                  />
                  {/* eslint-disable-next-line jsx-a11y/label-has-associated-control */}
                  <label htmlFor={id} style={{ marginLeft: '.5em' }}>{label}</label>
                </div>
              );
            })}

            {showRemember && <Checkbox checked={remember} onCheckedChange={onRememberChange} label={t('Use this for all files until ClipManager is restarted?')} style={{ marginTop: '.5em' }} />}

            <ButtonRow>
              <Dialog.Close asChild>
                <DialogButton>{t('Cancel')}</DialogButton>
              </Dialog.Close>

              <DialogButton onClick={handleConfirmClick} primary>{t('OK')}</DialogButton>
            </ButtonRow>
          </Dialog.Content>
        );
      }

      showGenericDialog({
        render: () => <AskForHtml5ifySpeed />,
        onClose: () => resolve(undefined),
      });
    });

    if (response == null) {
      return undefined;
    }

    return response;
  }, [showGenericDialog]);

  const userHtml5ifyCurrentFile = useCallback(async ({ ignoreRememberedValue }: { ignoreRememberedValue?: boolean } = {}) => {
    if (!filePath) return;

    let selectedOption = rememberConvertToSupportedFormat;
    if (selectedOption == null || ignoreRememberedValue) {
      let allowedOptions: Html5ifyMode[] = [];
      if (hasAudio && hasVideo) allowedOptions = ['fastest', 'fast-audio-remux', 'fast-audio', 'fast', 'slow', 'slow-audio', 'slowest'];
      else if (hasAudio) allowedOptions = ['fast-audio-remux', 'slow-audio', 'slowest'];
      else if (hasVideo) allowedOptions = ['fastest', 'fast', 'slow', 'slowest'];

      const userResponse = await askForHtml5ifySpeed({ allowedOptions, showRemember: true, initialOption: selectedOption });
      console.log('Choice', userResponse);
      if (userResponse == null) return;
      ({ selectedOption } = userResponse);

      const { rememberChoice } = userResponse;

      setRememberConvertToSupportedFormat(rememberChoice ? selectedOption : undefined);
    }

    if (workingRef.current) return;
    try {
      setWorking({ text: i18n.t('Converting to supported format') });
      await withErrorHandling(async () => {
        await html5ifyAndLoad(customOutDir, filePath, selectedOption, hasVideo, hasAudio);
      }, i18n.t('Failed to convert file. Try a different conversion'));
    } finally {
      setWorking(undefined);
    }
  }, [filePath, rememberConvertToSupportedFormat, workingRef, hasAudio, hasVideo, askForHtml5ifySpeed, setWorking, withErrorHandling, html5ifyAndLoad, customOutDir]);

  const convertFormatBatch = useCallback(async (paths?: string[]) => {
    const filePaths = (paths != null && paths.length > 0 ? paths : selectedBatchFiles).filter((path) => !isImagePath(path));
    if (filePaths.length === 0) return;

    const response = await askForHtml5ifySpeed({
      allowedOptions: batchConvertOptions,
      fileCount: filePaths.length,
    });
    if (response == null) return;
    const { selectedOption: speed } = response;

    if (workingRef.current) return;

    setWorking({ text: `${i18n.t('Batch converting to supported format')} 1/${filePaths.length}`, inline: true });
    setProgress(0);

    const failedFiles: string[] = [];
    let i = 0;
    const setTotalProgress = (fileProgress = 0) => setProgress((i + fileProgress) / filePaths.length);

    try {
      await withErrorHandling(async () => {
        for (const path of filePaths) {
          setWorking({ text: `${i18n.t('Batch converting to supported format')} ${i + 1}/${filePaths.length}: ${basename(path)}`, inline: true });
          try {
            const newCustomOutDir = await ensureWritableOutDir({ inputPath: path, outDir: customOutDir });

            await html5ify({ customOutDir: newCustomOutDir, filePath: path, speed, hasAudio: true, hasVideo: true, onProgress: setTotalProgress });
          } catch (err2) {
            if (err2 instanceof DirectoryAccessDeclinedError) return;

            if (isExecaError(err2) && isOutOfSpaceError(err2)) {
              // 磁盘满了：后续文件只会生成 0 字节产物，直接中止整批
              await showDiskFull();
              return;
            }

            console.error('Failed to html5ify', path, err2);
            failedFiles.push(path);
          }

          i += 1;
          setTotalProgress();
        }

        if (failedFiles.length > 0) getSwal().toast.fire({ title: `${i18n.t('Failed to convert files:')} ${failedFiles.join(' ')}`, timer: undefined, showConfirmButton: true });
      }, i18n.t('Failed to batch convert to supported format'));
    } finally {
      setWorking(undefined);
      setProgress(undefined);
    }
  }, [askForHtml5ifySpeed, customOutDir, ensureWritableOutDir, html5ify, selectedBatchFiles, setProgress, setWorking, withErrorHandling, workingRef]);

  // 第 38 轮：文件夹转换 —— 在导出目录下建同名文件夹，保留原子目录结构
  const convertFolderFormat = useCallback(async (folderPath: string) => {
    const { files } = await listVaultEntries(folderPath);
    if (files.length === 0) {
      getSwal().toast.fire({ title: i18n.t('No files found in folder'), timer: 3000, showConfirmButton: false });
      return;
    }

    const response = await askForHtml5ifySpeed({ allowedOptions: batchConvertOptions, fileCount: files.length });
    if (response == null) return;
    const { selectedOption: speed } = response;

    if (workingRef.current) return;

    let outBase = customOutDir;
    if (outBase == null) {
      outBase = await askForOutDir(dirname(folderPath));
      if (outBase == null) return;
    }

    setWorking({ text: i18n.t('Batch converting to supported format'), inline: true });
    setProgress(0);

    const targetBase = outBase;
    if (targetBase == null) return;
    const failedFiles: string[] = [];
    let i = 0;
    let total = 0;

    try {
      await withErrorHandling(async () => {
        const targetRoot = await createUniqueFolder(targetBase, basename(folderPath));
        // 如果目标目录在源目录内部，排除目标目录里的旧转换产物，避免重复转换
        const filePaths = files.filter((path) => !isSameOrInsidePath(targetRoot, path));
        total = filePaths.length;

        if (total === 0) {
          await rm(targetRoot, { recursive: true, force: true });
          getSwal().toast.fire({ title: i18n.t('No files found in folder'), timer: 3000, showConfirmButton: false });
          return;
        }

        const setTotalProgress = (fileProgress = 0) => setProgress((i + fileProgress) / total);

        for (const path of filePaths) {
          setWorking({ text: `${i18n.t('Batch converting to supported format')} ${i + 1}/${total}: ${basename(path)}`, inline: true });
          try {
            const relativePath = path.slice(folderPath.length).replace(/^[\\/]+/u, '');
            const relativeDir = dirname(relativePath);
            const targetDir = relativeDir === '.' ? targetRoot : join(targetRoot, relativeDir);
            if (targetDir !== targetRoot) await mkdir(targetDir, { recursive: true });

            const newCustomOutDir = await ensureWritableOutDir({ inputPath: path, outDir: targetDir });

            await html5ify({ customOutDir: newCustomOutDir, filePath: path, speed, hasAudio: true, hasVideo: true, onProgress: setTotalProgress });
          } catch (err2) {
            if (err2 instanceof DirectoryAccessDeclinedError) return;

            if (isExecaError(err2) && isOutOfSpaceError(err2)) {
              await showDiskFull();
              return;
            }

            console.error('Failed to html5ify', path, err2);
            failedFiles.push(path);
          }

          i += 1;
          setTotalProgress();
        }

        if (failedFiles.length > 0) getSwal().toast.fire({ title: `${i18n.t('Failed to convert files:')} ${failedFiles.join(' ')}`, timer: undefined, showConfirmButton: true });
      }, i18n.t('Failed to batch convert to supported format'));
    } finally {
      setWorking(undefined);
      setProgress(undefined);
      window.dispatchEvent(new Event('lc:refresh-vault'));
    }
  }, [askForHtml5ifySpeed, customOutDir, ensureWritableOutDir, html5ify, setProgress, setWorking, withErrorHandling, workingRef]);

  const getConvertToSupportedFormat = useCallback((fallback: Html5ifyMode) => rememberConvertToSupportedFormat || fallback, [rememberConvertToSupportedFormat]);

  const html5ifyAndLoadWithPreferences = useCallback(async (cod: string | undefined, fp: string, speed: Html5ifyMode, hv: boolean, ha: boolean) => {
    if (!enableAutoHtml5ify) return;
    setWorking({ text: i18n.t('Converting to supported format') });
    await html5ifyAndLoad(cod, fp, getConvertToSupportedFormat(speed), hv, ha);
  }, [enableAutoHtml5ify, setWorking, html5ifyAndLoad, getConvertToSupportedFormat]);

  return { previewFilePath, setPreviewFilePath, usingDummyVideo, setUsingDummyVideo, userHtml5ifyCurrentFile, convertFormatBatch, convertFolderFormat, html5ifyAndLoadWithPreferences };
}

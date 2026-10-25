import { useCallback } from 'react';
import i18n from 'i18next';
import invariant from 'tiny-invariant';

import { getOutDir, getFileDir, checkDirWriteAccess } from '../util';
import { errorToast } from '../swal';
import { DirectoryAccessDeclinedError } from '../../errors';
import mainApi from '../mainApi';


const { lstat } = window.require('node:fs/promises');


export default function useDirectoryAccess({ setCustomOutDir }: { setCustomOutDir: (a: string | undefined) => void }) {
  const ensureAccessToSourceDir = useCallback(async (inputPath: string) => {
    const inputFileDir = getFileDir(inputPath);
    invariant(inputFileDir != null);

    if (!(await checkDirWriteAccess(inputFileDir))) {
      errorToast(i18n.t('You have no write access to the directory of this file'));
      throw new DirectoryAccessDeclinedError();
    }
  }, []);

  const ensureWritableOutDir = useCallback(async ({ inputPath, outDir }: { inputPath?: string | undefined, outDir: string | undefined }) => {
    // we might need to change the output directory if the user chooses to give us a different one.
    let newCustomOutDir = outDir;

    if (newCustomOutDir) {
      // Reset if working directory doesn't exist anymore
      const customOutDirExists = (await mainApi.pathExists(newCustomOutDir)) && (await lstat(newCustomOutDir)).isDirectory();
      if (!customOutDirExists) {
        setCustomOutDir(undefined);
        newCustomOutDir = undefined;
      }
    }

    // if we don't (no longer) have a working dir, and not an main file path, then there's nothing we can do, just return the dir
    if (!newCustomOutDir && !inputPath) return newCustomOutDir;

    const effectiveOutDirPath = getOutDir(newCustomOutDir, inputPath);
    const hasDirWriteAccess = effectiveOutDirPath != null && await checkDirWriteAccess(effectiveOutDirPath);
    if (!hasDirWriteAccess) {
      errorToast(i18n.t('You have no write access to the directory of this file, please select a custom working dir'));
      setCustomOutDir(undefined);
      throw new DirectoryAccessDeclinedError();
    }

    return newCustomOutDir;
  }, [setCustomOutDir]);

  return {
    ensureAccessToSourceDir,
    ensureWritableOutDir,
  };
}

export type EnsureWritableOutDir = ReturnType<typeof useDirectoryAccess>['ensureWritableOutDir'];

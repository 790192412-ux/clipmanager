import i18n from 'i18next';
import fromPairs from 'lodash/fromPairs';
import { useCallback } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { SweetAlertOptions } from 'sweetalert2';

import type { FFprobeChapter } from '../../common/ffprobe.js';
import type { EnableImportChapters } from '../../common/types.js';
import { DirectoryAccessDeclinedError } from '../../errors';
import type { SessionTab } from '../custom/TabStrip';
import { askForImportChapters } from '../dialogs';
import {
  getDefaultOutFormat, getStreamFps, getTimecodeFromStreams,
  mapRecommendedDefaultFormat, readFileFfprobeMeta, tryMapChaptersToEdl,
} from '../ffmpeg';
import type { FileFfprobeMeta } from '../ffmpeg';
import mainApi from '../mainApi.js';
import getSwal, { errorToast } from '../swal';
import type { EdlFileType, FileStats, OpenTabMode } from '../types';
import { isDurationValid } from '../segments';
import {
  findExistingHtml5FriendlyFile, getPathReadAccessError, havePermissionToReadFile,
  readFileStats,
} from '../util';
import { basename } from '../util/path';
import {
  doesPlayerSupportHevcPlayback, getAudioStreams, getRealVideoStreams,
  isAudioDefinitelyNotSupported, shouldCopyStreamByDefault, willPlayerProperlyHandleVideo,
} from '../util/streams';
import type { EnsureWritableOutDir } from './useDirectoryAccess';
import type useFileFormatState from './useFileFormatState';
import type useHtml5ify from './useHtml5ify';
import type { SetWorking } from './useLoading';
import type { UseSegments } from './useSegments';
import type useStreamsMeta from './useStreamsMeta';

const hevcPlaybackSupportedPromise = doesPlayerSupportHevcPlayback();
// eslint-disable-next-line unicorn/prefer-top-level-await
hevcPlaybackSupportedPromise.catch((err) => console.error(err));

export default function useMediaLoader({
  storeProjectInWorkingDir,
  setWorking,
  loadEdlFile,
  getEdlFilePath,
  getLegacyEdlFilePath,
  enableImportChapters,
  ensureAccessToSourceDir,
  loadCutSegments,
  clearSegColorCounter,
  autoLoadTimecode,
  enableNativeHevc,
  ensureWritableOutDir,
  customOutDir,
  resetState,
  setCopyStreamIdsForPath,
  setDetectedFileFormat,
  outFormatLocked,
  setUsingDummyVideo,
  setPreviewFilePath,
  html5ifyAndLoadWithPreferences,
  setFileFormat,
  showNotification,
  showPreviewFileLoadedMessage,
  showNotNativelySupportedMessage,
  filePath,
  setSessionTabs,
  setStartTimeOffset,
  setDetectedFps,
  setMainFileMeta,
  setFilePath,
}: {
  storeProjectInWorkingDir: boolean,
  setWorking: SetWorking,
  loadEdlFile: (params: { path: string, type: EdlFileType, append?: boolean }) => Promise<void>,
  getEdlFilePath: (fp?: string, cod?: string) => string | undefined,
  getLegacyEdlFilePath: (fp?: string, cod?: string) => string | undefined,
  enableImportChapters: EnableImportChapters,
  ensureAccessToSourceDir: (inputPath: string) => Promise<void>,
  loadCutSegments: UseSegments['loadCutSegments'],
  clearSegColorCounter: UseSegments['clearSegColorCounter'],
  autoLoadTimecode: boolean,
  enableNativeHevc: boolean,
  ensureWritableOutDir: EnsureWritableOutDir,
  customOutDir: string | undefined,
  resetState: () => void,
  setCopyStreamIdsForPath: ReturnType<typeof useStreamsMeta>['setCopyStreamIdsForPath'],
  setDetectedFileFormat: ReturnType<typeof useFileFormatState>['setDetectedFileFormat'],
  outFormatLocked: string | undefined,
  setUsingDummyVideo: ReturnType<typeof useHtml5ify>['setUsingDummyVideo'],
  setPreviewFilePath: ReturnType<typeof useHtml5ify>['setPreviewFilePath'],
  html5ifyAndLoadWithPreferences: ReturnType<typeof useHtml5ify>['html5ifyAndLoadWithPreferences'],
  setFileFormat: ReturnType<typeof useFileFormatState>['setFileFormat'],
  showNotification: (opts: SweetAlertOptions) => void,
  showPreviewFileLoadedMessage: (fileName: string) => void,
  showNotNativelySupportedMessage: () => void,
  filePath: string | undefined,
  setSessionTabs: Dispatch<SetStateAction<SessionTab[]>>,
  setStartTimeOffset: Dispatch<SetStateAction<number>>,
  setDetectedFps: Dispatch<SetStateAction<number | undefined>>,
  setMainFileMeta: Dispatch<SetStateAction<{ ffprobeMeta: FileFfprobeMeta, stats: FileStats } | undefined>>,
  setFilePath: Dispatch<SetStateAction<string | undefined>>,
}) {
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
  }, [storeProjectInWorkingDir, setWorking, loadEdlFile, getEdlFilePath, getLegacyEdlFilePath, enableImportChapters, ensureAccessToSourceDir, loadCutSegments, autoLoadTimecode, enableNativeHevc, ensureWritableOutDir, customOutDir, resetState, clearSegColorCounter, setCopyStreamIdsForPath, setDetectedFileFormat, outFormatLocked, setUsingDummyVideo, setPreviewFilePath, html5ifyAndLoadWithPreferences, setFileFormat, showNotification, showPreviewFileLoadedMessage, showNotNativelySupportedMessage, filePath, setSessionTabs, setStartTimeOffset, setDetectedFps, setMainFileMeta, setFilePath]);

  return { loadMedia };
}

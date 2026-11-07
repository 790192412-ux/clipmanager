import i18n from 'i18next';
import { useCallback } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { useTranslation } from 'react-i18next';
import type { SweetAlertOptions } from 'sweetalert2';
import invariant from 'tiny-invariant';

import type { CaptureFormat } from '../../common/types.js';
import type { FFprobeStream } from '../../common/ffprobe.js';
import type { useDialog } from '../components/GenericDialog';
import { askExtractFramesAsImages } from '../dialogs/extractFrames';
import getSwal from '../swal';
import type { SegmentBase, StateSegment } from '../types';
import { shootConfetti } from '../util';
import type StreamsSelector from '../StreamsSelector';
import type { WithErrorHandling } from './useErrorHandling';
import type useFrameCapture from './useFrameCapture';
import type { SetWorking } from './useLoading';

export default function useSnapshotActions({
  filePath,
  workingRef,
  setWorking,
  withErrorHandling,
  getRelevantTime,
  videoRef,
  usingPreviewFile,
  captureFrameMethod,
  captureFrameFromFfmpeg,
  customOutDir,
  captureFormat,
  captureFrameQuality,
  captureFrameFromTag,
  simpleMode,
  prefersReducedMotion,
  hideAllNotifications,
  openExportFinishedDialog,
  captureFrameToClipboard,
  detectedFps,
  getFrameCount,
  captureFramesRange,
  captureFrameFileNameFormat,
  showOsNotification,
  outputDir,
  handleError,
  setProgress,
  currentCutSeg,
  selectedSegments,
  addStreamSourceFile,
  updateStreamParams,
  showNotification,
}: {
  filePath: string | undefined,
  workingRef: { current: boolean },
  setWorking: SetWorking,
  withErrorHandling: WithErrorHandling,
  getRelevantTime: () => number,
  videoRef: { current: HTMLVideoElement | null },
  usingPreviewFile: boolean,
  captureFrameMethod: 'videotag' | 'ffmpeg',
  captureFrameFromFfmpeg: ReturnType<typeof useFrameCapture>['captureFrameFromFfmpeg'],
  customOutDir: string | undefined,
  captureFormat: CaptureFormat,
  captureFrameQuality: number,
  captureFrameFromTag: ReturnType<typeof useFrameCapture>['captureFrameFromTag'],
  simpleMode: boolean,
  prefersReducedMotion: boolean,
  hideAllNotifications: boolean,
  openExportFinishedDialog: ReturnType<typeof useDialog>['openExportFinishedDialog'],
  captureFrameToClipboard: ReturnType<typeof useFrameCapture>['captureFrameToClipboard'],
  detectedFps: number | undefined,
  getFrameCount: (seconds: number) => number | undefined,
  captureFramesRange: ReturnType<typeof useFrameCapture>['captureFramesRange'],
  captureFrameFileNameFormat: 'timestamp' | 'index',
  showOsNotification: (text: string) => void,
  outputDir: string | undefined,
  handleError: (params: { title?: string, err?: unknown }) => void,
  setProgress: Dispatch<SetStateAction<number | undefined>>,
  currentCutSeg: SegmentBase | undefined,
  selectedSegments: StateSegment[],
  addStreamSourceFile: (path: string) => Promise<{ streams: FFprobeStream[] } | undefined>,
  updateStreamParams: Parameters<typeof StreamsSelector>[0]['updateStreamParams'],
  showNotification: (opts: SweetAlertOptions) => void,
}) {
  const { t } = useTranslation();

  const captureSnapshot = useCallback(async () => {
    if (!filePath || workingRef.current) return;
    try {
      setWorking({ text: i18n.t('Exporting') });

      await withErrorHandling(async () => {
        const currentTime = getRelevantTime();
        const video = videoRef.current;
        invariant(video != null);
        const usingFfmpeg = usingPreviewFile || captureFrameMethod === 'ffmpeg';
        const outPath = usingFfmpeg
          ? await captureFrameFromFfmpeg({ customOutDir, filePath, time: currentTime, captureFormat, quality: captureFrameQuality })
          : await captureFrameFromTag({ customOutDir, filePath, time: currentTime, captureFormat, quality: captureFrameQuality, video });

        if (simpleMode && !prefersReducedMotion) shootConfetti();
        if (!hideAllNotifications) openExportFinishedDialog({ filePath: outPath, children: <div style={{ wordWrap: 'break-word' }}>{i18n.t('Screenshot captured to:')} {outPath}</div> });
      }, i18n.t('Failed to capture frame'));
    } finally {
      setWorking(undefined);
    }
  }, [filePath, workingRef, setWorking, withErrorHandling, getRelevantTime, videoRef, usingPreviewFile, captureFrameMethod, captureFrameFromFfmpeg, customOutDir, captureFormat, captureFrameQuality, captureFrameFromTag, simpleMode, prefersReducedMotion, hideAllNotifications, openExportFinishedDialog]);

  const captureSnapshotToClipboard = useCallback(async () => {
    if (!filePath || workingRef.current) return;
    try {
      setWorking({ text: i18n.t('Exporting') });

      await withErrorHandling(async () => {
        const currentTime = getRelevantTime();
        await captureFrameToClipboard({ filePath, time: currentTime, quality: captureFrameQuality });

        if (simpleMode && !prefersReducedMotion) shootConfetti();
        if (!hideAllNotifications) getSwal().toast.fire({ icon: 'info', title: t('Screenshot captured clipboard') });
      }, i18n.t('Failed to capture frame'));
    } finally {
      setWorking(undefined);
    }
  }, [captureFrameQuality, captureFrameToClipboard, filePath, getRelevantTime, hideAllNotifications, prefersReducedMotion, setWorking, simpleMode, t, withErrorHandling, workingRef]);

  const extractSegmentsFramesAsImages = useCallback(async (segments: SegmentBase[]) => {
    if (!filePath || detectedFps == null || workingRef.current || segments.length === 0) return;
    const segmentsNumFrames = segments.reduce((acc, { start, end }) => acc + (end == null ? 1 : (getFrameCount(end - start) ?? 0)), 0);
    // If all segments are markers, we shall export every marker as a file and therefore we don't have to ask user
    const areAllSegmentsMarkers = segments.every((seg) => seg.end == null);
    const captureFramesResponse = areAllSegmentsMarkers
      ? { filter: undefined, estimatedMaxNumFiles: segmentsNumFrames }
      : await askExtractFramesAsImages({ segmentsNumFrames, plural: segments.length > 1, fps: detectedFps });

    if (captureFramesResponse == null) return;

    try {
      setWorking({ text: i18n.t('Extracting frames') });
      console.log('Extracting frames as images', { captureFramesResponse });

      setProgress(0);

      let lastOutPath: string | undefined;

      const segmentProgresses: Record<number, number> = {};
      const handleSegmentProgress = (segIndex: number, segmentProgress: number) => {
        segmentProgresses[segIndex] = segmentProgress;
        const totalProgress = segments.reduce((acc, _ignored, index) => acc + (segmentProgresses[index] ?? 0), 0);
        setProgress(totalProgress / segments.length);
      };

      // eslint-disable-next-line no-restricted-syntax
      for (const [index, segment] of segments.entries()) {
        const { start, end } = segment;
        invariant(filePath != null);
        // eslint-disable-next-line no-await-in-loop
        lastOutPath = await captureFramesRange({ customOutDir, filePath, fps: detectedFps, fromTime: start, toTime: end, estimatedMaxNumFiles: captureFramesResponse.estimatedMaxNumFiles, captureFormat, quality: captureFrameQuality, filter: captureFramesResponse.filter, outputTimestamps: captureFrameFileNameFormat === 'timestamp', onProgress: (segmentProgress) => handleSegmentProgress(index, segmentProgress) });
      }
      if (!hideAllNotifications && lastOutPath != null) {
        showOsNotification(i18n.t('Frames have been extracted'));
        openExportFinishedDialog({ filePath: lastOutPath, children: <div style={{ wordWrap: 'break-word' }}>{i18n.t('Frames extracted to: {{path}}', { path: outputDir })}</div> });
      }
    } catch (err) {
      showOsNotification(i18n.t('Failed to extract frames'));
      handleError({ err, title: i18n.t('Failed to extract frames') });
    } finally {
      setWorking(undefined);
      setProgress(undefined);
    }
  }, [filePath, detectedFps, workingRef, getFrameCount, setWorking, hideAllNotifications, captureFramesRange, customOutDir, captureFormat, captureFrameQuality, captureFrameFileNameFormat, showOsNotification, openExportFinishedDialog, outputDir, handleError, setProgress]);

  const extractCurrentSegmentFramesAsImages = useCallback(() => {
    if (currentCutSeg != null) extractSegmentsFramesAsImages([currentCutSeg]);
  }, [currentCutSeg, extractSegmentsFramesAsImages]);

  const extractSelectedSegmentsFramesAsImages = useCallback(() => extractSegmentsFramesAsImages(selectedSegments), [extractSegmentsFramesAsImages, selectedSegments]);

  const captureSnapshotAsCoverArt = useCallback(async () => {
    if (!filePath) return;
    await withErrorHandling(async () => {
      const currentTime = getRelevantTime();
      const path = await captureFrameFromFfmpeg({ customOutDir, filePath, time: currentTime, captureFormat, quality: captureFrameQuality });
      const fileMeta = await addStreamSourceFile(path);
      if (!fileMeta) return;
      const firstIndex = fileMeta.streams[0]!.index;
      // eslint-disable-next-line no-param-reassign
      updateStreamParams(path, firstIndex, (params) => { params.disposition = 'attached_pic'; });
      showNotification({ text: i18n.t('Current frame has been set as cover art') });
    }, i18n.t('Failed to capture frame'));
  }, [addStreamSourceFile, captureFormat, captureFrameFromFfmpeg, captureFrameQuality, customOutDir, filePath, getRelevantTime, showNotification, updateStreamParams, withErrorHandling]);

  return {
    captureSnapshot,
    captureSnapshotToClipboard,
    extractSegmentsFramesAsImages,
    extractCurrentSegmentFramesAsImages,
    extractSelectedSegmentsFramesAsImages,
    captureSnapshotAsCoverArt,
  };
}

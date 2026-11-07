import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import sortBy from 'lodash/sortBy';
import useDebounceOld from 'react-use/lib/useDebounce'; // Want to phase out this
import { useTranslation } from 'react-i18next';

import type { Frame } from '../ffmpeg';
import { readFramesAroundTime, findNearestKeyFrameTime as ffmpegFindNearestKeyFrameTime, readFrames } from '../ffmpeg';
import type { FFprobeStream } from '../../../common/ffprobe';
import { getFrameCountRaw } from '../edlFormats';
import type { HandleError } from '../contexts';


const toObj = (map: Frame[]) => Object.fromEntries(map.map((frame) => [frame.time, frame]));

function useKeyframes({ keyframesEnabled, filePath, commandedTime, videoStream, detectedFps, ffmpegExtractWindow, maxKeyframes, currentCutSegOrWholeTimeline, setWorking, setMaxKeyframes, handleError }: {
  keyframesEnabled: boolean,
  filePath: string | undefined,
  commandedTime: number,
  videoStream: FFprobeStream | undefined,
  detectedFps: number | undefined,
  ffmpegExtractWindow: number,
  maxKeyframes: number,
  currentCutSegOrWholeTimeline: { start: number, end: number },
  setWorking: (w: { text: string, abortController?: AbortController } | undefined) => void,
  setMaxKeyframes: (max: number) => void,
  handleError: HandleError,
}) {
  const { t } = useTranslation();

  const readingKeyframesPromise = useRef<Promise<unknown>>(undefined);
  const readRangesRef = useRef<{ from: number, to: number }[]>([]);
  const [neighbouringKeyFramesMap, setNeighbouringKeyFrames] = useState<Record<string, Frame>>({});

  const neighbouringKeyFrames = useMemo(() => Object.values(neighbouringKeyFramesMap), [neighbouringKeyFramesMap]);

  const addReadRange = useCallback((time: number) => {
    const range = {
      from: Math.max(time - ffmpegExtractWindow / 2, 0),
      to: time + ffmpegExtractWindow / 2,
    };
    const sorted = [...readRangesRef.current, range].sort((a, b) => a.from - b.from);
    const merged: { from: number, to: number }[] = [];
    for (const item of sorted) {
      const last = merged.at(-1);
      if (last != null && item.from <= last.to) {
        last.to = Math.max(last.to, item.to);
      } else {
        merged.push({ ...item });
      }
    }
    readRangesRef.current = merged;
  }, [ffmpegExtractWindow]);

  const hasKeyframeRangeAround = useCallback((time: number) => (
    readRangesRef.current.some(({ from, to }) => time >= from && time <= to)
  ), []);

  const keyframeByNumber = useMemo(() => {
    const map: Record<number, Frame> = {};
    if (detectedFps != null) {
      neighbouringKeyFrames.forEach((frame) => {
        map[getFrameCountRaw(detectedFps, frame.time)!] = frame;
      });
    }
    return map;
  }, [detectedFps, neighbouringKeyFrames]);

  const findNearestKeyFrameTime = useCallback(({ time, direction }: { time: number, direction: number }) => ffmpegFindNearestKeyFrameTime({ frames: neighbouringKeyFrames, time, direction }), [neighbouringKeyFrames]);

  const readKeyframesAround = useCallback(async (time: number) => {
    if (!filePath || !videoStream) return [];
    const frames = await readFramesAroundTime({ filePath, aroundTime: time, streamIndex: videoStream.index, window: ffmpegExtractWindow });
    addReadRange(time);
    const newKeyFrames = frames.filter((frame) => frame.keyframe);
    setNeighbouringKeyFrames((existingKeyFramesMap) => {
      let existingFrames = Object.values(existingKeyFramesMap);
      if (existingFrames.length >= maxKeyframes) {
        existingFrames = sortBy(existingFrames, 'createdAt').slice(newKeyFrames.length);
      }
      return {
        ...toObj(existingFrames),
        ...toObj(newKeyFrames),
      };
    });
    return newKeyFrames;
  }, [addReadRange, ffmpegExtractWindow, filePath, maxKeyframes, videoStream]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNeighbouringKeyFrames({});
    readRangesRef.current = [];
  }, [filePath, videoStream]);

  useDebounceOld(() => {
    let aborted = false;

    (async () => {
      // See getIntervalAroundTime
      // We still want to calculate keyframes even if not shouldShowKeyframes because maybe we want to be able to step to the closest keyframe
      const shouldRun = keyframesEnabled && filePath != null && videoStream && commandedTime != null && !readingKeyframesPromise.current;
      if (!shouldRun) return;

      try {
        const promise = readFramesAroundTime({ filePath, aroundTime: commandedTime, streamIndex: videoStream.index, window: ffmpegExtractWindow });
        readingKeyframesPromise.current = promise;
        const newFrames = await promise;
        if (aborted) return;
        addReadRange(commandedTime);
        const newKeyFrames = newFrames.filter((frame) => frame.keyframe);
        // console.log(newFrames);
        setNeighbouringKeyFrames((existingKeyFramesMap) => {
          let existingFrames = Object.values(existingKeyFramesMap);
          if (existingFrames.length >= maxKeyframes) {
            existingFrames = sortBy(existingFrames, 'createdAt').slice(newKeyFrames.length);
          }
          return {
            ...toObj(existingFrames),
            ...toObj(newKeyFrames),
          };
        });
      } catch (err) {
        console.error('Failed to read keyframes', err);
      } finally {
        readingKeyframesPromise.current = undefined;
      }
    })();

    return () => {
      aborted = true;
    };
    // NOTE: you have to manually pass dependencies here, eslint doesn't recognize it
  }, 500, [keyframesEnabled, filePath, commandedTime, videoStream, ffmpegExtractWindow, maxKeyframes, addReadRange]);

  const readAllKeyframes = useCallback(async () => {
    const { start, end } = currentCutSegOrWholeTimeline;

    if (!filePath || !videoStream) return;
    try {
      setWorking({ text: t('Reading all keyframes') });
      const newFrames = await readFrames({ filePath, from: start, to: end, streamIndex: videoStream.index });
      const newKeyFrames = newFrames.filter((frame) => frame.keyframe);
      setNeighbouringKeyFrames(toObj(newKeyFrames));
      readRangesRef.current = [{ from: start, to: end }];
      setMaxKeyframes(newKeyFrames.length);
    } catch (err) {
      handleError({ err });
    } finally {
      setWorking(undefined);
    }
  }, [currentCutSegOrWholeTimeline, filePath, handleError, setMaxKeyframes, setWorking, t, videoStream]);


  return {
    neighbouringKeyFrames, findNearestKeyFrameTime, keyframeByNumber, readAllKeyframes, readKeyframesAround, hasKeyframeRangeAround,
  };
}

export type FindNearestKeyframeTime = ReturnType<typeof useKeyframes>['findNearestKeyFrameTime'];

export default useKeyframes;

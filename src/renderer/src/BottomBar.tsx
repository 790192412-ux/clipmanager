import type { CSSProperties, ClipboardEvent, FormEvent, KeyboardEvent } from 'react';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import invariant from 'tiny-invariant';
import { ChevronLeftIcon, ChevronRightIcon, PauseIcon, PlayIcon } from './custom/lucide-icons';
// import useTraceUpdate from 'use-trace-update';

import { primaryColor, darkModeTransition, dangerColor } from './colors';
import SetCutpointButton from './components/SetCutpointButton';

import { errorToast } from './swal';
import { UserFacingError } from '../errors';
import { useSegColors } from './contexts';
import { isExactTimecodeMatch } from './util/duration';
import useUserSettings from './hooks/useUserSettings';
import useActionTitle from './hooks/useActionTitle';
import { checkAppPath } from './dialogs';
import type { FormatTimecode, ParseTimecode, StateSegment } from './types';
import mainApi from './mainApi';


// eslint-disable-next-line react/display-name
const CutTimeInput = memo(({ disabled, darkMode, cutTime, setCutTime, startTimeOffset, seekAbs, currentCutSeg, isStart, formatTimecode, parseTimecode }: {
  disabled: boolean,
  darkMode: boolean,
  cutTime: number | undefined,
  setCutTime: (type: 'start' | 'end', v: number | undefined) => void,
  startTimeOffset: number,
  seekAbs: (a: number) => void,
  currentCutSeg: StateSegment | undefined,
  isStart?: boolean,
  formatTimecode: FormatTimecode,
  parseTimecode: ParseTimecode,
}) => {
  const { t } = useTranslation();
  const { getSegColor } = useSegColors();
  const { timecodeFormat } = useUserSettings();

  const [cutTimeManual, setCutTimeManual] = useState<string>();
  const [error, setError] = useState<boolean>(false);
  const skipCommitOnBlurRef = useRef(false);

  // Clear manual overrides if upstream cut time has changed
  useEffect(() => {
    // todo
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCutTimeManual(undefined);
    setError(false);
  }, [currentCutSeg?.segId, currentCutSeg?.start, currentCutSeg?.end]);

  const isCutTimeManualSet = cutTimeManual !== undefined;

  const border = useMemo(() => {
    const segColor = getSegColor(currentCutSeg);
    return `.1em solid ${darkMode ? segColor.desaturate(0.4).lightness(50).string() : segColor.desaturate(0.2).lightness(60).string()}`;
  }, [currentCutSeg, darkMode, getSegColor]);

  const setTime = useCallback((timeWithOffset: number | undefined, seek: boolean) => {
    // Note: If we get an error from setCutTime, remain in the editing state (cutTimeManual)
    // https://github.com/mifi/lossless-cut/issues/988

    if (timeWithOffset == null) { // clear time
      invariant(!isStart);
      setCutTime('end', undefined);
    } else {
      const timeWithoutOffset = Math.max(timeWithOffset - startTimeOffset, 0);
      setCutTime(isStart ? 'start' : 'end', timeWithoutOffset);
      if (seek) seekAbs(timeWithoutOffset);
    }
    setCutTimeManual(undefined);
    setError(false);
  }, [isStart, seekAbs, setCutTime, startTimeOffset]);

  const isEmptyEndTime = useCallback((v: string | undefined) => !isStart && v?.trim() === '', [isStart]);

  const parseAndSetCutTime = useCallback((text: string, seek = true) => {
    if (isEmptyEndTime(text)) {
      setTime(undefined, seek); // clear time
      return true;
    }

    // Don't proceed if not a valid time value
    const timeWithOffset = parseTimecode(text);
    if (timeWithOffset === undefined || !Number.isFinite(timeWithOffset)) return false;

    setTime(timeWithOffset, seek);
    return true;
  }, [isEmptyEndTime, parseTimecode, setTime]);

  const handleSubmit = useCallback((e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    try {
      if (cutTimeManual != null && !parseAndSetCutTime(cutTimeManual)) return;

      // release focus, so that keyboard shortcuts work again https://github.com/mifi/lossless-cut/issues/2942
      skipCommitOnBlurRef.current = true; // already committed
      e.currentTarget.querySelector('input')?.blur();
    } catch (err) {
      console.warn('Cannot submit cut time', err);
      setError(true);
    }
  }, [cutTimeManual, parseAndSetCutTime]);

  const handleCutTimeInput = useCallback((text: string) => {
    try {
      // In frame count mode, every prefix of a number is also a valid frame number (typing 123 would commit 1, 12, 123), so wait for enter/blur
      if ((timecodeFormat !== 'frameCount' && isExactTimecodeMatch(text, parseTimecode, formatTimecode)) || isEmptyEndTime(text)) {
        parseAndSetCutTime(text);
        return;
      }
    } catch (err) {
      console.warn(err);
      setError(true);
    }

    // else or if error, just set manual value, to make sure it doesn't jump to end https://github.com/mifi/lossless-cut/issues/988#issuecomment-3475870072
    setCutTimeManual(text);
  }, [formatTimecode, isEmptyEndTime, parseAndSetCutTime, parseTimecode, timecodeFormat]);

  const handleInputKeyDown = useCallback((e: KeyboardEvent<HTMLInputElement>) => {
    // escape cancels the edit instead of committing it on blur
    if (e.key === 'Escape' && !e.nativeEvent.isComposing) {
      skipCommitOnBlurRef.current = true;
      e.currentTarget.blur();
    }
  }, []);

  const handleInputBlur = useCallback(() => {
    const skipCommit = skipCommitOnBlurRef.current;
    skipCommitOnBlurRef.current = false;
    if (!skipCommit) {
      // keep the text if the whole window lost focus (e.g. switching app to copy a timecode). Focus will be restored to the input
      if (!document.hasFocus()) return;

      // commit input when focus is lost (e.g. clicking elsewhere), so that it's not silently lost. Don't seek, because that would override where the user clicked
      if (cutTimeManual != null) {
        try {
          if (!parseAndSetCutTime(cutTimeManual, false)) {
            setError(true); // keep the text, so the user can see and fix it
            return;
          }
        } catch (err) {
          console.warn('Cannot set cut time on blur', err);
          if (err instanceof UserFacingError) errorToast(err.message);
          setError(true);
          return;
        }
      }
    }
    setCutTimeManual(undefined);
    setError(false);
  }, [cutTimeManual, parseAndSetCutTime]);

  const pasteCutTime = useCallback((text: string) => {
    try {
      setCutTimeManual(text);
      parseAndSetCutTime(text);
      setError(false);
    } catch (err) {
      console.warn(err);
      setError(true);
    }
  }, [parseAndSetCutTime]);

  const handleCutTimePaste = useCallback((e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    pasteCutTime(e.clipboardData.getData('Text'));
  }, [pasteCutTime]);

  const handleContextMenu = useCallback(async () => {
    const text = await mainApi.readClipboardText();
    if (text) pasteCutTime(text);
  }, [pasteCutTime]);

  const style = useMemo<CSSProperties>(() => ({
    border,
    borderRadius: 5,
    backgroundColor: 'var(--background-modifier-form-field)',
    transition: darkModeTransition,
    fontSize: 13,
    textAlign: 'center',
    padding: '1px 3px',
    marginTop: 0,
    marginBottom: 0,
    marginLeft: isStart ? 0 : 5,
    marginRight: isStart ? 5 : 0,
    boxSizing: 'border-box',
    fontFamily: 'monospace',
    letterSpacing: '-.05em',
    width: 94,
    outline: 'none',
    color: error ? dangerColor : (isCutTimeManualSet ? 'var(--text-normal)' : 'var(--text-muted)'),
  }), [border, error, isCutTimeManualSet, isStart]);

  function renderValue() {
    if (isCutTimeManualSet) return cutTimeManual;
    if (cutTime == null) return formatTimecode({ seconds: 0 }); // marker, see https://github.com/mifi/lossless-cut/issues/2590
    return formatTimecode({ seconds: cutTime + startTimeOffset });
  }

  return (
    <form onSubmit={handleSubmit}>
      <input
        disabled={disabled}
        style={style}
        type="text"
        title={isStart ? t('Manually input current segment\'s start time') : t('Manually input current segment\'s end time')}
        onChange={(e) => handleCutTimeInput(e.target.value)}
        onPaste={handleCutTimePaste}
        onBlur={handleInputBlur}
        onKeyDown={handleInputKeyDown}
        onContextMenu={handleContextMenu}
        value={renderValue()}
      />
    </form>
  );
});

function BottomBar({
  seekAbs, currentCutSeg, setCutStart, setCutEnd, startTimeOffset, setCutTime,
  playing, shortStep, togglePlay, isFileOpened,
  darkMode,
  formatTimecode, parseTimecode,
}: {
  seekAbs: (a: number) => void,
  currentCutSeg: StateSegment | undefined,
  setCutStart: () => void,
  setCutEnd: () => void,
  startTimeOffset: number,
  setCutTime: (type: 'start' | 'end', v: number | undefined) => void,
  playing: boolean,
  shortStep: (a: number) => void,
  togglePlay: () => void,
  isFileOpened: boolean,
  darkMode: boolean,
  formatTimecode: FormatTimecode,
  parseTimecode: ParseTimecode,
}) {
  const { t } = useTranslation();
  const { simpleMode } = useUserSettings();
  const actionTitle = useActionTitle();

  const playStyle = useMemo<CSSProperties>(() => ({
    paddingLeft: playing ? 0 : '.1em',
    color: 'white',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    width: 30,
    height: 30,
    borderRadius: '50%',
    boxSizing: 'border-box',
  }), [playing]);

  useEffect(() => {
    checkAppPath();
  }, []);

  const PlayPause = playing ? PauseIcon : PlayIcon;

  const currentCutSegOrDefault = useMemo(() => currentCutSeg ?? { segColorIndex: 0 }, [currentCutSeg]);

  return (
    <div className="no-user-select bottom-bar bottom-bar-main" style={{ display: 'flex', alignItems: 'center', opacity: isFileOpened ? 1 : 0.5, overflowX: 'auto', overflowY: 'hidden' }}>
      <div style={{ flexGrow: 1, flexShrink: 1, minWidth: 0 }} />

      <SetCutpointButton currentCutSeg={currentCutSegOrDefault} side="start" onClick={setCutStart} title={actionTitle(t('Start current segment at current time'), 'setCutStart')} style={{ marginRight: 5 }} />

      {!simpleMode && <CutTimeInput disabled={!isFileOpened} darkMode={darkMode} currentCutSeg={currentCutSeg} startTimeOffset={startTimeOffset} seekAbs={seekAbs} cutTime={currentCutSeg?.start} setCutTime={setCutTime} isStart formatTimecode={formatTimecode} parseTimecode={parseTimecode} />}

      {!simpleMode && (
        <ChevronLeftIcon
          style={{ flexShrink: 0, marginLeft: 6, marginRight: 2 }}
          size={28}
          role="button"
          title={actionTitle(t('One frame back'), 'seekPreviousFrame')}
          onClick={() => shortStep(-1)}
        />
      )}

      <div className="bottom-bar-play" title={actionTitle(t('Play/pause'), 'togglePlayResetSpeed')} role="button" onClick={() => togglePlay()} style={{ ...playStyle, margin: '0 4px', background: primaryColor }}>
        <PlayPause style={{ fontSize: '.9em' }} />
      </div>

      {!simpleMode && (
        <ChevronRightIcon
          style={{ flexShrink: 0, marginRight: 6, marginLeft: 2 }}
          size={28}
          role="button"
          title={actionTitle(t('One frame forward'), 'seekNextFrame')}
          onClick={() => shortStep(1)}
        />
      )}

      {!simpleMode && <CutTimeInput disabled={!isFileOpened} darkMode={darkMode} currentCutSeg={currentCutSeg} startTimeOffset={startTimeOffset} seekAbs={seekAbs} cutTime={currentCutSeg?.end} setCutTime={setCutTime} formatTimecode={formatTimecode} parseTimecode={parseTimecode} />}

      <SetCutpointButton currentCutSeg={currentCutSeg} side="end" onClick={setCutEnd} title={actionTitle(t('End current segment at current time'), 'setCutEnd')} style={{ marginLeft: 5 }} />

      <div style={{ flexGrow: 1, flexShrink: 1, minWidth: 0 }} />
    </div>
  );
}

export default memo(BottomBar);

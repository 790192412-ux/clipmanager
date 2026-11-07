import type { CSSProperties, MouseEvent as ReactMouseEvent } from 'react';
import { memo, useCallback, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ChevronLeftIcon, ChevronRightIcon, PauseIcon, PlayIcon, SkipBackIcon, SkipForwardIcon } from './custom/lucide-icons';

import { primaryColor } from './colors';
import useActionTitle from './hooks/useActionTitle';


function BottomBar({
  playing,
  shortStep,
  seekClosestKeyframe,
  togglePlay,
  isFileOpened,
}: {
  playing: boolean,
  shortStep: (direction: number) => void,
  seekClosestKeyframe: (direction: number) => void,
  togglePlay: () => void,
  isFileOpened: boolean,
}) {
  const { t } = useTranslation();
  const actionTitle = useActionTitle();
  const [tip, setTip] = useState<{ text: string, x: number, y: number }>();

  const showTip = useCallback((event: ReactMouseEvent<HTMLButtonElement>, text: string) => {
    const rect = event.currentTarget.getBoundingClientRect();
    setTip({ text, x: rect.left + rect.width / 2, y: rect.top - 8 });
  }, []);
  const hideTip = useCallback(() => setTip(undefined), []);

  const labels = useMemo(() => ({
    prevKeyframe: actionTitle(t('Seek previous keyframe'), 'seekBackwardsKeyframe'),
    prevFrame: actionTitle(t('One frame back'), 'seekPreviousFrame'),
    play: actionTitle(t('Play/pause'), 'togglePlayResetSpeed'),
    nextFrame: actionTitle(t('One frame forward'), 'seekNextFrame'),
    nextKeyframe: actionTitle(t('Seek next keyframe'), 'seekForwardsKeyframe'),
  }), [actionTitle, t]);

  const playStyle = useMemo<CSSProperties>(() => ({
    padding: 0,
    paddingLeft: playing ? 0 : '.1em',
    border: 0,
    color: 'white',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    width: 30,
    height: 30,
    borderRadius: '50%',
    boxSizing: 'border-box',
    cursor: 'pointer',
  }), [playing]);

  const PlayPause = playing ? PauseIcon : PlayIcon;

  return (
    <>
      <div className="no-user-select bottom-bar bottom-bar-main" style={{ display: 'flex', alignItems: 'center', opacity: isFileOpened ? 1 : 0.5, overflowX: 'auto', overflowY: 'hidden' }}>
        <div style={{ flexGrow: 1, flexShrink: 1, minWidth: 0 }} />

        <button
          type="button"
          className="bottom-bar-button"
          aria-label={labels.prevKeyframe}
          onMouseEnter={(e) => showTip(e, labels.prevKeyframe)}
          onMouseLeave={hideTip}
          onClick={() => { seekClosestKeyframe(-1).catch(() => undefined); }}
          style={{ margin: '0 4px' }}
        >
          <SkipBackIcon size={16} />
        </button>

        <button
          type="button"
          className="bottom-bar-button"
          aria-label={labels.prevFrame}
          onMouseEnter={(e) => showTip(e, labels.prevFrame)}
          onMouseLeave={hideTip}
          onClick={() => shortStep(-1)}
          style={{ margin: '0 2px' }}
        >
          <ChevronLeftIcon size={28} />
        </button>

        <button
          type="button"
          className="bottom-bar-play"
          aria-label={labels.play}
          onMouseEnter={(e) => showTip(e, labels.play)}
          onMouseLeave={hideTip}
          onClick={() => togglePlay()}
          style={{ ...playStyle, margin: '0 4px', background: primaryColor }}
        >
          <PlayPause style={{ fontSize: '.9em' }} />
        </button>

        <button
          type="button"
          className="bottom-bar-button"
          aria-label={labels.nextFrame}
          onMouseEnter={(e) => showTip(e, labels.nextFrame)}
          onMouseLeave={hideTip}
          onClick={() => shortStep(1)}
          style={{ margin: '0 2px' }}
        >
          <ChevronRightIcon size={28} />
        </button>

        <button
          type="button"
          className="bottom-bar-button"
          aria-label={labels.nextKeyframe}
          onMouseEnter={(e) => showTip(e, labels.nextKeyframe)}
          onMouseLeave={hideTip}
          onClick={() => { seekClosestKeyframe(1).catch(() => undefined); }}
          style={{ margin: '0 4px' }}
        >
          <SkipForwardIcon size={16} />
        </button>

        <div style={{ flexGrow: 1, flexShrink: 1, minWidth: 0 }} />
      </div>
      {tip != null && createPortal(
        <div className="bottom-bar-tooltip" style={{ left: tip.x, top: tip.y }}>{tip.text}</div>,
        document.body,
      )}
    </>
  );
}

export default memo(BottomBar);

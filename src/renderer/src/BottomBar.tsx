import type { CSSProperties } from 'react';
import { memo, useMemo } from 'react';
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

  const PlayPause = playing ? PauseIcon : PlayIcon;

  return (
    <div className="no-user-select bottom-bar bottom-bar-main" style={{ display: 'flex', alignItems: 'center', opacity: isFileOpened ? 1 : 0.5, overflowX: 'auto', overflowY: 'hidden' }}>
      <div style={{ flexGrow: 1, flexShrink: 1, minWidth: 0 }} />

      <SkipBackIcon
        size={16}
        role="button"
        title={actionTitle(t('Seek previous keyframe'), 'seekBackwardsKeyframe')}
        onClick={() => { seekClosestKeyframe(-1).catch(() => undefined); }}
        style={{ flexShrink: 0, margin: '0 4px' }}
      />

      <ChevronLeftIcon
        size={28}
        role="button"
        title={actionTitle(t('One frame back'), 'seekPreviousFrame')}
        onClick={() => shortStep(-1)}
        style={{ flexShrink: 0, margin: '0 2px' }}
      />

      <div className="bottom-bar-play" title={actionTitle(t('Play/pause'), 'togglePlayResetSpeed')} role="button" onClick={() => togglePlay()} style={{ ...playStyle, margin: '0 4px', background: primaryColor }}>
        <PlayPause style={{ fontSize: '.9em' }} />
      </div>

      <ChevronRightIcon
        size={28}
        role="button"
        title={actionTitle(t('One frame forward'), 'seekNextFrame')}
        onClick={() => shortStep(1)}
        style={{ flexShrink: 0, margin: '0 2px' }}
      />

      <SkipForwardIcon
        size={16}
        role="button"
        title={actionTitle(t('Seek next keyframe'), 'seekForwardsKeyframe')}
        onClick={() => { seekClosestKeyframe(1).catch(() => undefined); }}
        style={{ flexShrink: 0, margin: '0 4px' }}
      />

      <div style={{ flexGrow: 1, flexShrink: 1, minWidth: 0 }} />
    </div>
  );
}

export default memo(BottomBar);

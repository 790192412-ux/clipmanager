import type { ChangeEventHandler } from 'react';
import { memo, useState, useCallback, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Volume2Icon, VolumeXIcon } from '../custom/lucide-icons';

import useActionTitle from '../hooks/useActionTitle';


function VolumeControl({ playbackVolume, setPlaybackVolume, onToggleMutedClick }: {
  playbackVolume: number,
  setPlaybackVolume: (a: number) => void,
  onToggleMutedClick: () => void,
}) {
  const [volumeControlVisible, setVolumeControlVisible] = useState(false);
  const timeoutRef = useRef<number>(undefined);
  const { t } = useTranslation();
  const actionTitle = useActionTitle();

  useEffect(() => {
    const clear = () => clearTimeout(timeoutRef.current);
    clear();
    timeoutRef.current = window.setTimeout(() => setVolumeControlVisible(false), 4000);
    return () => clear();
  }, [playbackVolume, volumeControlVisible]);

  const onVolumeChange = useCallback<ChangeEventHandler<HTMLInputElement>>((e) => {
    e.target.blur();
    setPlaybackVolume(Number(e.target.value) / 100);
  }, [setPlaybackVolume]);

  const onVolumeIconClick = useCallback(() => {
    if (volumeControlVisible) {
      onToggleMutedClick();
    } else {
      setVolumeControlVisible(true);
    }
  }, [onToggleMutedClick, volumeControlVisible]);

  const VolumeIcon = playbackVolume === 0 ? VolumeXIcon : Volume2Icon;

  return (
    <>
      {volumeControlVisible && (
        <input
          type="range"
          min={0}
          max={100}
          value={playbackVolume * 100}
          style={{ height: 30 }}
          onChange={onVolumeChange}
        />
      )}

      <VolumeIcon
        title={actionTitle(t('Mute preview? (will not affect output)'), 'toggleMuted')}
        size={30}
        role="button"
        style={{ margin: '0 7px', color: 'var(--text-normal)', opacity: 0.7 }}
        onClick={onVolumeIconClick}
      />
    </>
  );
}

export default memo(VolumeControl);

import { memo } from 'react';

import PlaybackStreamSelector from '../components/PlaybackStreamSelector';
import VolumeControl from '../components/VolumeControl';
import StreamsBar from './StreamsBar';
import type { FFprobeStream } from '../../../common/ffprobe';

function HeaderMediaControls({
  numStreamsToCopy, numStreamsTotal, enabledStreamsFilter, onOpenStreams, onChangeFilter, onApplyFilter,
  playbackVolume, setPlaybackVolume, onToggleMutedClick,
  shouldShowPlaybackStreamSelector, subtitleStreams, videoStreams, audioStreams,
  activeSubtitleStreamIndex, activeVideoStreamIndex, activeAudioStreamIndexes,
  onActiveSubtitleChange, onActiveVideoStreamChange, onActiveAudioStreamsChange,
}: {
  numStreamsToCopy: number,
  numStreamsTotal: number,
  enabledStreamsFilter: string | undefined,
  onOpenStreams: () => void,
  onChangeFilter: () => void,
  onApplyFilter: () => void,
  playbackVolume: number,
  setPlaybackVolume: (a: number) => void,
  onToggleMutedClick: () => void,
  shouldShowPlaybackStreamSelector: boolean,
  subtitleStreams: FFprobeStream[],
  videoStreams: FFprobeStream[],
  audioStreams: FFprobeStream[],
  activeSubtitleStreamIndex?: number | undefined,
  activeVideoStreamIndex?: number | undefined,
  activeAudioStreamIndexes: Set<number>,
  onActiveSubtitleChange: (a?: number | undefined) => void,
  onActiveVideoStreamChange: (a?: number | undefined) => void,
  onActiveAudioStreamsChange: (a: Set<number>) => void,
}) {
  return (
    <div className="lc-header-media">
      <StreamsBar
        compact
        numStreamsToCopy={numStreamsToCopy}
        numStreamsTotal={numStreamsTotal}
        enabledStreamsFilter={enabledStreamsFilter}
        onOpenStreams={onOpenStreams}
        onChangeFilter={onChangeFilter}
        onApplyFilter={onApplyFilter}
      />

      <div className="lc-header-control">
        <VolumeControl playbackVolume={playbackVolume} setPlaybackVolume={setPlaybackVolume} onToggleMutedClick={onToggleMutedClick} />
      </div>

      {shouldShowPlaybackStreamSelector && (
        <div className="lc-header-control">
          <PlaybackStreamSelector
            subtitleStreams={subtitleStreams}
            videoStreams={videoStreams}
            audioStreams={audioStreams}
            activeSubtitleStreamIndex={activeSubtitleStreamIndex}
            activeVideoStreamIndex={activeVideoStreamIndex}
            activeAudioStreamIndexes={activeAudioStreamIndexes}
            onActiveSubtitleChange={onActiveSubtitleChange}
            onActiveVideoStreamChange={onActiveVideoStreamChange}
            onActiveAudioStreamsChange={onActiveAudioStreamsChange}
          />
        </div>
      )}
    </div>
  );
}

export default memo(HeaderMediaControls);

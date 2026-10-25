import type { CSSProperties } from 'react';
import { useMemo } from 'react';
import { StepForwardIcon } from '../custom/lucide-icons';

import { useSegColors } from '../contexts';
import useUserSettings from '../hooks/useUserSettings';
import type { SegmentColorIndex } from '../types';

const SegmentCutpointButton = ({ currentCutSeg, side, Icon, onClick, title, style }: {
  currentCutSeg: SegmentColorIndex | undefined,
  side: 'start' | 'end',
  Icon: typeof StepForwardIcon,
  onClick?: (() => void) | undefined,
  title?: string | undefined,
  style?: CSSProperties | undefined,
}) => {
  const { darkMode } = useUserSettings();
  const { getSegColor } = useSegColors();
  const segColor = useMemo(() => getSegColor(currentCutSeg), [currentCutSeg, getSegColor]);

  const start = side === 'start';
  const border = `2px solid ${segColor.desaturate(0.45).lightness(darkMode ? 55 : 45).string()}`;

  return (
    <Icon
      size={13}
      title={title as string}
      role="button"
      style={{
        flexShrink: 0,
        color: 'var(--text-muted)',
        padding: start ? '4px 4px 4px 2px' : '4px 2px 4px 4px',
        borderLeft: start ? border : undefined,
        borderRight: !start ? border : undefined,
        background: 'var(--background-modifier-hover)',
        borderRadius: 4,
        ...style,
      }}
      onClick={onClick}
    />
  );
};

export default SegmentCutpointButton;

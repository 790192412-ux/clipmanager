import type { CSSProperties, SVGProps } from 'react';

import SegmentCutpointButton from './SegmentCutpointButton';
import { mirrorTransform } from '../util';
import type { SegmentColorIndex } from '../types';

// 第 38 轮：原来的「手指」图标含义不直观，改成切点方括号（] / [）
function BracketIcon({ size = 16, ...props }: SVGProps<SVGSVGElement> & { size?: number | string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      // eslint-disable-next-line react/jsx-props-no-spreading
      {...props}
    >
      <path d="M16 4h4v16h-4" />
    </svg>
  );
}

// constant side because we are mirroring
const SetCutpointButton = ({ currentCutSeg, side, title, onClick, style }: {
  currentCutSeg: SegmentColorIndex | undefined,
  side: 'start' | 'end',
  title?: string,
  onClick?: () => void,
  style?: CSSProperties,
}) => (
  <SegmentCutpointButton currentCutSeg={currentCutSeg} side="end" Icon={BracketIcon} onClick={onClick} title={title} style={{ transform: side === 'start' ? mirrorTransform : undefined, ...style }} />
);

export default SetCutpointButton;

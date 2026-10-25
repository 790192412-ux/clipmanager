import { memo } from 'react';
import { motion } from 'motion/react';
import { SaveIcon, TrashIcon } from './custom/lucide-icons';

import { saveColor } from './colors';
import useUserSettings from './hooks/useUserSettings';


function BetweenSegments({ start, end, fileDurationNonZero, invertCutSegments }: {
  start: number,
  end: number,
  fileDurationNonZero: number,
  invertCutSegments: boolean,
}) {
  const left = `${(start / fileDurationNonZero) * 100}%`;

  const { effectiveExportMode, prefersReducedMotion, springAnimation } = useUserSettings();

  return (
    <motion.div
      style={{
        position: 'absolute',
        top: 0,
        bottom: 0,
        display: 'flex',
        alignItems: 'center',
        pointerEvents: 'none',
      }}
      initial={{
        left,
        width: '0%',
      }}
      animate={{
        left,
        width: `${((end - start) / fileDurationNonZero) * 100}%`,
      }}
      layout={!prefersReducedMotion}
      transition={springAnimation}
    >
      <div style={{ flexGrow: 1, borderBottom: '1px dashed var(--text-muted)', marginLeft: 5, marginRight: 5 }} />
      {/* https://github.com/mifi/lossless-cut/issues/2157 */}
      {effectiveExportMode !== 'segments_to_chapters' && (
        <>
          {invertCutSegments ? (
            <SaveIcon style={{ color: saveColor }} />
          ) : (
            <TrashIcon style={{ color: 'var(--text-muted)' }} />
          )}
          <div style={{ flexGrow: 1, borderBottom: '1px dashed var(--text-muted)', marginLeft: 5, marginRight: 5 }} />
        </>
      )}
    </motion.div>
  );
}

export default memo(BetweenSegments);

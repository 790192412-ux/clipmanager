import type { CSSProperties } from 'react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { FilterIcon, ListIcon } from './lucide-icons';

import useActionTitle from '../hooks/useActionTitle';
import uiStyles from './ui.module.css';

// 第 41 轮：默认仍保留旧浮层布局；compact 模式把「轨道 / 筛选轨道」收进主面板顶栏
const barStyle: CSSProperties = {
  position: 'absolute',
  left: 0,
  bottom: 0,
  marginLeft: 10,
  marginBottom: 10,
  display: 'flex',
  alignItems: 'center',
  gap: '.3em',
};

const chipStyle: CSSProperties = {};

function StreamsBar({ compact, numStreamsToCopy, numStreamsTotal, enabledStreamsFilter, onOpenStreams, onChangeFilter, onApplyFilter }: {
  compact?: boolean,
  numStreamsToCopy: number,
  numStreamsTotal: number,
  enabledStreamsFilter: string | undefined,
  onOpenStreams: () => void,
  onChangeFilter: () => void,
  onApplyFilter: () => void,
}) {
  const { t } = useTranslation();
  const actionTitle = useActionTitle();

  if (compact) {
    return (
      <div className="lc-header-streams">
        <button
          type="button"
          className="clickable-icon lc-header-streams-count"
          title={`${t('Tracks')} (${numStreamsToCopy}/${numStreamsTotal})`}
          aria-label={`${t('Tracks')} (${numStreamsToCopy}/${numStreamsTotal})`}
          onClick={onOpenStreams}
        >
          <ListIcon style={{ fontSize: 13 }} />
          <span>{numStreamsToCopy}/{numStreamsTotal}</span>
        </button>

        {enabledStreamsFilter != null && (
          <button
            type="button"
            className="clickable-icon is-on"
            title={actionTitle(t('Toggle tracks using current filter'), 'toggleStripCurrentFilter')}
            aria-label={t('Toggle tracks using current filter')}
            onClick={onApplyFilter}
          >
            <FilterIcon style={{ fontSize: 13 }} />
          </button>
        )}

        <button
          type="button"
          className="clickable-icon"
          title={t('Filter tracks')}
          aria-label={t('Filter tracks')}
          onClick={onChangeFilter}
        >
          <FilterIcon style={{ fontSize: 13 }} />
        </button>
      </div>
    );
  }

  return (
    <div className="no-user-select" style={barStyle}>
      <div role="button" title={t('Tracks')} onClick={onOpenStreams} className={uiStyles['chip']} style={chipStyle}>
        <ListIcon style={{ fontSize: '.9em' }} />
        {t('Tracks')} ({numStreamsToCopy}/{numStreamsTotal})
      </div>

      {enabledStreamsFilter != null && (
        <div
          role="button"
          title={actionTitle(t('Toggle tracks using current filter'), 'toggleStripCurrentFilter')}
          onClick={onApplyFilter}
          className={uiStyles['chip']}
          style={chipStyle}
        >
          <FilterIcon style={{ fontSize: '.9em' }} />
        </div>
      )}

      <div role="button" title={t('Filter tracks')} onClick={onChangeFilter} className={uiStyles['chip']} style={chipStyle}>
        {enabledStreamsFilter == null && <FilterIcon style={{ fontSize: '.9em' }} />}
        {t('Filter tracks')}
      </div>
    </div>
  );
}

export default memo(StreamsBar);

import { memo } from 'react';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';

import styles from './Working.module.css';

function Working({ text, progress, onAbortClick }: {
  text: string,
  progress?: number | undefined,
  onAbortClick: () => void
}) {
  const { t } = useTranslation();

  const isIndeterminate = progress == null;
  const percent = progress == null ? undefined : Math.round(progress * 1000) / 10;

  return (
    <div className={styles['wrapper']}>
      <motion.div
        className={styles['loader-box']}
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.98 }}
      >
        <div className={styles['title']}>{text}</div>

        <div
          className={styles['progress-track']}
          role="progressbar"
          aria-label={t('Loading')}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <div
            className={`${styles['progress-fill']}${isIndeterminate ? ` ${styles['indeterminate']}` : ''}`}
            style={percent == null ? undefined : { width: `${percent}%` }}
          />
        </div>

        <div className={styles['meta']}>
          <span>{t('Loading')}</span>
          {percent != null && <span>{percent.toFixed(1)} %</span>}
        </div>

        <button type="button" className={styles['cancel']} onClick={onAbortClick}>
          {t('Abort')}
        </button>
      </motion.div>
    </div>
  );
}

export default memo(Working);

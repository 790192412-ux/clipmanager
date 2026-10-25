import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';

import { XIcon } from './lucide-icons';

interface NavItem {
  id: string;
  label: string;
  icon?: ReactNode;
}

/** 第 47 轮：导出详细面板改成与「设置」一致的两栏子页布局。 */
export default function ExportDialog({ visible, title, summary, footer, children, onClosePress, navItems, activeNav, onNavChange }: {
  visible: boolean,
  title: string,
  summary?: ReactNode,
  footer: ReactNode,
  children: ReactNode,
  onClosePress: () => void,
  navItems?: NavItem[],
  activeNav?: string,
  onNavChange?: (id: string) => void,
}) {
  const { t } = useTranslation();

  if (!visible) return null;

  return createPortal(
    <div className="lb">
      <div className="modal-container">
        <div className="modal-bg" role="presentation" onClick={onClosePress} />

        <motion.div
          className="modal lb-export-dialog lb-settings"
          role="dialog"
          aria-modal="true"
          aria-label={title}
          initial={{ opacity: 0, scale: 0.97, y: 6 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
        >
          <div className="modal-header lb-export-header lb-settings-header">
            <div className="lb-export-heading">
              <h2 className="modal-title">{title}</h2>
              {summary}
            </div>
            <button
              type="button"
              className="clickable-icon modal-close-button"
              title={t('Close')}
              aria-label={t('Close')}
              onClick={onClosePress}
            >
              <XIcon size={16} />
            </button>
          </div>

          <div className="lb-settings-main">
            {navItems != null && (
              <div className="vertical-tab-header">
                <div className="vertical-tab-header-group-container">
                  <div className="vertical-tab-header-group">
                    <div className="vertical-tab-header-group-items">
                      {navItems.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          className={`vertical-tab-nav-item${activeNav === item.id ? ' is-active' : ''}`}
                          onClick={() => onNavChange?.(item.id)}
                        >
                          {item.icon != null && <span className="vertical-tab-nav-item-icon">{item.icon}</span>}
                          <span className="vertical-tab-nav-item-title">{item.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="modal-content lb-export-body lb-settings-body">{children}</div>
          </div>

          <div className="modal-button-container lb-export-footer">{footer}</div>
        </motion.div>
      </div>
    </div>,
    document.body,
  );
}

import type { ReactNode } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

import { XIcon } from './lucide-icons';
import { dirname } from '../util/path';

const MAX_RESULTS = 100;

function highlightMatch(text: string, query: string): ReactNode {
  if (query === '') return text;
  const index = text.toLowerCase().indexOf(query.toLowerCase());
  if (index === -1) return text;
  return (
    <>
      {text.slice(0, index)}
      <span className="suggestion-highlight">{text.slice(index, index + query.length)}</span>
      {text.slice(index + query.length)}
    </>
  );
}

export default function FilePicker({ files, currentPath, onOpen, onClose }: {
  files: { path: string, name: string }[],
  currentPath?: string | undefined,
  onOpen: (path: string, newTab: boolean) => void,
  onClose: () => void,
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    const matched = keyword === ''
      ? files
      : files.filter((file) => file.name.toLowerCase().includes(keyword) || file.path.toLowerCase().includes(keyword));
    return matched.slice(0, MAX_RESULTS);
  }, [files, query]);

  useEffect(() => {
    const selectedElement = resultsRef.current?.querySelector('.suggestion-item.is-selected');
    if (selectedElement instanceof HTMLElement) selectedElement.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  const openFile = (path: string, newTab: boolean) => {
    onOpen(path, newTab);
    onClose();
  };

  return createPortal(
    <div className="lb lb-file-picker-layer">
      {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions */}
      <div className="lb-file-picker-backdrop" onMouseDown={onClose} />
      <div className="prompt lb-file-picker">
        <div className="lb-file-picker-input-wrap">
          <input
            ref={inputRef}
            // eslint-disable-next-line jsx-a11y/no-autofocus
            autoFocus
            className="prompt-input"
            value={query}
            placeholder={t('Search files...')}
            aria-label={t('Search files...')}
            spellCheck={false}
            onChange={(event) => {
              setQuery(event.target.value);
              setSelected(0);
            }}
            onKeyDown={(event) => {
              switch (event.key) {
                case 'ArrowDown': {
                  event.preventDefault();
                  event.stopPropagation();
                  setSelected((index) => Math.min(index + 1, Math.max(filtered.length - 1, 0)));
                  break;
                }
                case 'ArrowUp': {
                  event.preventDefault();
                  event.stopPropagation();
                  setSelected((index) => Math.max(index - 1, 0));
                  break;
                }
                case 'Enter': {
                  event.preventDefault();
                  event.stopPropagation();
                  const target = filtered[selected];
                  if (target) openFile(target.path, event.ctrlKey || event.metaKey);
                  break;
                }
                case 'Escape': {
                  event.preventDefault();
                  event.stopPropagation();
                  onClose();
                  break;
                }
                default: {
                  break;
                }
              }
            }}
          />
          {query !== '' && (
            <button type="button" className="lb-file-picker-clear" onClick={() => { setQuery(''); setSelected(0); inputRef.current?.focus(); }}>
              <XIcon size={14} />
            </button>
          )}
        </div>

        <div className="lb-file-picker-results" ref={resultsRef}>
          {filtered.length === 0 ? (
            <div className="lb-file-picker-empty">{t('No matching files')}</div>
          ) : filtered.map((file, index) => (
            <button
              key={file.path}
              type="button"
              className={`suggestion-item${index === selected ? ' is-selected' : ''}${file.path === currentPath ? ' is-current' : ''}`}
              onMouseEnter={() => setSelected(index)}
              onClick={(event) => openFile(file.path, event.ctrlKey || event.metaKey)}
            >
              <span className="suggestion-title">{highlightMatch(file.name, query.trim())}</span>
              <span className="suggestion-note">{dirname(file.path)}</span>
            </button>
          ))}
        </div>

        <div className="lb-file-picker-instructions">
          <span><kbd>↑↓</kbd> {t('to navigate')}</span>
          <span><kbd>↵</kbd> {t('to open')}</span>
          <span><kbd>ctrl ↵</kbd> {t('to open in new tab')}</span>
          <span><kbd>esc</kbd> {t('to dismiss')}</span>
        </div>
      </div>
    </div>,
    document.body,
  );
}

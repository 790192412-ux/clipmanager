import type { KeyboardEvent } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorToast } from '../swal';

import type { FormatTimecode, ParseTimecode } from '../types';


export default function SegmentTimeField({
  value,
  disabled,
  formatTimecode,
  parseTimecode,
  onCommit,
}: {
  value: number,
  disabled?: boolean,
  formatTimecode: FormatTimecode,
  parseTimecode: ParseTimecode,
  onCommit: (seconds: number) => boolean,
}) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);

  const startEditing = useCallback(() => {
    if (disabled) return;
    setText(formatTimecode({ seconds: value }));
    setEditing(true);
  }, [disabled, formatTimecode, value]);

  const commit = useCallback(() => {
    const parsed = parseTimecode(text);
    if (parsed == null || !Number.isFinite(parsed)) {
      errorToast(t('Invalid timecode format'));
      return;
    }
    if (onCommit(parsed)) setEditing(false);
  }, [onCommit, parseTimecode, t, text]);

  const onKeyDown = useCallback((event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      commit();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setEditing(false);
    }
  }, [commit]);

  if (editing) {
    return (
      <input
        ref={inputRef}
        className="lb-segment-time-input"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
        onBlur={commit}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
      />
    );
  }

  return (
    <button
      type="button"
      className="lb-segment-time"
      disabled={disabled}
      title={t('Edit')}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        startEditing();
      }}
    >
      {formatTimecode({ seconds: value })}
    </button>
  );
}

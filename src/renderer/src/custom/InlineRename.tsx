import { useEffect, useMemo, useRef, useState } from 'react';

function splitExtension(name: string) {
  const dot = name.lastIndexOf('.');
  if (dot <= 0 || dot === name.length - 1) return { base: name, suffix: '' };
  return { base: name.slice(0, dot), suffix: name.slice(dot) };
}

export default function InlineRename({ initialValue, preserveExtension, maxLength, placeholder, onSubmit, onCancel }: {
  initialValue: string,
  preserveExtension?: boolean,
  maxLength?: number,
  placeholder?: string,
  onSubmit: (value: string) => Promise<boolean> | boolean,
  onCancel: () => void,
}) {
  const { base: initialBase, suffix } = useMemo(
    () => (preserveExtension ? splitExtension(initialValue) : { base: initialValue, suffix: '' }),
    [initialValue, preserveExtension],
  );
  const [value, setValue] = useState(initialBase);
  const inputRef = useRef<HTMLInputElement>(null);
  const cancelledRef = useRef(false);

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.focus();
    input.select();
  }, []);

  const submit = async () => {
    if (cancelledRef.current) return;
    // 主名为空时不要提交成 ".mkv"（会从媒体列表消失），交给 commitRename 报空名
    const ok = await onSubmit(value.trim() === '' ? '' : `${value}${suffix}`);
    if (!ok) {
      cancelledRef.current = false;
      const input = inputRef.current;
      if (input) {
        input.focus();
        input.select();
      }
    }
  };

  return (
    <span className="lb-tree-rename-wrap">
      <input
        ref={inputRef}
        className="lb-tree-rename-input"
        value={value}
        maxLength={maxLength}
        placeholder={placeholder}
        spellCheck={false}
        onChange={(event) => setValue(event.target.value)}
        onBlur={submit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            submit().catch(() => undefined);
          } else if (event.key === 'Escape') {
            event.preventDefault();
            cancelledRef.current = true;
            onCancel();
          }
        }}
        onClick={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
      />
      {suffix && (
        <span className="lb-tree-rename-suffix" title={suffix}>
          {suffix}
        </span>
      )}
    </span>
  );
}

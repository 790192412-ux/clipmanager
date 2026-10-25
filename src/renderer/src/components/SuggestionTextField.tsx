import type { ComponentProps } from 'react';
import { useId, useImperativeHandle, useRef } from 'react';

import TextInput from './TextInput';


export interface Suggestion {
  value: string,
  label?: string,
}

// 第 45 轮：去掉 Radix Themes，用原生 datalist 实现建议值。
export default function SuggestionTextField({ ref, suggestions, onValueChange, disabled, ...props }: Omit<ComponentProps<typeof TextInput>, 'onChange'> & {
  suggestions: Suggestion[],
  onValueChange: (value: string) => void,
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  useImperativeHandle(ref, () => inputRef.current!, []);

  return (
    <>
      <TextInput
        // eslint-disable-next-line react/jsx-props-no-spreading
        {...props}
        ref={inputRef}
        disabled={disabled}
        list={suggestions.length > 0 ? listId : undefined}
        onChange={(e) => onValueChange(e.target.value)}
      />

      {suggestions.length > 0 && (
        <datalist id={listId}>
          {suggestions.map(({ value, label }) => <option key={value} value={value}>{label ?? value}</option>)}
        </datalist>
      )}
    </>
  );
}

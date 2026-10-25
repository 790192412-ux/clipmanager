import { forwardRef, type CSSProperties, type InputHTMLAttributes } from 'react';


type Props = InputHTMLAttributes<HTMLInputElement> & { style?: CSSProperties };

const inputStyle: CSSProperties = { borderRadius: 'var(--radius-s)', flexGrow: 1, fontFamily: 'inherit', fontSize: 'var(--font-ui-small)', backgroundColor: 'var(--background-modifier-form-field)', color: 'var(--text-normal)', border: '1px solid var(--background-modifier-border)', appearance: 'none' };

// eslint-disable-next-line react/display-name
const TextInput = forwardRef<HTMLInputElement, Props>(({ style, ...props }, forwardedRef) => (
  // eslint-disable-next-line react/jsx-props-no-spreading
  <input type="text" ref={forwardedRef} style={{ ...inputStyle, ...style }} {...props} />
));

export default TextInput;

'use client';

import { useState, type ComponentProps } from 'react';
import { Input } from '@/components/ui/input';
import { PHONE_ERROR, PHONE_REGEX } from '@/lib/phone';

type PhoneProps = Omit<ComponentProps<typeof Input>, 'value' | 'defaultValue' | 'onChange'> & {
  id: string;
  value?: string;
  onValueChange?: (next: string) => void;
};

export function PhoneInput({ value, onValueChange, ...props }: PhoneProps) {
  const [local, setLocal] = useState('');
  const [rejected, setRejected] = useState(false);
  const current = value ?? local;
  const legacy = current.length > 10;
  const showError = !props.readOnly && (rejected || legacy) && !props['aria-invalid'];
  const errorId = props.id + '-format-error';

  function commit(next: string) {
    if (value === undefined) setLocal(next);
    onValueChange?.(next);
  }

  function reject(input: HTMLInputElement) {
    // Autofill can update the visible value before React receives an input event.
    if (input.value !== current && PHONE_REGEX.test(input.value)) commit(input.value);
    setRejected(true);
  }

  function canInsert(input: HTMLInputElement, text: string) {
    const selected = (input.selectionEnd ?? 0) - (input.selectionStart ?? 0);
    return /^[0-9]*$/.test(text) && input.value.length - selected + text.length <= 10;
  }

  return (
    <>
      <Input
        {...props}
        type="tel"
        inputMode="numeric"
        maxLength={10}
        pattern="[0-9]{10}"
        value={current}
        aria-invalid={showError || props['aria-invalid']}
        aria-describedby={showError ? errorId : props['aria-describedby']}
        onKeyDown={(event) => {
          if (props.readOnly || event.ctrlKey || event.metaKey || event.altKey) return;
          if (/^[0-9]$/.test(event.key) && !canInsert(event.currentTarget, event.key)) {
            event.preventDefault();
            reject(event.currentTarget);
          }
        }}
        onBeforeInput={(event) => {
          if (event.data && !canInsert(event.currentTarget, event.data)) {
            event.preventDefault();
            reject(event.currentTarget);
          }
        }}
        onPaste={(event) => {
          if (!canInsert(event.currentTarget, event.clipboardData.getData('text'))) {
            event.preventDefault();
            reject(event.currentTarget);
          }
        }}
        onChange={(event) => {
          // Validate the whole edit before committing it, including paste and autofill.
          const next = event.currentTarget.value;
          // A previously saved number can still exceed the limit after a deletion.
          const cursor = event.currentTarget.selectionStart ?? next.length;
          const deleting =
            next.length < current.length &&
            next ===
              current.slice(0, cursor) + current.slice(cursor + current.length - next.length);
          if (!deleting && !/^[0-9]{0,10}$/.test(next)) {
            setRejected(true);
            return;
          }
          setRejected(false);
          commit(next);
        }}
      />
      {showError && (
        <p id={errorId} role="alert" className="mt-1 text-sm text-destructive">
          {PHONE_ERROR}
        </p>
      )}
    </>
  );
}

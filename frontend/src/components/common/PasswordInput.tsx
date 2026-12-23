'use client';

import { useState, type ComponentProps } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export function PasswordInput({
  visibilityLabel,
  className,
  disabled,
  ...props
}: Omit<ComponentProps<'input'>, 'type'> & { visibilityLabel: string }) {
  const [visible, setVisible] = useState(false);
  const shown = visible && !disabled;
  return (
    <div className="relative w-full min-w-0">
      <Input
        {...props}
        type={shown ? 'text' : 'password'}
        disabled={disabled}
        className={cn('pr-12', className)}
      />
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="absolute top-1/2 right-1 -translate-y-1/2 text-muted-foreground"
        aria-label={`${shown ? 'Ẩn' : 'Hiện'} ${visibilityLabel}`}
        aria-pressed={shown}
        aria-controls={props.id}
        disabled={disabled}
        onClick={() => setVisible(!visible)}
      >
        {shown ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
      </Button>
    </div>
  );
}

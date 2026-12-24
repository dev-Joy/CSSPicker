import type { ComponentPropsWithRef } from 'react';
import { cn } from './cn';
import { FIELD_BASE } from './field-base';

const INPUT_SIZES = {
  xs: 'min-h-[32px] px-1.5 py-1 text-xs',
  sm: 'min-h-[32px] px-2 py-1 text-[13px]',
} as const;

export type InputSize = keyof typeof INPUT_SIZES;

export type InputProps = Omit<ComponentPropsWithRef<'input'>, 'size'> & {
  size?: InputSize;
  mono?: boolean;
};

export function Input({ size = 'sm', mono = false, className, ...props }: InputProps) {
  return (
    <input
      className={cn(FIELD_BASE, INPUT_SIZES[size], mono && 'font-mono', className)}
      {...props}
    />
  );
}

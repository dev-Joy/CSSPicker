import type { ComponentPropsWithRef } from 'react';
import { cn } from './cn';
import { FIELD_BASE } from './field-base';

const TEXTAREA_SIZES = {
  sm: 'p-1.5 text-[11px]',
  md: 'px-2.5 py-1.5 text-[13px]',
} as const;

export type TextareaSize = keyof typeof TEXTAREA_SIZES;

export type TextareaProps = ComponentPropsWithRef<'textarea'> & {
  size?: TextareaSize;
  mono?: boolean;
};

export function Textarea({ size = 'md', mono = false, className, ...props }: TextareaProps) {
  return (
    <textarea
      className={cn('w-full', FIELD_BASE, TEXTAREA_SIZES[size], mono && 'font-mono', className)}
      {...props}
    />
  );
}

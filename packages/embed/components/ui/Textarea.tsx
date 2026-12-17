import type { ComponentPropsWithRef } from 'react';
import { cn } from './cn';

const BASE =
  'w-full rounded border border-slate-300 bg-white text-slate-700 disabled:cursor-not-allowed disabled:opacity-40';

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
      className={cn(BASE, TEXTAREA_SIZES[size], mono && 'font-mono', className)}
      {...props}
    />
  );
}

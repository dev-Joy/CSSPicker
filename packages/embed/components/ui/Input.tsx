import type { ComponentPropsWithRef } from 'react';
import { cn } from './cn';

const BASE =
  'rounded border border-slate-300 bg-white text-slate-700 disabled:cursor-not-allowed disabled:opacity-40';

const INPUT_SIZES = {
  xs: 'px-1 py-0.5 text-[11px]',
  sm: 'px-1.5 py-0.5 text-xs',
} as const;

export type InputSize = keyof typeof INPUT_SIZES;

export type InputProps = Omit<ComponentPropsWithRef<'input'>, 'size'> & {
  size?: InputSize;
  mono?: boolean;
};

export function Input({ size = 'sm', mono = false, className, ...props }: InputProps) {
  return (
    <input className={cn(BASE, INPUT_SIZES[size], mono && 'font-mono', className)} {...props} />
  );
}

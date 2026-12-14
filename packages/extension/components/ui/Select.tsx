import type { ComponentPropsWithRef } from 'react';
import { cn } from './cn';

const BASE =
  'rounded border border-slate-300 bg-white text-slate-700 disabled:cursor-not-allowed disabled:opacity-40';

const SELECT_SIZES = {
  xs: 'px-1 py-0.5 text-[11px]',
  sm: 'px-1 py-0.5 text-xs',
} as const;

export type SelectSize = keyof typeof SELECT_SIZES;

export type SelectProps = Omit<ComponentPropsWithRef<'select'>, 'size'> & {
  size?: SelectSize;
};

export function Select({ size = 'sm', className, ...props }: SelectProps) {
  return <select className={cn(BASE, SELECT_SIZES[size], className)} {...props} />;
}

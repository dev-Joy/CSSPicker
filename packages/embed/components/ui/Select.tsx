import type { ComponentPropsWithRef } from 'react';
import { cn } from './cn';
import { FIELD_BASE } from './field-base';

const SELECT_SIZES = {
  xs: 'min-h-[32px] px-1.5 py-1 text-xs',
  sm: 'min-h-[32px] px-1.5 py-1 text-[13px]',
} as const;

export type SelectSize = keyof typeof SELECT_SIZES;

export type SelectProps = Omit<ComponentPropsWithRef<'select'>, 'size'> & {
  size?: SelectSize;
};

export function Select({ size = 'sm', className, ...props }: SelectProps) {
  return <select className={cn(FIELD_BASE, SELECT_SIZES[size], className)} {...props} />;
}

import type { ComponentPropsWithRef } from 'react';
import { cn } from './cn';

const BASE = 'transition-colors disabled:cursor-not-allowed disabled:opacity-40';

const BUTTON_VARIANTS = {
  primary: 'bg-slate-900 text-white',
  secondary: 'bg-slate-100 text-slate-700',
  outline: 'border border-slate-300 bg-white text-slate-700',
  ghost: 'bg-transparent text-slate-600',
  danger: 'bg-rose-600 text-white',
  subtle: 'bg-amber-100 text-amber-800',
  warning: 'bg-amber-600 text-white disabled:bg-amber-300',
  sky: 'bg-sky-600 text-white',
  'sky-soft': 'bg-sky-50 text-sky-700',
} as const;

const BUTTON_SIZES = {
  xs: 'inline-flex items-center justify-center rounded px-1.5 py-0.5 text-[11px]',
  sm: 'inline-flex items-center justify-center rounded px-2 py-1 text-[11px]',
  md: 'inline-flex items-center justify-center rounded px-3 py-1 text-xs',
  none: '',
} as const;

export type ButtonVariant = keyof typeof BUTTON_VARIANTS;
export type ButtonSize = keyof typeof BUTTON_SIZES;

export type ButtonProps = ComponentPropsWithRef<'button'> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
};

export function Button({
  variant = 'secondary',
  size = 'sm',
  type = 'button',
  className,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(BASE, BUTTON_VARIANTS[variant], BUTTON_SIZES[size], className)}
      {...props}
    />
  );
}

import type { ComponentPropsWithRef } from 'react';
import { cn } from './cn';

const BASE = 'inline-flex items-center';

const BADGE_TONES = {
  neutral: 'bg-slate-100 text-slate-600',
  muted: 'bg-slate-200 text-slate-600',
  info: 'bg-sky-50 text-sky-700',
  sky: 'bg-sky-100 text-sky-700',
  success: 'bg-emerald-100 text-emerald-700',
  warning: 'bg-amber-100 text-amber-800',
  caution: 'bg-orange-100 text-orange-700',
  danger: 'bg-rose-100 text-rose-700',
  'danger-soft': 'bg-rose-50 text-rose-700',
  accent: 'bg-fuchsia-100 text-fuchsia-700',
} as const;

const BADGE_SIZES = {
  xs: 'rounded px-1 text-[10px]',
  sm: 'rounded px-1.5 py-0.5 text-[10px]',
} as const;

export type BadgeTone = keyof typeof BADGE_TONES;
export type BadgeSize = keyof typeof BADGE_SIZES;

export type BadgeProps = ComponentPropsWithRef<'span'> & {
  tone?: BadgeTone;
  size?: BadgeSize;
};

export function Badge({ tone = 'neutral', size = 'xs', className, ...props }: BadgeProps) {
  return <span className={cn(BASE, BADGE_TONES[tone], BADGE_SIZES[size], className)} {...props} />;
}

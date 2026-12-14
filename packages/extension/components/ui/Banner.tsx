import { createElement, type ComponentPropsWithRef } from 'react';
import { cn } from './cn';

const BANNER_TONES = {
  info: 'bg-sky-50 text-sky-700',
  warning: 'bg-amber-50 text-amber-800',
  danger: 'bg-rose-50 text-rose-700',
  success: 'bg-emerald-50 text-emerald-700',
  neutral: 'bg-slate-100 text-slate-600',
} as const;

const BANNER_BORDERS = {
  info: 'border border-sky-200',
  warning: 'border border-amber-200',
  danger: 'border border-rose-200',
  success: 'border border-emerald-200',
  neutral: 'border border-slate-200',
} as const;

const BANNER_DENSITIES = {
  default: 'rounded p-2 text-xs',
  compact: 'rounded px-1.5 py-0.5 text-[11px]',
} as const;

export type BannerElement = 'section' | 'div' | 'p';
export type BannerTone = keyof typeof BANNER_TONES;
export type BannerDensity = keyof typeof BANNER_DENSITIES;

export type BannerProps<T extends BannerElement = 'div'> = {
  as?: T;
  tone?: BannerTone;
  density?: BannerDensity;
  bordered?: boolean;
} & Omit<ComponentPropsWithRef<T>, 'as'>;

export function Banner<T extends BannerElement = 'div'>({
  as,
  tone = 'info',
  density = 'default',
  bordered = true,
  className,
  ...props
}: BannerProps<T>) {
  const tag = as ?? 'div';
  return createElement(tag, {
    ...props,
    className: cn(
      BANNER_TONES[tone],
      bordered && BANNER_BORDERS[tone],
      BANNER_DENSITIES[density],
      className,
    ),
  });
}

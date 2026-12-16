import { createElement, type ComponentPropsWithRef } from 'react';
import { cn } from './cn';

const BASE = 'rounded';

const PANEL_TONES = {
  default: 'border border-slate-200',
  muted: 'border border-slate-200 bg-slate-50',
  transparent: 'border border-transparent',
} as const;

const PANEL_PADDINGS = {
  none: '',
  sm: 'p-1.5',
  md: 'p-2',
} as const;

export type PanelElement = 'div' | 'section' | 'fieldset' | 'li';
export type PanelTone = keyof typeof PANEL_TONES;
export type PanelPadding = keyof typeof PANEL_PADDINGS;

export type PanelProps<T extends PanelElement = 'div'> = {
  as?: T;
  padding?: PanelPadding;
  tone?: PanelTone;
} & Omit<ComponentPropsWithRef<T>, 'as'>;

export function Panel<T extends PanelElement = 'div'>({
  as,
  padding = 'md',
  tone = 'default',
  className,
  ...props
}: PanelProps<T>) {
  const tag = as ?? 'div';
  return createElement(tag, {
    ...props,
    className: cn(BASE, PANEL_TONES[tone], PANEL_PADDINGS[padding], className),
  });
}

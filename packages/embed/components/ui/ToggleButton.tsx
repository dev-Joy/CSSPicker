import { Button, type ButtonProps, type ButtonVariant } from './Button';

const TOGGLE_TONES = {
  slate: { active: 'primary', inactive: 'secondary' },
  'slate-outline': { active: 'primary', inactive: 'outline' },
  sky: { active: 'sky', inactive: 'secondary' },
  'sky-outline': { active: 'sky', inactive: 'outline' },
  'sky-soft': { active: 'sky-soft', inactive: 'secondary' },
} as const satisfies Record<
  string,
  { readonly active: ButtonVariant; readonly inactive: ButtonVariant }
>;

export type ToggleTone = keyof typeof TOGGLE_TONES;

export type ToggleButtonProps = Omit<ButtonProps, 'aria-pressed' | 'variant'> & {
  pressed: boolean;
  tone?: ToggleTone;
};

export function ToggleButton({ pressed, tone = 'slate', ...props }: ToggleButtonProps) {
  const variant = pressed ? TOGGLE_TONES[tone].active : TOGGLE_TONES[tone].inactive;
  return <Button variant={variant} aria-pressed={pressed} {...props} />;
}

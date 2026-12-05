import type { ComponentPropsWithRef } from 'react'
import { cn } from '../../lib/cn'

const buttonVariants = {
  default: 'bg-sky-600 text-white hover:bg-sky-700',
  outline:
    'border border-slate-300 bg-transparent text-slate-900 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800',
} as const

export type ButtonVariant = keyof typeof buttonVariants

type ButtonProps = ComponentPropsWithRef<'button'> & {
  variant?: ButtonVariant
}

export function Button({ className, variant = 'default', type = 'button', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      data-slot="button"
      className={cn(
        'inline-flex items-center justify-center rounded-md px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none',
        buttonVariants[variant],
        className,
      )}
      {...props}
    />
  )
}

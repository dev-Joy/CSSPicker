type ClassValue = string | false | null | undefined

export function cn(...inputs: ClassValue[]): string {
  const tokens = inputs.flatMap((value) => (value ? value.split(/\s+/) : []))
  return [...new Set(tokens.filter(Boolean))].join(' ')
}

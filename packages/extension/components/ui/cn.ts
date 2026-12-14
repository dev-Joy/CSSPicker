export type ClassValue = string | false | null | undefined;

export function cn(...values: ReadonlyArray<ClassValue>): string {
  return values.filter((v): v is string => Boolean(v)).join(' ');
}

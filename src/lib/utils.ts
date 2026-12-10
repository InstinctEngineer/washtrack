import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { format } from "date-fns";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Parse a date string as a local date to avoid timezone issues.
 * YYYY-MM-DD strings are parsed as local midnight, not UTC midnight.
 */
export function parseLocalDate(dateString: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
    const [year, month, day] = dateString.split('-').map(Number);
    return new Date(year, month - 1, day);
  }
  return new Date(dateString);
}

/** Format date-only values without shifting the calendar day across timezones. */
export function formatPayrollDate(dateString: string | null | undefined): string {
  return dateString ? format(parseLocalDate(dateString), 'MM/dd/yyyy') : '—';
}

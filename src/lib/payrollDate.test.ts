// @ts-ignore -- bun's built-in test runner; types not installed for the app typecheck
import { describe, expect, it } from 'bun:test';
import { formatPayrollDate } from './utils';

describe('payroll date formatting', () => {
  it('uses MM/DD/YYYY with zero-padded month and day', () => {
    expect(formatPayrollDate('2026-12-09')).toBe('12/09/2026');
    expect(formatPayrollDate('2026-01-05')).toBe('01/05/2026');
  });
  it('preserves the calendar date at year and daylight-saving boundaries', () => {
    expect(formatPayrollDate('2026-01-01')).toBe('01/01/2026');
    expect(formatPayrollDate('2026-03-08')).toBe('03/08/2026');
  });
  it('keeps missing dates empty of calendar values', () => {
    expect(formatPayrollDate(null)).toBe('—');
  });
});
// @ts-ignore -- bun's built-in test runner; types not installed for the app typecheck
import { describe, expect, it } from 'bun:test';
import { isPeriodEditable, visiblePayrollPeriods } from './payrollPeriod';

describe('isPeriodEditable', () => {
  it('allows draft weeks', () => expect(isPeriodEditable('draft')).toBe(true));
  it('blocks completed weeks', () => expect(isPeriodEditable('completed')).toBe(false));
});

describe('visiblePayrollPeriods', () => {
  const sample = [{ id: '1', status: 'draft' }, { id: '2', status: 'completed' }];
  it('hides completed weeks by default', () => expect(visiblePayrollPeriods(sample, false)).toEqual([{ id: '1', status: 'draft' }]));
  it('includes completed weeks when toggled on', () => expect(visiblePayrollPeriods(sample, true)).toEqual(sample));
});

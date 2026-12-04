// @ts-ignore -- bun's built-in test runner; types not installed for the app typecheck
import { describe, expect, it } from 'bun:test';
import { canCompletePeriod, countUnmappedImports, isPeriodEditable, visiblePayrollPeriods } from './payrollPeriod';

describe('isPeriodEditable', () => {
  it('allows draft weeks', () => expect(isPeriodEditable('draft')).toBe(true));
  it('blocks completed weeks', () => expect(isPeriodEditable('completed')).toBe(false));
});

describe('visiblePayrollPeriods', () => {
  const sample = [{ id: '1', status: 'draft' }, { id: '2', status: 'completed' }];
  it('hides completed weeks by default', () => expect(visiblePayrollPeriods(sample, false)).toEqual([{ id: '1', status: 'draft' }]));
  it('includes completed weeks when toggled on', () => expect(visiblePayrollPeriods(sample, true)).toEqual(sample));
});

describe('completion guard for unmapped imports', () => {
  it('counts unmapped job rows and unknown-number rows, ignoring mapped jobs and plain flat totals', () => {
    const rows = [
      { employee_id: 'e1', employee_line_id: 'l1', task_label: 'Janitorial', provider_employee_number: '10025' },
      { employee_id: 'e1', employee_line_id: null, task_label: 'Lawn Care', provider_employee_number: '10025' },
      { employee_id: null, employee_line_id: null, task_label: '', provider_employee_number: '99999' },
      { employee_id: 'e2', employee_line_id: null, task_label: '', provider_employee_number: '' },
    ];
    expect(countUnmappedImports(rows)).toBe(2);
  });

  it('blocks completing a draft week while unmapped imports remain and allows it at zero', () => {
    expect(canCompletePeriod('draft', 1)).toBe(false);
    expect(canCompletePeriod('draft', 0)).toBe(true);
    expect(canCompletePeriod('completed', 0)).toBe(false);
  });
});

// @ts-ignore -- bun's built-in test runner; types not installed for the app typecheck
import { describe, expect, it } from 'bun:test';
import { aggregateWorkLogTotals, resolveLineQuantity } from './payrollTotals';

describe('aggregateWorkLogTotals', () => {
  it('counts logs with no work item using the direct rate config', () => {
    const codeByWorkType = new Map([['wt-move', 'code-e59']]);
    const totals = aggregateWorkLogTotals(
      [
        { employee_id: 'emp-1', quantity: 15, work_item: null, direct_rc: { work_type_id: 'wt-move' } },
        { employee_id: 'emp-1', quantity: 16, work_item: null, direct_rc: { work_type_id: 'wt-move' } },
      ],
      codeByWorkType,
    );
    expect(totals.get('emp-1|code-e59')).toBe(31);
  });

  it('prefers the work item rate config when present and sums with direct logs', () => {
    const codeByWorkType = new Map([['wt-move', 'code-e59']]);
    const totals = aggregateWorkLogTotals(
      [
        { employee_id: 'emp-1', quantity: 4, work_item: { rate_config: { work_type_id: 'wt-move' } }, direct_rc: null },
        { employee_id: 'emp-1', quantity: 6, work_item: null, direct_rc: { work_type_id: 'wt-move' } },
      ],
      codeByWorkType,
    );
    expect(totals.get('emp-1|code-e59')).toBe(10);
  });
});

describe('resolveLineQuantity', () => {
  it('uses logged hours for hourly lines when logged work exists for that code', () => {
    expect(resolveLineQuantity('Hourly', 31, 40)).toBe(31);
  });

  it('falls back to imported timecard hours for hourly lines with no logged work', () => {
    expect(resolveLineQuantity('Hourly', 0, 40)).toBe(40);
  });

  it('uses logged units for Unit lines and 1 for Salary lines', () => {
    expect(resolveLineQuantity('Unit', 12, 40)).toBe(12);
    expect(resolveLineQuantity('Salary', 0, 0)).toBe(1);
  });
});
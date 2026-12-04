// @ts-ignore -- bun's built-in test runner; types not installed for the app typecheck
import { describe, expect, it } from 'bun:test';
import { classifyImportJobWorkType, filterImportedHoursForLine, findMissingWorkTypeNames, lineBelongsToRow, matchJobToLine, normalizeText, parseTimeCardRows, splitNameAndNumber } from './timeCardParser';

describe('parseTimeCardRows', () => {
  it('skips report title rows, breaks grouped employees into per-job rows, and does not double-count total rows', () => {
    const sheet: unknown[][] = [
      ['ES&D Services Inc.'],
      ['Time Card Summary'],
      ['11/16/2026 - 11/22/2026'],
      [],
      [],
      [],
      ['Employee', '', 'Job', '', '', 'Team', '', 'Paid Hrs'],
      ['Engesser, Trevin', '', '', '', '', '', '', 35],
      ['', '', 'Move Vehicle', '', '', 'Fleet', '', 31],
      ['', '', 'Cars Washed', '', '', 'Dealership', '', 4],
      ['Prather, Sam', '', '', '', '', '', '', 12.5],
      ['', '', 'Move Vehicle', '', '', 'Fleet', '', 12.5],
      ['Totals', '', '', '', '', '', '', 47.5],
    ];

    const parsed = parseTimeCardRows(sheet);
    expect(parsed.grouped).toBe(true);
    expect(parsed.mismatches).toEqual([]);
    expect(parsed.rows).toEqual([
      { raw_name: 'Engesser, Trevin', provider_employee_number: '', department: 'Fleet', task_label: 'Move Vehicle', hours: 31, ot_hours: 0 },
      { raw_name: 'Engesser, Trevin', provider_employee_number: '', department: 'Dealership', task_label: 'Cars Washed', hours: 4, ot_hours: 0 },
      { raw_name: 'Prather, Sam', provider_employee_number: '', department: 'Fleet', task_label: 'Move Vehicle', hours: 12.5, ot_hours: 0 },
    ]);
  });

  it('flags an employee when job sub-rows do not add up to their total row', () => {
    const sheet: unknown[][] = [
      ['Employee', 'Job', 'Team', 'Paid Hrs'],
      ['Jane Doe', '', '', 20],
      ['', 'Move Vehicle', 'Fleet', 15],
    ];

    const parsed = parseTimeCardRows(sheet);
    expect(parsed.mismatches).toEqual([{ raw_name: 'Jane Doe', total_hours: 20, job_hours: 15 }]);
  });

  it('still parses flat one-row-per-employee files with regular and OT hours', () => {
    const sheet: unknown[][] = [
      ['Employee Name', 'Employee #', 'Department', 'Regular Hours', 'OT Hours'],
      ['Jane Doe', '104', 'Fleet', '40', '3.5'],
    ];

    const parsed = parseTimeCardRows(sheet);
    expect(parsed.grouped).toBe(false);
    expect(parsed.rows).toEqual([
      { raw_name: 'Jane Doe', provider_employee_number: '104', department: 'Fleet', task_label: '', hours: 40, ot_hours: 3.5 },
    ]);
  });

  it('splits trailing employee numbers off name lines and carries them to job sub-rows', () => {
    const sheet: unknown[][] = [
      ['ES&D Services Inc.', '', '', '', '', 'Time Card Summary', '', ''],
      ['Employee', '', 'Job', '', '', 'Team', '', 'Paid Hrs'],
      ['Anthony Holloway 10025', '', '', '', '', '', '', 10],
      ['', '', 'FedEx - Janitorial - FBLA', '', '', 'Northern Janitorial', '', 6],
      ['', '', 'ES&D Services Inc.: Lawn Care', '', '', 'ESD Lawn Care', '', 4],
      ['Braxten Fisher', '', '', '', '', '', '', 8],
      ['', '', 'ES&D Services Inc.: Lawn Care', '', '', 'ESD Lawn Care', '', 8],
    ];

    const parsed = parseTimeCardRows(sheet);
    expect(parsed.rows).toEqual([
      { raw_name: 'Anthony Holloway', provider_employee_number: '10025', department: 'Northern Janitorial', task_label: 'FedEx - Janitorial - FBLA', hours: 6, ot_hours: 0 },
      { raw_name: 'Anthony Holloway', provider_employee_number: '10025', department: 'ESD Lawn Care', task_label: 'ES&D Services Inc.: Lawn Care', hours: 4, ot_hours: 0 },
      { raw_name: 'Braxten Fisher', provider_employee_number: '', department: 'ESD Lawn Care', task_label: 'ES&D Services Inc.: Lawn Care', hours: 8, ot_hours: 0 },
    ]);
  });
});

describe('splitNameAndNumber', () => {
  it('extracts trailing 3-10 digit numbers with optional # or - separator', () => {
    expect(splitNameAndNumber('Anthony Holloway 10025')).toEqual({ name: 'Anthony Holloway', number: '10025' });
    expect(splitNameAndNumber('Anthony Holloway #10025')).toEqual({ name: 'Anthony Holloway', number: '10025' });
    expect(splitNameAndNumber('Anthony Holloway - 10025')).toEqual({ name: 'Anthony Holloway', number: '10025' });
    expect(splitNameAndNumber('Braxten Fisher')).toEqual({ name: 'Braxten Fisher', number: '' });
    expect(splitNameAndNumber('John Doe 12')).toEqual({ name: 'John Doe 12', number: '' });
  });
});

describe('lineBelongsToRow', () => {
  const anthonyLine = { id: 'l1', employee_id: 'e-anthony', display_name: 'Anthony Holloway', provider_employee_number: '10025', pay_code_id: 'c1', task_label: 'Janitorial', pay_type: 'Hourly' };
  const otherLine = { id: 'l2', employee_id: 'e-other', display_name: 'Braxten Fisher', provider_employee_number: '10099', pay_code_id: 'c1', task_label: 'Lawn Care', pay_type: 'Hourly' };

  it('matches by number over name and ignores leading zeros', () => {
    expect(lineBelongsToRow(anthonyLine, { raw_name: 'Braxten Fisher', provider_employee_number: '010025' })).toBe(true);
    expect(lineBelongsToRow(otherLine, { raw_name: 'Braxten Fisher', provider_employee_number: '10025' })).toBe(false);
  });

  it('never falls back to name when an unknown employee number is present', () => {
    expect(lineBelongsToRow(anthonyLine, { raw_name: 'Anthony Holloway', provider_employee_number: '99999' })).toBe(false);
  });
});

describe('matchJobToLine', () => {
  const lines = [
    { id: 'line-task', employee_id: 'e1', display_name: 'Trevin Engesser', provider_employee_number: null, pay_code_id: 'c1', task_label: 'Shop Prep', pay_type: 'Hourly' },
    { id: 'line-wt', employee_id: 'e1', display_name: 'Trevin Engesser', provider_employee_number: null, pay_code_id: 'c2', task_label: 'General', pay_type: 'Hourly' },
    { id: 'line-desc', employee_id: 'e1', display_name: 'Trevin Engesser', provider_employee_number: null, pay_code_id: 'c3', task_label: 'Other', pay_type: 'Hourly' },
  ];
  const context = {
    aliases: new Map([[normalizeText('Custom Alias Job'), 'c3']]),
    workTypeNamesByCode: new Map([['c2', [normalizeText('Move Vehicle')]]]),
    descriptionByCode: new Map([['c3', normalizeText('Travel Time')]]),
  };

  it('matches in order: saved alias, then mapped work type, then task label, then E code description', () => {
    expect(matchJobToLine('  custom alias job ', lines, context)).toBe('line-desc');
    expect(matchJobToLine('SHOP PREP', lines, context)).toBe('line-task');
    expect(matchJobToLine('move vehicle', lines, context)).toBe('line-wt');
    expect(matchJobToLine('Travel Time', lines, context)).toBe('line-desc');
    expect(matchJobToLine('Unknown Job', lines, context)).toBeNull();
  });
});

describe('work type auto-creation and E-code classification', () => {
  const existing = [
    { id: 'wt-1', name: 'Move Vehicle' },
    { id: 'wt-2', name: 'Cars Washed' },
  ];
  const codes: Record<string, string> = { 'wt-1': 'c2' };

  it('matches existing work types ignoring case and extra spaces and creates each missing job once', () => {
    const missing = findMissingWorkTypeNames(
      ['  move   vehicle ', 'FedEx - Janitorial - FBLA', 'fedex - janitorial - fbla', 'ES&D   Lawn Care', 'ES&D Lawn Care', ''],
      existing,
    );
    expect(missing).toEqual(['FedEx - Janitorial - FBLA', 'ES&D Lawn Care']);
  });

  it('flags missing work types as new, unmapped existing work types as needs_ecode, and mapped work types as mapped', () => {
    expect(classifyImportJobWorkType('FedEx - Janitorial - FBLA', existing, codes).status).toBe('new');
    expect(classifyImportJobWorkType('  cars   washed ', existing, codes).status).toBe('needs_ecode');
    expect(classifyImportJobWorkType('MOVE VEHICLE', existing, codes)).toEqual({ status: 'mapped', workType: existing[0], payCodeId: 'c2' });
    expect(classifyImportJobWorkType('', existing, codes).status).toBe('none');
  });

  it('leaves an unmapped work type unmatched until an E-code is assigned, then resolves to the employee pay line', () => {
    const empLines = [
      { id: 'line-jan', employee_id: 'e1', display_name: 'Anthony Holloway', provider_employee_number: '10025', pay_code_id: 'c-jan', task_label: 'Janitorial', pay_type: 'Hourly' },
    ];
    const beforeMap = { aliases: new Map<string, string>(), workTypeNamesByCode: new Map<string, string[]>(), descriptionByCode: new Map<string, string>() };
    expect(matchJobToLine('FedEx - Janitorial - FBLA', empLines, beforeMap)).toBeNull();

    const afterMap = {
      aliases: new Map<string, string>(),
      workTypeNamesByCode: new Map([['c-jan', [normalizeText('FedEx - Janitorial - FBLA')]]]),
      descriptionByCode: new Map<string, string>(),
    };
    expect(matchJobToLine('FedEx - Janitorial - FBLA', empLines, afterMap)).toBe('line-jan');
  });
});

describe('filterImportedHoursForLine', () => {
  const lineA = { id: 'line-a', employee_id: 'e1', display_name: 'Trevin Engesser', provider_employee_number: null, pay_code_id: 'c1', task_label: 'Move Vehicle', pay_type: 'Hourly' };
  const lineB = { id: 'line-b', employee_id: 'e1', display_name: 'Trevin Engesser', provider_employee_number: null, pay_code_id: 'c2', task_label: 'Cars Washed', pay_type: 'Hourly' };

  it('routes matched job rows only to their assigned line and never spreads unmatched job rows', () => {
    const imports = [
      { employee_id: 'e1', employee_line_id: 'line-a', provider_employee_number: null, raw_name: 'Engesser, Trevin', task_label: 'Move Vehicle', hours: 31, ot_hours: 0 },
      { employee_id: 'e1', employee_line_id: null, provider_employee_number: null, raw_name: 'Engesser, Trevin', task_label: 'Unmapped Job', hours: 5, ot_hours: 0 },
    ];
    expect(filterImportedHoursForLine(lineA, imports).map(r => r.hours)).toEqual([31]);
    expect(filterImportedHoursForLine(lineB, imports)).toEqual([]);
  });

  it('still matches flat rows without a job label by employee name', () => {
    const imports = [
      { employee_id: null, employee_line_id: null, provider_employee_number: null, raw_name: 'Engesser, Trevin', task_label: '', hours: 40, ot_hours: 2 },
    ];
    expect(filterImportedHoursForLine(lineA, imports).map(r => r.hours)).toEqual([40]);
  });
});
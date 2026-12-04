/** Only draft weeks can be edited, regenerated, or have hours imported. */
export const isPeriodEditable = (status?: string | null) => status === 'draft';

/** Weekly Run shows only open (draft) weeks unless completed weeks are explicitly toggled on. */
export const visiblePayrollPeriods = <T extends { status: string }>(periods: T[], showCompleted: boolean): T[] =>
  showCompleted ? periods : periods.filter(period => isPeriodEditable(period.status));

export type ImportRowForCompletion = {
  employee_id?: string | null;
  employee_line_id: string | null;
  task_label?: string | null;
  provider_employee_number?: string | null;
};

/** True when an imported row still needs mapping (an unmapped job or an unknown employee #). */
export const isUnmappedImportRow = (row: ImportRowForCompletion) =>
  !row.employee_line_id && (Boolean((row.task_label || '').trim()) || (!row.employee_id && Boolean((row.provider_employee_number || '').trim())));

/** Counts imported rows that block marking a payroll week completed. */
export const countUnmappedImports = (rows: ImportRowForCompletion[]) => rows.filter(isUnmappedImportRow).length;

/** A week can be marked completed only when it is in draft and has no unmapped imports. */
export const canCompletePeriod = (status: string | null | undefined, unmappedCount: number) =>
  isPeriodEditable(status) && unmappedCount === 0;

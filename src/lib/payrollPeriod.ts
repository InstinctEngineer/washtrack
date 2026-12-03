/** Only draft weeks can be edited, regenerated, or have hours imported. */
export const isPeriodEditable = (status?: string | null) => status === 'draft';

/** Weekly Run shows only open (draft) weeks unless completed weeks are explicitly toggled on. */
export const visiblePayrollPeriods = <T extends { status: string }>(periods: T[], showCompleted: boolean): T[] =>
  showCompleted ? periods : periods.filter(period => isPeriodEditable(period.status));

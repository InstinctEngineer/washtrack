export type WorkLogForPayroll = {
  employee_id: string;
  quantity: number | string | null;
  work_item?: { rate_config?: { work_type_id?: string | null } | null } | null;
  direct_rc?: { work_type_id?: string | null } | null;
};

/** Totals logged work quantities by `${employee_id}|${pay_code_id}`, resolving work type from either the work item or the log's direct rate config. */
export const aggregateWorkLogTotals = (
  logs: WorkLogForPayroll[],
  codeByWorkType: Map<string, string>,
): Map<string, number> => {
  const totals = new Map<string, number>();
  for (const log of logs) {
    const workTypeId = log.work_item?.rate_config?.work_type_id ?? log.direct_rc?.work_type_id ?? null;
    if (!workTypeId) continue;
    const payCodeId = codeByWorkType.get(workTypeId);
    if (!payCodeId) continue;
    const key = `${log.employee_id}|${payCodeId}`;
    totals.set(key, (totals.get(key) || 0) + Number(log.quantity || 0));
  }
  return totals;
};

/** Picks the quantity for a payroll run line: hourly lines use logged hours for their mapped code when present, falling back to imported timecard hours. */
export const resolveLineQuantity = (
  payType: string,
  loggedTotal: number,
  importedHoursTotal: number,
): number => {
  const normalized = payType.trim().toLowerCase();
  if (normalized === 'salary') return 1;
  if (normalized === 'hourly') return loggedTotal > 0 ? loggedTotal : importedHoursTotal;
  return loggedTotal;
};
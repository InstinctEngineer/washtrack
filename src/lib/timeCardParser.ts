/** Parses timekeeping exports (flat or grouped "Time Card Summary" layouts) into per-job hour rows and matches each job to a payroll pay line. */

export type ParsedHoursRow = {
  raw_name: string;
  provider_employee_number: string;
  department: string;
  task_label: string;
  hours: number;
  ot_hours: number;
};

export type EmployeeTotalCheck = { raw_name: string; total_hours: number; job_hours: number };

export type ParsedTimeCard = { rows: ParsedHoursRow[]; mismatches: EmployeeTotalCheck[]; grouped: boolean };

export const normalizeText = (value: unknown) =>
  String(value ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Normalizes a work type or job name for duplicate checks: trims, collapses whitespace, and lowercases. */
export const normalizeWorkTypeName = (value: unknown) =>
  String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

export type WorkTypeRef = { id: string; name: string };
export type WorkTypeJobStatus = 'none' | 'new' | 'needs_ecode' | 'mapped';

/** Finds an existing work type matching a job name, ignoring case and extra spaces. */
export const findMatchingWorkType = (jobName: string | null | undefined, workTypes: WorkTypeRef[]): WorkTypeRef | undefined => {
  const key = normalizeWorkTypeName(jobName);
  if (!key) return undefined;
  const exact = workTypes.find(wt => normalizeWorkTypeName(wt.name) === key);
  if (exact) return exact;
  const loose = normalizeText(jobName);
  return loose ? workTypes.find(wt => normalizeText(wt.name) === loose) : undefined;
};

/** Returns unique trimmed job names that do not match any existing work type (ignoring case and extra spaces). */
export const findMissingWorkTypeNames = (jobNames: Array<string | null | undefined>, existingWorkTypes: Array<{ name: string }>): string[] => {
  const seen = new Set(existingWorkTypes.map(wt => normalizeWorkTypeName(wt.name)).filter(Boolean));
  const seenLoose = new Set(existingWorkTypes.map(wt => normalizeText(wt.name)).filter(Boolean));
  const missing: string[] = [];
  for (const raw of jobNames) {
    const clean = String(raw ?? '').trim().replace(/\s+/g, ' ');
    const key = normalizeWorkTypeName(clean);
    const loose = normalizeText(clean);
    if (!key || seen.has(key) || (loose && seenLoose.has(loose))) continue;
    seen.add(key);
    if (loose) seenLoose.add(loose);
    missing.push(clean);
  }
  return missing;
};

/** Classifies a job name against existing work types and their assigned E-codes. */
export const classifyImportJobWorkType = (
  jobName: string | null | undefined,
  workTypes: WorkTypeRef[],
  workTypeCodes: Record<string, string>,
): { status: WorkTypeJobStatus; workType?: WorkTypeRef; payCodeId?: string } => {
  if (!normalizeWorkTypeName(jobName)) return { status: 'none' };
  const workType = findMatchingWorkType(jobName, workTypes);
  if (!workType) return { status: 'new' };
  const payCodeId = workTypeCodes[workType.id];
  if (!payCodeId) return { status: 'needs_ecode', workType };
  return { status: 'mapped', workType, payCodeId };
};

/** Normalizes an employee number for matching (trims and strips leading zeros on all-digit IDs). */
export const normalizeEmployeeNumber = (value: unknown): string => {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) return '';
  return /^\d+$/.test(trimmed) ? trimmed.replace(/^0+(?=\d)/, '') : trimmed.toLowerCase();
};

/** Splits a trailing 3–10 digit employee number (with optional # or -) off a name cell, e.g. "Anthony Holloway 10025". */
export const splitNameAndNumber = (text: string): { name: string; number: string } => {
  const trimmed = text.trim();
  const match = trimmed.match(/^(.*?)(?:\s*[-\s]\s*#?|\s*#)(\d{3,10})$/);
  if (!match || !match[1].trim()) return { name: trimmed, number: '' };
  return { name: match[1].trim(), number: match[2] };
};

const EMPLOYEE_HEADERS = ['employee', 'employee name', 'name', 'employee full name'];
const NUMBER_HEADERS = ['employee number', 'employee', 'employee id', 'employee number id', 'id', 'emp', 'emp id'].map(normalizeText);
const JOB_HEADERS = ['job', 'task', 'task label', 'location', 'job name', 'work type'];
const TEAM_HEADERS = ['team', 'department', 'dept'];
const REGULAR_HEADERS = ['regular hours', 'regular hrs', 'reg hrs', 'reg hours', 'regular'];
const HOURS_HEADERS = ['hours', 'hrs'];
const PAID_HEADERS = ['paid hrs', 'paid hours', 'total hours', 'total hrs'];
const OT_HEADERS = ['ot', 'ot hrs', 'ot hours', 'overtime', 'overtime hours', 'overtime hrs', 'e02 ot hours'];

const findColumn = (header: string[], names: string[]) => {
  const wanted = names.map(normalizeText);
  return header.findIndex(cell => wanted.includes(cell));
};

/** Reads a number from a cell, accepting "8.5", "1,234.5" and "8:30" (hours:minutes). */
export const parseHoursValue = (value: unknown): number => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const text = String(value ?? '').trim().replace(/,/g, '');
  if (!text) return 0;
  const clock = text.match(/^(\d+):(\d{1,2})$/);
  if (clock) return Number(clock[1]) + Number(clock[2]) / 60;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : 0;
};

const round2 = (value: number) => Math.round(value * 100) / 100;
const isTotalLabel = (value: string) => /^(grand |report |company )?totals?\b/.test(normalizeText(value));

/** Locates the header row (skipping report title rows) and splits grouped employee/job rows into one row per job. */
export const parseTimeCardRows = (rows: unknown[][]): ParsedTimeCard => {
  const empty: ParsedTimeCard = { rows: [], mismatches: [], grouped: false };
  const headerIndex = rows.slice(0, 40).findIndex(row => {
    const header = (row || []).map(normalizeText);
    const hasEmployee = findColumn(header, EMPLOYEE_HEADERS) >= 0;
    const hasHours = [REGULAR_HEADERS, HOURS_HEADERS, PAID_HEADERS].some(names => findColumn(header, names) >= 0);
    return hasEmployee && hasHours;
  });
  if (headerIndex < 0) return empty;

  const header = (rows[headerIndex] || []).map(normalizeText);
  const nameCol = findColumn(header, EMPLOYEE_HEADERS);
  const numberCol = header.findIndex((cell, index) => index !== nameCol && NUMBER_HEADERS.includes(cell));
  const jobCol = findColumn(header, JOB_HEADERS);
  const teamCol = findColumn(header, TEAM_HEADERS);
  const regularCol = findColumn(header, REGULAR_HEADERS);
  const hoursOnlyCol = findColumn(header, HOURS_HEADERS);
  const paidCol = findColumn(header, PAID_HEADERS);
  const otCol = findColumn(header, OT_HEADERS);
  const hoursCol = regularCol >= 0 ? regularCol : hoursOnlyCol >= 0 ? hoursOnlyCol : paidCol;
  const subtractOt = hoursCol === paidCol && otCol >= 0;

  const cell = (row: unknown[], index: number) => (index >= 0 ? String(row[index] ?? '').trim() : '');
  const readHours = (row: unknown[]) => {
    const ot = otCol >= 0 ? parseHoursValue(row[otCol]) : 0;
    const raw = parseHoursValue(row[hoursCol]);
    return { hours: round2(Math.max(0, subtractOt ? raw - ot : raw)), ot_hours: round2(ot) };
  };

  type Group = { summary: ParsedHoursRow; jobs: ParsedHoursRow[] };
  const groups: Group[] = [];
  const flatRows: ParsedHoursRow[] = [];
  let current: Group | null = null;

  for (const row of rows.slice(headerIndex + 1)) {
    if (!row || row.every(value => String(value ?? '').trim() === '')) continue;
    const name = cell(row, nameCol);
    const job = cell(row, jobCol);
    const team = cell(row, teamCol);
    const number = cell(row, numberCol);

    if (name) {
      if (isTotalLabel(name)) { current = null; continue; }
      const split = !number ? splitNameAndNumber(name) : { name, number };
      const base = { raw_name: split.name, provider_employee_number: split.number, department: team, task_label: job, ...readHours(row) };
      if (job) { flatRows.push(base); current = null; continue; }
      current = { summary: base, jobs: [] };
      groups.push(current);
      continue;
    }

    if (current && job && !isTotalLabel(job)) {
      current.jobs.push({
        raw_name: current.summary.raw_name,
        provider_employee_number: number || current.summary.provider_employee_number,
        department: team || current.summary.department,
        task_label: job,
        ...readHours(row),
      });
    }
  }

  const result: ParsedHoursRow[] = [...flatRows];
  const mismatches: EmployeeTotalCheck[] = [];
  let grouped = false;
  for (const group of groups) {
    if (group.jobs.length === 0) { result.push(group.summary); continue; }
    grouped = true;
    result.push(...group.jobs);
    const jobHours = round2(group.jobs.reduce((sum, job) => sum + job.hours + job.ot_hours, 0));
    const totalHours = round2(group.summary.hours + group.summary.ot_hours);
    if (totalHours > 0 && Math.abs(jobHours - totalHours) > 0.01) mismatches.push({ raw_name: group.summary.raw_name, total_hours: totalHours, job_hours: jobHours });
  }

  return { rows: result.filter(row => row.raw_name || row.provider_employee_number), mismatches, grouped };
};

/** "Smith, John A" → ["smith john a", "john a smith", "john smith"]; "John Smith" → ["john smith"]. */
export const nameVariants = (raw: string): string[] => {
  const variants = new Set<string>();
  const plain = normalizeText(raw);
  if (plain) variants.add(plain);
  if (raw.includes(',')) {
    const [last, rest] = raw.split(',', 2).map(part => normalizeText(part));
    if (last && rest) {
      variants.add(`${rest} ${last}`);
      const first = rest.split(' ')[0];
      variants.add(`${first} ${last}`);
    }
  }
  const words = plain.split(' ');
  if (words.length > 2) variants.add(`${words[0]} ${words[words.length - 1]}`);
  return [...variants];
};

export type MatchableLine = {
  id: string;
  employee_id: string | null;
  display_name: string;
  provider_employee_number: string | null;
  pay_code_id: string;
  task_label: string;
  pay_type: string;
};

/** True when a pay line belongs to the employee named/numbered on the imported row. */
export const lineBelongsToRow = (line: MatchableLine, row: { raw_name: string; provider_employee_number?: string | null; employee_id?: string | null }) => {
  if (row.employee_id && line.employee_id === row.employee_id) return true;
  const number = normalizeEmployeeNumber(row.provider_employee_number);
  if (number) {
    const lineNumber = normalizeEmployeeNumber(line.provider_employee_number);
    return Boolean(lineNumber && lineNumber === number);
  }
  const rowNames = nameVariants(row.raw_name);
  return nameVariants(line.display_name).some(name => rowNames.includes(name));
};

export type JobMatchContext = {
  /** normalized job name → pay code id (saved "remember" mappings) */
  aliases: Map<string, string>;
  /** pay code id → normalized work type names mapped to that code */
  workTypeNamesByCode: Map<string, string[]>;
  /** pay code id → normalized E code description */
  descriptionByCode: Map<string, string>;
};

/** Picks the employee's pay line for a job: saved mapping, then mapped work type E code, then task label, then E code description. */
export const matchJobToLine = (job: string, employeeLines: MatchableLine[], context: JobMatchContext): string | null => {
  const target = normalizeText(job);
  if (!target || employeeLines.length === 0) return null;
  const prefer = (lines: MatchableLine[]) => (lines.find(line => line.pay_type.trim().toLowerCase() === 'hourly') || lines[0])?.id ?? null;

  const aliasCode = context.aliases.get(target);
  if (aliasCode) {
    const byAlias = employeeLines.filter(line => line.pay_code_id === aliasCode);
    if (byAlias.length) return prefer(byAlias);
  }
  const byWorkType = employeeLines.filter(line => (context.workTypeNamesByCode.get(line.pay_code_id) || []).includes(target));
  if (byWorkType.length) return prefer(byWorkType);
  const byTask = employeeLines.filter(line => normalizeText(line.task_label) === target);
  if (byTask.length) return prefer(byTask);
  const byDescription = employeeLines.filter(line => context.descriptionByCode.get(line.pay_code_id) === target);
  if (byDescription.length) return prefer(byDescription);
  return null;
};

export type ImportedHoursRecord = {
  employee_id: string | null;
  employee_line_id: string | null;
  provider_employee_number: string | null;
  raw_name: string;
  task_label?: string | null;
  hours: number;
  ot_hours: number;
};

/** Picks which imported hour rows apply to a pay line: matched job rows apply only to their assigned line; unmatched job rows never spread; flat rows match by employee. */
export const filterImportedHoursForLine = (line: MatchableLine, importedHours: ImportedHoursRecord[]) =>
  importedHours.filter(item => {
    if (item.employee_line_id) return item.employee_line_id === line.id;
    if ((item.task_label || '').trim()) return false;
    return lineBelongsToRow(line, item);
  });
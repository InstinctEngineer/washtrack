import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { format } from 'date-fns';
import { AlertTriangle, ArrowRight, Loader2, Plus, RefreshCw, Trash2, Upload } from 'lucide-react';
import * as XLSX from 'xlsx';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { logAction } from '@/lib/activityLogger';
import { isPeriodEditable, isUnmappedImportRow } from '@/lib/payrollPeriod';
import { formatPayrollDate } from '@/lib/utils';
import { classifyImportJobWorkType, EmployeeTotalCheck, findMissingWorkTypeNames, JobMatchContext, lineBelongsToRow, matchJobToLine, nameVariants, normalizeEmployeeNumber, normalizeText, normalizeWorkTypeName, ParsedHoursRow, parseTimeCardRows, WorkTypeJobStatus } from '@/lib/timeCardParser';
import { usePayCodes, payCodeLabel } from '@/hooks/usePayCodes';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

type Employee = { id: string; name: string; employee_id: string | null };
type PayLine = { id: string; employee_id: string | null; display_name: string; provider_employee_number: string | null; pay_code_id: string; department: string; task_label: string; rate: number; pay_type: string; effective_date: string; end_date: string | null; is_active: boolean; sort_order: number; pay_code?: { id: string; code: string; department: string; default_pay_type: string } | null };
type Period = { id: string; period_start: string; period_end: string; check_date: string | null; status: string };
type WorkType = { id: string; name: string };
type JobAlias = { id: string; job_name: string; job_name_normalized: string; pay_code_id: string };
type ImportedRow = { id: string; employee_id: string | null; employee_line_id: string | null; raw_name: string; provider_employee_number: string | null; department: string | null; task_label: string | null; hours: number; ot_hours: number };
type MatchBasis = 'number' | 'name' | 'unknown_number' | 'unknown_name';
type PreviewRow = ParsedHoursRow & { employee_id: string | null; employee_line_id: string | null; matched_label: string | null; match_basis: MatchBasis; work_type_status: WorkTypeJobStatus };

type Props = {
  period: Period | null;
  openPeriods: Period[];
  onSelectPeriod: (period: Period) => void | Promise<void>;
  employees: Employee[];
  payLines: PayLine[];
  workTypes: WorkType[];
  workTypeCodes: Record<string, string>;
  working: boolean;
  setWorking: (working: boolean) => void;
  onGenerateRun: () => Promise<void>;
  onReloadSetup: () => Promise<void>;
  onImportsChanged: () => Promise<void>;
  onOpenWorkTypeCodes: (filter?: 'all' | 'mapped' | 'unmapped') => void;
  justCreatedWorkTypeKeys: Set<string>;
  onWorkTypesCreated: (keys: string[]) => void;
};

export default function PayrollHoursImportTab({ period, openPeriods, onSelectPeriod, employees, payLines, workTypes, workTypeCodes, working, setWorking, onGenerateRun, onReloadSetup, onImportsChanged, onOpenWorkTypeCodes, justCreatedWorkTypeKeys, onWorkTypesCreated }: Props) {
  const { user } = useAuth();
  const { payCodes, activePayCodes, payCodeById } = usePayCodes();
  const [hoursFile, setHoursFile] = useState<File | null>(null);
  const [aliases, setAliases] = useState<JobAlias[]>([]);
  const [importedRows, setImportedRows] = useState<ImportedRow[]>([]);
  const [preview, setPreview] = useState<{ rows: PreviewRow[]; mismatches: EmployeeTotalCheck[]; filename: string } | null>(null);
  const [rememberMapping, setRememberMapping] = useState(true);
  const [needsRegenerate, setNeedsRegenerate] = useState(false);
  const [pickedEmployees, setPickedEmployees] = useState<Record<string, string>>({});
  const [addTarget, setAddTarget] = useState<ImportedRow | null>(null);
  const [addForm, setAddForm] = useState({ employee_id: '', pay_code_id: '', department: '', task_label: '', rate: '0', pay_type: 'Hourly' });
  const resolvingRef = useRef(false);

  const editable = isPeriodEditable(period?.status);

  const loadAliases = useCallback(async () => {
    const { data, error } = await supabase.from('payroll_job_aliases').select('id, job_name, job_name_normalized, pay_code_id').order('job_name');
    if (!error) setAliases((data || []) as JobAlias[]);
  }, []);

  const loadImports = useCallback(async (periodId: string | undefined) => {
    if (!periodId) { setImportedRows([]); return; }
    const { data, error } = await supabase.from('payroll_hours_imports').select('id, employee_id, employee_line_id, raw_name, provider_employee_number, department, task_label, hours, ot_hours').eq('period_id', periodId).order('raw_name').order('task_label');
    if (!error) setImportedRows((data || []) as ImportedRow[]);
  }, []);

  useEffect(() => { void loadAliases(); }, [loadAliases]);
  useEffect(() => { setNeedsRegenerate(false); void loadImports(period?.id); }, [period?.id, loadImports]);

  const matchContext = useMemo<JobMatchContext>(() => {
    const aliasMap = new Map(aliases.map(item => [item.job_name_normalized, item.pay_code_id]));
    const wtByCode = new Map<string, string[]>();
    for (const wt of workTypes) {
      const codeId = workTypeCodes[wt.id];
      if (!codeId) continue;
      wtByCode.set(codeId, [...(wtByCode.get(codeId) || []), normalizeText(wt.name)]);
    }
    const descByCode = new Map(payCodes.filter(code => code.description).map(code => [code.id, normalizeText(code.description)]));
    return { aliases: aliasMap, workTypeNamesByCode: wtByCode, descriptionByCode: descByCode };
  }, [aliases, workTypes, workTypeCodes, payCodes]);

  const resolveEmployeeMatch = useCallback((row: { raw_name: string; provider_employee_number?: string | null; employee_id?: string | null }): { employee_id: string | null; empLines: PayLine[]; match_basis: MatchBasis } => {
    const num = normalizeEmployeeNumber(row.provider_employee_number);
    if (num) {
      const byLineNum = payLines.filter(line => normalizeEmployeeNumber(line.provider_employee_number) === num);
      if (byLineNum.length > 0) {
        const empId = byLineNum.find(line => line.employee_id)?.employee_id ?? null;
        const allLines = empId ? payLines.filter(line => line.employee_id === empId || normalizeEmployeeNumber(line.provider_employee_number) === num) : byLineNum;
        return { employee_id: empId, empLines: allLines, match_basis: 'number' };
      }
      const byWashTrackId = employees.find(emp => normalizeEmployeeNumber(emp.employee_id) === num);
      if (byWashTrackId) {
        return { employee_id: byWashTrackId.id, empLines: payLines.filter(line => line.employee_id === byWashTrackId.id), match_basis: 'number' };
      }
      return { employee_id: null, empLines: [], match_basis: 'unknown_number' };
    }
    const empLines = payLines.filter(line => lineBelongsToRow(line, row));
    const variants = nameVariants(row.raw_name);
    const employee_id = empLines.find(line => line.employee_id)?.employee_id ?? employees.find(emp => nameVariants(emp.name).some(name => variants.includes(name)))?.id ?? null;
    return { employee_id, empLines, match_basis: employee_id || empLines.length > 0 ? 'name' : 'unknown_name' };
  }, [employees, payLines]);

  // Auto-resolve previously unmatched rows when work type E-codes, pay lines, or aliases are updated.
  useEffect(() => {
    if (!period || !editable || working || resolvingRef.current || importedRows.length === 0) return;
    const candidates = importedRows.filter(row => !row.employee_line_id && Boolean((row.task_label || '').trim()));
    if (candidates.length === 0) return;
    const updates: Array<{ id: string; employee_line_id: string; employee_id: string | null }> = [];
    for (const row of candidates) {
      const { employee_id, empLines, match_basis } = resolveEmployeeMatch(row);
      if (match_basis === 'unknown_number' || match_basis === 'unknown_name' || empLines.length === 0) continue;
      const lineId = matchJobToLine(row.task_label || '', empLines, matchContext);
      if (lineId) updates.push({ id: row.id, employee_line_id: lineId, employee_id: employee_id ?? row.employee_id });
    }
    if (updates.length === 0) return;
    resolvingRef.current = true;
    void (async () => {
      try {
        const results = await Promise.all(
          updates.map(u => supabase.from('payroll_hours_imports').update({ employee_line_id: u.employee_line_id, employee_id: u.employee_id }).eq('id', u.id)),
        );
        if (results.some(r => r.error)) return;
        await loadImports(period.id);
        await onImportsChanged();
        setNeedsRegenerate(true);
        toast.success(`Matched ${updates.length} imported row${updates.length === 1 ? '' : 's'} from updated E-codes`);
      } finally {
        resolvingRef.current = false;
      }
    })();
  }, [period, editable, working, importedRows, matchContext, resolveEmployeeMatch, loadImports, onImportsChanged]);

  const preparePreview = async () => {
    if (!hoursFile || !period) { toast.error('Choose a file and pay period first'); return; }
    if (!editable) { toast.error('This week is completed. Reopen it to import hours.'); return; }
    setWorking(true);
    try {
      const workbook = XLSX.read(await hoursFile.arrayBuffer(), { type: 'array' });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json<unknown[]>(firstSheet, { header: 1, defval: '' });
      const parsed = parseTimeCardRows(rawRows);
      if (parsed.rows.length === 0) { toast.error('No employee rows were found in that file'); return; }
      const rows: PreviewRow[] = parsed.rows.map(row => {
        const { employee_id, empLines, match_basis } = resolveEmployeeMatch(row);
        const lineId = match_basis !== 'unknown_number' && match_basis !== 'unknown_name' && row.task_label ? matchJobToLine(row.task_label, empLines, matchContext) : null;
        const matched = lineId ? empLines.find(line => line.id === lineId) : undefined;
        const matched_label = matched ? `${matched.pay_code?.code || ''} · ${matched.task_label}` : null;
        const work_type_status = classifyImportJobWorkType(row.task_label, workTypes, workTypeCodes).status;
        return { ...row, employee_id, employee_line_id: lineId, matched_label, match_basis, work_type_status };
      });
      setPreview({ rows, mismatches: parsed.mismatches, filename: hoursFile.name });
    } catch (error) {
      console.error('Hours preview failed:', error);
      toast.error('Could not read that hours file');
    } finally {
      setWorking(false);
    }
  };

  const confirmImport = async () => {
    if (!preview || !period || !editable) return;
    setWorking(true);
    try {
      let createdCount = 0;
      if (previewMissingWorkTypes.length > 0) {
        const { data: allWorkTypes, error: wtFetchError } = await supabase.from('work_types').select('id, name');
        if (wtFetchError) throw wtFetchError;
        const toInsert = findMissingWorkTypeNames(previewMissingWorkTypes, (allWorkTypes || []) as Array<{ name: string }>);
        if (toInsert.length > 0) {
          const { error: wtInsertError } = await supabase.from('work_types').insert(
            toInsert.map(name => ({ name, rate_type: 'hourly', is_active: true, is_service: false })),
          );
          if (wtInsertError) throw wtInsertError;
          createdCount = toInsert.length;
          onWorkTypesCreated(toInsert.map(normalizeWorkTypeName));
          logAction('payroll_work_types_auto_created', period.id, { count: toInsert.length, names: toInsert });
        }
      }
      const { error } = await supabase.from('payroll_hours_imports').delete().eq('period_id', period.id);
      if (error) throw error;
      const payload = preview.rows.map(row => ({
        period_id: period.id, employee_id: row.employee_id, employee_line_id: row.employee_line_id,
        raw_name: row.raw_name, provider_employee_number: row.provider_employee_number || null,
        department: row.department || null, task_label: row.task_label || null,
        hours: row.hours, ot_hours: row.ot_hours, source_filename: preview.filename, imported_by: user?.id ?? null,
      }));
      const { error: insertError } = await supabase.from('payroll_hours_imports').insert(payload);
      if (insertError) throw insertError;
      const unmatched = preview.rows.filter(isUnmappedImportRow).length;
      setPreview(null);
      if (createdCount > 0) await onReloadSetup();
      await loadImports(period.id);
      const createdNote = createdCount > 0 ? `${createdCount} new work type${createdCount === 1 ? '' : 's'} created · ` : '';
      toast.success(unmatched > 0 ? `Imported ${payload.length} rows (${createdNote}${unmatched} needing E-code or assignment below)` : `Imported ${payload.length} hour rows`);
      await onGenerateRun();
    } catch (error) {
      console.error('Hours import failed:', error);
      toast.error('Could not import hours file');
    } finally {
      setWorking(false);
    }
  };

  const saveAliasIfWanted = async (jobName: string | null, payCodeId: string) => {
    const clean = (jobName || '').trim();
    const normalized = normalizeText(clean);
    if (!rememberMapping || !normalized) return;
    const { error } = await supabase.from('payroll_job_aliases').upsert({ job_name: clean, job_name_normalized: normalized, pay_code_id: payCodeId, created_by: user?.id ?? null }, { onConflict: 'job_name_normalized' });
    if (error) toast.error('Assigned the hours, but could not save the job mapping');
    else await loadAliases();
  };

  const assignRowToLine = async (row: ImportedRow, line: PayLine) => {
    if (!period || !editable) return;
    setWorking(true);
    const { error } = await supabase.from('payroll_hours_imports').update({ employee_line_id: line.id, employee_id: line.employee_id ?? row.employee_id }).eq('id', row.id);
    if (error) { setWorking(false); toast.error('Could not assign that job'); return; }
    await saveAliasIfWanted(row.task_label, line.pay_code_id);
    logAction('payroll_job_mapped', row.id, { period_id: period.id, raw_name: row.raw_name, job: row.task_label, pay_code_id: line.pay_code_id, employee_line_id: line.id, remembered: rememberMapping });
    await loadImports(period.id);
    await onImportsChanged();
    setNeedsRegenerate(true);
    setWorking(false);
    toast.success(`Assigned "${row.task_label}" to ${line.pay_code?.code || ''} · ${line.task_label}`);
  };

  const openAddLine = (row: ImportedRow) => {
    const empId = pickedEmployees[row.id] || row.employee_id || resolveEmployeeMatch(row).employee_id || '';
    setAddForm({ employee_id: empId, pay_code_id: '', department: row.department || '', task_label: row.task_label || '', rate: '0', pay_type: 'Hourly' });
    setAddTarget(row);
  };

  const saveNewPayLineAndAssign = async () => {
    if (!addTarget || !period || !editable) return;
    if (!addForm.employee_id || !addForm.pay_code_id || !addForm.department.trim() || !addForm.task_label.trim()) {
      toast.error('Complete employee, E code, department, and task');
      return;
    }
    const employee = employees.find(item => item.id === addForm.employee_id);
    const code = payCodeById[addForm.pay_code_id];
    if (!employee || !code) return;
    setWorking(true);
    const { data, error } = await supabase.from('payroll_employee_lines').insert({
      employee_id: employee.id, display_name: employee.name, provider_employee_number: addTarget.provider_employee_number || null,
      pay_code_id: code.id, department: addForm.department.trim(), task_label: addForm.task_label.trim(),
      rate: Math.max(0, Number(addForm.rate) || 0), pay_type: addForm.pay_type, effective_date: format(new Date(), 'yyyy-MM-dd'),
    }).select('*, pay_code:payroll_pay_codes(id, code, department, default_pay_type)').single();
    if (error || !data) { setWorking(false); toast.error('Could not create pay line'); return; }
    setAddTarget(null);
    await onReloadSetup();
    await assignRowToLine(addTarget, data as PayLine);
  };

  const removeAlias = async (alias: JobAlias) => {
    setWorking(true);
    const { error } = await supabase.from('payroll_job_aliases').delete().eq('id', alias.id);
    setWorking(false);
    if (error) toast.error('Could not remove saved mapping');
    else { setAliases(current => current.filter(item => item.id !== alias.id)); toast.success(`Removed mapping for "${alias.job_name}"`); }
  };

  const unmatchedRows = useMemo(() => importedRows.filter(isUnmappedImportRow), [importedRows]);
  const previewUnmatchedCount = useMemo(() => preview ? preview.rows.filter(isUnmappedImportRow).length : 0, [preview]);
  const previewMissingWorkTypes = useMemo(
    () => preview ? findMissingWorkTypeNames(preview.rows.filter(row => !row.employee_line_id && row.task_label).map(row => row.task_label), workTypes) : [],
    [preview, workTypes],
  );

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><Upload className="h-5 w-5" />Import Hours</CardTitle><CardDescription>Upload a Time Card Summary export (broken down by job) or a flat CSV/Excel hours file.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <div className="max-w-md space-y-2">
            <Label htmlFor="hours-week">Payroll week</Label>
            <Select value={period && editable ? period.id : ''} disabled={working} onValueChange={id => { const selected = openPeriods.find(item => item.id === id); if (selected) void onSelectPeriod(selected); }}>
              <SelectTrigger id="hours-week"><SelectValue placeholder="Select an open payroll week" /></SelectTrigger>
              <SelectContent>{openPeriods.map(item => <SelectItem key={item.id} value={item.id}>{formatPayrollDate(item.period_start)} – {formatPayrollDate(item.period_end)} · {item.status}</SelectItem>)}</SelectContent>
            </Select>
            {!period && <p className="text-sm text-muted-foreground">Select an open week before uploading hours.{openPeriods.length === 0 && ' Create one in Weekly Run first.'}</p>}
            {period && !editable && <p className="text-sm text-muted-foreground">This week is completed. Reopen it in Weekly Run or pick an open week before uploading hours.</p>}
          </div>
          <div className="rounded-md border border-dashed p-8 text-center">
            <Input aria-label="Hours file" type="file" accept=".csv,.xlsx,.xls" disabled={working} onInput={event => setHoursFile(event.currentTarget.files?.[0] || null)} onChange={event => setHoursFile(event.currentTarget.files?.[0] || null)} />
            <p className="mt-2 text-sm text-muted-foreground">{hoursFile ? hoursFile.name : 'Choose a CSV or Excel file'}</p>
          </div>
          <Button onClick={() => void preparePreview()} disabled={working || !hoursFile || !period || !editable}>{working ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}{working ? 'Reading file…' : `Upload Hours for ${period ? `${formatPayrollDate(period.period_start)} – ${formatPayrollDate(period.period_end)}` : 'selected week'}`}</Button>
        </CardContent>
      </Card>

      {needsRegenerate && period && editable && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
          <span>Job assignments changed. Run <strong>Generate Run</strong> to pull these hours into the payroll lines.</span>
          <Button size="sm" disabled={working} onClick={async () => { await onGenerateRun(); setNeedsRegenerate(false); }}><RefreshCw className="mr-2 h-4 w-4" />Generate Run</Button>
        </div>
      )}

      {period && unmatchedRows.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-lg">
              <span>Unmatched jobs · {unmatchedRows.length}</span>
              <div className="flex flex-wrap items-center gap-3">
                <Button size="sm" variant="outline" onClick={() => onOpenWorkTypeCodes('unmapped')}>
                  Map E-codes
                  <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                </Button>
                {editable && (
                  <label className="flex cursor-pointer items-center gap-2 text-sm font-normal">
                    <Checkbox checked={rememberMapping} onCheckedChange={checked => setRememberMapping(checked === true)} />
                    Remember for future imports
                  </label>
                )}
              </div>
            </CardTitle>
            <CardDescription>{editable ? 'Map new or uncoded work types on Work Type Codes, or pick/add an employee pay line below.' : 'This week is completed. Reopen it in Weekly Run to assign unmatched jobs.'}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-auto">
              <Table className="min-w-[880px]">
                <TableHeader><TableRow><TableHead>Employee</TableHead><TableHead>Employee #</TableHead><TableHead>Job</TableHead><TableHead>Team</TableHead><TableHead>Hours</TableHead><TableHead>Assign to pay line</TableHead></TableRow></TableHeader>
                <TableBody>
                  {unmatchedRows.map(row => {
                    const unknownNumber = !row.employee_id && Boolean((row.provider_employee_number || '').trim());
                    const chosenEmployeeId = pickedEmployees[row.id] || row.employee_id || '';
                    const matchedByNameLines = unknownNumber ? [] : payLines.filter(line => lineBelongsToRow(line, row));
                    const unknownEmployee = unknownNumber || (!row.employee_id && matchedByNameLines.length === 0);
                    const empLines = chosenEmployeeId ? payLines.filter(line => line.employee_id === chosenEmployeeId) : unknownEmployee ? [] : matchedByNameLines;
                    const wtInfo = classifyImportJobWorkType(row.task_label, workTypes, workTypeCodes);
                    const isJustCreated = Boolean(row.task_label) && justCreatedWorkTypeKeys.has(normalizeWorkTypeName(row.task_label));
                    return (
                      <TableRow key={row.id}>
                        <TableCell>
                          <div>{row.raw_name}</div>
                          {unknownNumber && <span className="mt-1 inline-block rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">Unknown employee #</span>}
                          {!unknownNumber && unknownEmployee && <span className="mt-1 inline-block rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">Unknown employee</span>}
                        </TableCell>
                        <TableCell>{row.provider_employee_number || '—'}</TableCell>
                        <TableCell className="font-medium">
                          <div>{row.task_label || '—'}</div>
                          {(wtInfo.status === 'new' || (wtInfo.status === 'needs_ecode' && isJustCreated)) && (
                            <span className="mt-1 inline-block rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">New work type – needs E-code</span>
                          )}
                          {wtInfo.status === 'needs_ecode' && !isJustCreated && (
                            <span className="mt-1 inline-block rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">Needs E-code</span>
                          )}
                        </TableCell>
                        <TableCell>{row.department || '—'}</TableCell>
                        <TableCell>{row.hours}{row.ot_hours > 0 ? ` (+${row.ot_hours} OT)` : ''}</TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-2">
                            {unknownEmployee && (
                              <select aria-label={`Employee for ${row.raw_name} ${row.task_label || ''}`} className="h-9 w-48 rounded-md border bg-background px-2 text-sm" disabled={!editable || working} value={chosenEmployeeId} onChange={event => setPickedEmployees(current => ({ ...current, [row.id]: event.target.value }))}>
                                <option value="">Choose employee…</option>
                                {employees.map(emp => <option key={emp.id} value={emp.id}>{emp.name}</option>)}
                              </select>
                            )}
                            <select aria-label={`Assign ${row.raw_name} ${row.task_label}`} className="h-9 w-64 rounded-md border bg-background px-2 text-sm" disabled={!editable || working} defaultValue="" onChange={event => { const line = empLines.find(item => item.id === event.target.value); if (line) void assignRowToLine(row, line); }}>
                              <option value="">{unknownEmployee && !chosenEmployeeId ? 'Pick an employee first…' : empLines.length ? 'Choose pay line…' : 'No pay lines for employee'}</option>
                              {empLines.map(line => <option key={line.id} value={line.id}>{line.pay_code?.code || ''} · {line.task_label} ({line.pay_type})</option>)}
                            </select>
                            <Button size="sm" variant="outline" disabled={!editable || working} onClick={() => openAddLine(row)}><Plus className="mr-1 h-3.5 w-3.5" />Add pay line</Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle className="text-lg">Saved job mappings · {aliases.length}</CardTitle><CardDescription>Timekeeping job names automatically matched to an E code on future imports.</CardDescription></CardHeader>
        <CardContent>
          {aliases.length === 0 ? <p className="text-sm text-muted-foreground">No saved job mappings yet. Assigning an unmatched job with "Remember for future imports" checked adds it here.</p> : (
            <div className="overflow-auto">
              <Table className="min-w-[520px]">
                <TableHeader><TableRow><TableHead>Job name</TableHead><TableHead>E code</TableHead><TableHead /></TableRow></TableHeader>
                <TableBody>
                  {aliases.map(alias => {
                    const code = payCodeById[alias.pay_code_id];
                    return (
                      <TableRow key={alias.id}>
                        <TableCell className="font-medium">{alias.job_name}</TableCell>
                        <TableCell>{code ? payCodeLabel(code) : alias.pay_code_id}</TableCell>
                        <TableCell className="text-right"><Button size="sm" variant="ghost" disabled={working} onClick={() => void removeAlias(alias)}><Trash2 className="h-4 w-4" /></Button></TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!preview} onOpenChange={open => { if (!open && !working) setPreview(null); }}>
        <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Preview hours import</DialogTitle>
            <DialogDescription>
              {preview
                ? `${preview.filename} · ${preview.rows.length} row${preview.rows.length === 1 ? '' : 's'} · ${preview.rows.length - previewUnmatchedCount} matched · ${previewUnmatchedCount} unmatched${previewMissingWorkTypes.length > 0 ? ` · ${previewMissingWorkTypes.length} new work type${previewMissingWorkTypes.length === 1 ? '' : 's'} will be created` : ''}`
                : ''}
            </DialogDescription>
          </DialogHeader>
          {preview && preview.mismatches.length > 0 && (
            <div className="space-y-1 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
              <p className="flex items-center gap-2 font-medium"><AlertTriangle className="h-4 w-4" />Job hours do not match the employee total row:</p>
              {preview.mismatches.map(item => <p key={item.raw_name}>{item.raw_name}: jobs add up to {item.job_hours} hrs vs total row {item.total_hours} hrs</p>)}
            </div>
          )}
          {preview && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-md border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">Match guide:</span>
              <span><strong className="text-foreground">E-Code · Job</strong> = auto-fills that pay line</span>
              <span><span className="whitespace-nowrap rounded-full bg-amber-500/15 px-1.5 py-0.5 font-medium text-amber-700 dark:text-amber-400">New work type – needs E-code</span> = created on import, map E-code after</span>
              <span><span className="whitespace-nowrap rounded-full bg-destructive/10 px-1.5 py-0.5 font-medium text-destructive">Needs E-code</span> = existing work type has no E-code yet</span>
              <span><span className="whitespace-nowrap rounded-full bg-destructive/10 px-1.5 py-0.5 font-medium text-destructive">Unmatched job</span> = employee has no pay line for this E-code</span>
              <span><span className="whitespace-nowrap rounded-full bg-destructive/10 px-1.5 py-0.5 font-medium text-destructive">Unknown employee / #</span> = employee or ID not found in system</span>
              <span><span className="whitespace-nowrap rounded-full bg-amber-500/15 px-1.5 py-0.5 font-medium text-amber-700 dark:text-amber-400">Matched by name (no ID)</span> = no ID in file, matched by name</span>
            </div>
          )}
          {preview && (
            <div className="overflow-auto">
              <Table className="min-w-[740px]">
                <TableHeader><TableRow><TableHead>Employee</TableHead><TableHead>Employee #</TableHead><TableHead>Job</TableHead><TableHead>Team</TableHead><TableHead>Hours</TableHead><TableHead>Pay Line Match</TableHead></TableRow></TableHeader>
                <TableBody>
                  {preview.rows.map((row, index) => (
                    <TableRow key={`${row.raw_name}-${row.task_label}-${index}`}>
                      <TableCell>{row.raw_name}</TableCell>
                      <TableCell>{row.provider_employee_number || '—'}</TableCell>
                      <TableCell>{row.task_label || '—'}</TableCell>
                      <TableCell>{row.department || '—'}</TableCell>
                      <TableCell>{row.hours}{row.ot_hours > 0 ? ` (+${row.ot_hours} OT)` : ''}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {row.match_basis === 'unknown_number' ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span className="cursor-help whitespace-nowrap rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">Unknown employee #</span>
                              </TooltipTrigger>
                              <TooltipContent>Employee # &ldquo;{row.provider_employee_number}&rdquo; was not found in Pay Rates or Users. You can pick the employee after importing.</TooltipContent>
                            </Tooltip>
                          ) : row.match_basis === 'unknown_name' ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span className="cursor-help whitespace-nowrap rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">Unknown employee</span>
                              </TooltipTrigger>
                              <TooltipContent>No employee # in file and &ldquo;{row.raw_name}&rdquo; did not match any employee. You can assign this row after importing.</TooltipContent>
                            </Tooltip>
                          ) : row.matched_label ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span className="cursor-help text-sm">{row.matched_label}</span>
                              </TooltipTrigger>
                              <TooltipContent>Matched — these hours will fill this pay line on the Weekly Run.</TooltipContent>
                            </Tooltip>
                          ) : row.task_label ? (
                            row.work_type_status === 'new' ? (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <span className="cursor-help whitespace-nowrap rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">New work type – needs E-code</span>
                                </TooltipTrigger>
                                <TooltipContent>No work type matches &ldquo;{row.task_label}&rdquo;. Confirming creates an hourly work type — map its E-code on Work Type Codes.</TooltipContent>
                              </Tooltip>
                            ) : row.work_type_status === 'needs_ecode' ? (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <span className="cursor-help whitespace-nowrap rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">Needs E-code</span>
                                </TooltipTrigger>
                                <TooltipContent>Work type &ldquo;{row.task_label}&rdquo; exists but has no E-code yet. Map its E-code on Work Type Codes.</TooltipContent>
                              </Tooltip>
                            ) : (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <span className="cursor-help whitespace-nowrap rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">Unmatched job</span>
                                </TooltipTrigger>
                                <TooltipContent>Work type &ldquo;{row.task_label}&rdquo; has an E-code, but this employee has no pay line for it. Assign or add a pay line under Unmatched jobs.</TooltipContent>
                              </Tooltip>
                            )
                          ) : (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span className="cursor-help text-xs text-muted-foreground">Employee total</span>
                              </TooltipTrigger>
                              <TooltipContent>Employee summary row with no individual job breakdown.</TooltipContent>
                            </Tooltip>
                          )}
                          {row.match_basis === 'name' && (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span className="cursor-help whitespace-nowrap rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">Matched by name (no ID)</span>
                              </TooltipTrigger>
                              <TooltipContent>No employee # was in the file, so this employee was matched by name instead of ID #.</TooltipContent>
                            </Tooltip>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" disabled={working} onClick={() => setPreview(null)}>Cancel</Button>
            <Button disabled={working} onClick={() => void confirmImport()}>{working ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}Confirm & Import</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!addTarget} onOpenChange={open => { if (!open && !working) setAddTarget(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Add pay line for "{addTarget?.task_label}"</DialogTitle><DialogDescription>Creates a recurring pay line and assigns these imported hours to it.</DialogDescription></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1 sm:col-span-2"><Label>Employee</Label><select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={addForm.employee_id} onChange={event => setAddForm({ ...addForm, employee_id: event.target.value })}><option value="">Choose employee</option>{employees.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
            <div className="space-y-1 sm:col-span-2"><Label>E code</Label><select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={addForm.pay_code_id} onChange={event => { const code = payCodeById[event.target.value]; setAddForm({ ...addForm, pay_code_id: event.target.value, department: code?.department || addForm.department, pay_type: code?.default_pay_type || addForm.pay_type }); }}><option value="">Choose E code</option>{activePayCodes.map(code => <option key={code.id} value={code.id}>{payCodeLabel(code)}</option>)}</select></div>
            <div className="space-y-1"><Label>Department</Label><Input value={addForm.department} onChange={event => setAddForm({ ...addForm, department: event.target.value })} /></div>
            <div className="space-y-1"><Label>Task / job label</Label><Input value={addForm.task_label} onChange={event => setAddForm({ ...addForm, task_label: event.target.value })} /></div>
            <div className="space-y-1"><Label>Rate</Label><Input type="number" min="0" step="0.01" value={addForm.rate} onChange={event => setAddForm({ ...addForm, rate: event.target.value })} /></div>
            <div className="space-y-1"><Label>Type</Label><select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={addForm.pay_type} onChange={event => setAddForm({ ...addForm, pay_type: event.target.value })}>{['Hourly', 'Unit', 'Salary'].map(option => <option key={option}>{option}</option>)}</select></div>
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={working} onClick={() => setAddTarget(null)}>Cancel</Button>
            <Button disabled={working} onClick={() => void saveNewPayLineAndAssign()}>Save & Assign</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
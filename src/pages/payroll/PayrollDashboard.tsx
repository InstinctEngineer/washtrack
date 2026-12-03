import { useCallback, useEffect, useMemo, useState } from 'react';
import { addDays, format, startOfWeek } from 'date-fns';
import { CalendarRange, CheckCircle2, Download, Loader2, Lock, Plus, RefreshCw, Search, Unlock, Upload, Wallet } from 'lucide-react';
import { resolveWeekEnd } from '@/lib/weekEnd';
import { logAction } from '@/lib/activityLogger';
import { useAuth } from '@/contexts/AuthContext';
import { isPeriodEditable, visiblePayrollPeriods } from '@/lib/payrollPeriod';
import { aggregateWorkLogTotals, resolveLineQuantity, WorkLogForPayroll } from '@/lib/payrollTotals';
import * as XLSX from 'xlsx';
import { toast } from 'sonner';
import { Layout } from '@/components/Layout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { supabase } from '@/integrations/supabase/client';
import { buildPayrollWorkbook, downloadPayrollWorkbook, PayrollExportLine } from '@/lib/payrollExport';
import PayrollProductionReport from './PayrollProductionReport';
import PayrollRateSheet from './PayrollRateSheet';
import PayrollPayCodes from './PayrollPayCodes';
import { usePayCodes, payCodeLabel } from '@/hooks/usePayCodes';

type Employee = { id: string; name: string; employee_id: string | null };
type PayLine = {
  id: string;
  employee_id: string | null;
  display_name: string;
  provider_employee_number: string | null;
  pay_code_id: string;
  department: string;
  task_label: string;
  rate: number;
  pay_type: string;
  effective_date: string;
  end_date: string | null;
  is_active: boolean;
  sort_order: number;
  pay_code?: { id: string; code: string; department: string; default_pay_type: string } | null;
};
type Period = { id: string; period_start: string; period_end: string; check_date: string | null; status: string };
type WorkType = { id: string; name: string };
type RunLine = PayrollExportLine & { id: string; period_id: string };

const payTypeOptions = ['Unit', 'Hourly', 'Salary'];
const asDateInput = (date: Date) => format(date, 'yyyy-MM-dd');
const mondayOf = (date: Date) => startOfWeek(date, { weekStartsOn: 1 });
const emptyLine = { employee_id: '', pay_code_id: '', department: '', task_label: '', provider_employee_number: '', rate: '0', pay_type: 'Unit', effective_date: asDateInput(new Date()) };


const parseHoursFile = async (file: File) => {
  const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' });
  const value = (row: Record<string, unknown>, names: string[]) => {
    const key = Object.keys(row).find(candidate => names.includes(candidate.trim().toLowerCase()));
    return key ? String(row[key] ?? '').trim() : '';
  };
  return rows.map(row => ({
    raw_name: value(row, ['name', 'employee', 'employee name', 'employee_name']),
    provider_employee_number: value(row, ['employee number', 'employee #', 'employee id', 'employee number/id', 'id']),
    department: value(row, ['department', 'dept']),
    task_label: value(row, ['task', 'task label', 'job', 'location']),
    hours: Number(value(row, ['hours', 'regular hours', 'hrs', 'regular hrs'])) || 0,
    ot_hours: Number(value(row, ['ot hours', 'overtime hours', 'ot', 'e02 ot hours'])) || 0,
  })).filter(row => row.raw_name || row.provider_employee_number);
};

const PayrollDashboard = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'run' | 'production' | 'lines' | 'codes' | 'ecodes' | 'hours'>('run');
  const [workTypes, setWorkTypes] = useState<WorkType[]>([]);
  const [workTypeCodes, setWorkTypeCodes] = useState<Record<string, string>>({});
  const [periodStart, setPeriodStart] = useState(asDateInput(mondayOf(new Date())));
  const [period, setPeriod] = useState<Period | null>(null);
  const [periods, setPeriods] = useState<Period[]>([]);
  const [runLines, setRunLines] = useState<RunLine[]>([]);
  const [payLines, setPayLines] = useState<PayLine[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [showPayLineForm, setShowPayLineForm] = useState(false);
  const [newLine, setNewLine] = useState(emptyLine);
  const [hoursFile, setHoursFile] = useState<File | null>(null);
  const { payCodes, activePayCodes, payCodeById } = usePayCodes();
  const [codeSearch, setCodeSearch] = useState('');
  const [codeFilter, setCodeFilter] = useState<'all' | 'mapped' | 'unmapped'>('all');

  const [endLocked, setEndLocked] = useState(true);
  const [customEnd, setCustomEnd] = useState<string | null>(null);
  const [weeksListOpen, setWeeksListOpen] = useState(true);
  const [showCompleted, setShowCompleted] = useState(false);

  const periodEnd = useMemo(() => resolveWeekEnd(periodStart, endLocked, customEnd), [periodStart, endLocked, customEnd]);
  const totalGross = useMemo(() => runLines.reduce((sum, line) => sum + line.rate * line.quantity + line.ot_hours * line.rate * 1.5, 0), [runLines]);
  const openPeriods = useMemo(() => periods.filter(item => isPeriodEditable(item.status)), [periods]);
  const completedCount = periods.length - openPeriods.length;
  const listedPeriods = useMemo(() => visiblePayrollPeriods(periods, showCompleted), [periods, showCompleted]);

  const loadSetup = useCallback(async () => {
    setLoading(true);
    const [employeesResult, linesResult, periodsResult, workTypesResult, mapsResult] = await Promise.all([
      supabase.from('users_safe_view').select('id, name, employee_id').eq('is_active', true).order('name'),
      supabase.from('payroll_employee_lines').select('*, pay_code:payroll_pay_codes(id, code, department, default_pay_type)').eq('is_active', true).order('display_name').order('sort_order'),
      supabase.from('payroll_periods').select('id, period_start, period_end, check_date, status').order('period_start', { ascending: false }).limit(20),
      supabase.from('work_types').select('id, name').eq('is_active', true).order('name'),
      supabase.from('payroll_work_type_map').select('work_type_id, pay_code_id').is('location_id', null),
    ]);
    const firstError = [employeesResult.error, linesResult.error, periodsResult.error, workTypesResult.error, mapsResult.error].find(Boolean);
    if (firstError) toast.error('Could not load payroll setup');
    setEmployees((employeesResult.data || []) as Employee[]);
    setPayLines((linesResult.data || []) as PayLine[]);
    setPeriods((periodsResult.data || []) as Period[]);
    setWorkTypes((workTypesResult.data || []) as WorkType[]);
    setWorkTypeCodes(Object.fromEntries(((mapsResult.data || []) as Array<{ work_type_id: string; pay_code_id: string }>).map(item => [item.work_type_id, item.pay_code_id])));
    setLoading(false);
  }, []);

  const loadRun = useCallback(async (selectedPeriod: Period | null) => {
    if (!selectedPeriod) {
      setRunLines([]);
      return;
    }
    const { data, error } = await supabase.from('payroll_run_lines').select('*').eq('period_id', selectedPeriod.id).order('sort_order').order('display_name');
    if (error) toast.error('Could not load payroll run');
    setRunLines((data || []) as RunLine[]);
  }, []);

  useEffect(() => { void loadSetup(); }, [loadSetup]);
  useEffect(() => { void loadRun(period); }, [period, loadRun]);

  const defaultCheckDate = (endDate: string) => asDateInput(addDays(new Date(`${endDate}T00:00:00`), 5));

  const selectPeriod = async (selected: Period) => {
    setPeriod(selected);
    setPeriodStart(selected.period_start);
    setWeeksListOpen(false);

    if (!selected.check_date) {
      const value = defaultCheckDate(selected.period_end);
      const { error } = await supabase.from('payroll_periods').update({ check_date: value }).eq('id', selected.id);
      if (!error) {
        setPeriod({ ...selected, check_date: value });
        setPeriods(current => current.map(item => (item.id === selected.id ? { ...item, check_date: value } : item)));
      }
    }
  };

  const createPeriod = async () => {
    setWorking(true);
    const existing = periods.find(item => item.period_start === periodStart);
    const checkDate = existing?.check_date || defaultCheckDate(periodEnd);
    const { data, error } = await supabase.from('payroll_periods').upsert({ period_start: periodStart, period_end: periodEnd, check_date: checkDate }, { onConflict: 'period_start' }).select().single();
    setWorking(false);
    if (error) { toast.error('Could not create pay period'); return; }
    setPeriod(data as Period);
    setWeeksListOpen(false);
    await loadSetup();

    toast.success('Pay period ready');
  };

  const setPeriodStatus = async (next: 'completed' | 'draft') => {
    if (!period) return;
    if (next === 'completed' && !window.confirm('Mark this week completed? No further edits to hours, notes or regeneration. You can reopen it later.')) return;
    const patch = next === 'completed' ? { status: 'completed', locked_at: new Date().toISOString(), locked_by: user?.id ?? null } : { status: 'draft', locked_at: null, locked_by: null };
    const { error } = await supabase.from('payroll_periods').update(patch).eq('id', period.id);
    if (error) { toast.error('Could not update the week'); return; }
    setPeriod({ ...period, status: next });
    setPeriods(current => current.map(item => item.id === period.id ? { ...item, status: next } : item));
    logAction(next === 'completed' ? 'payroll_week_completed' : 'payroll_week_reopened', period.id, { period_start: period.period_start, period_end: period.period_end });
    toast.success(next === 'completed' ? 'Week marked completed' : 'Week reopened');
  };

  const generateRun = async () => {
    if (!period) { toast.error('Create or select a pay period first'); return; }
    if (!isPeriodEditable(period.status)) { toast.error('This week is completed. Reopen it to regenerate.'); return; }
    setWorking(true);
    const activeLines = payLines.filter(line => line.is_active && line.effective_date <= period.period_end && (!line.end_date || line.end_date >= period.period_start));
    const [workLogsResult, mapsResult, hoursResult] = await Promise.all([
      supabase.from('work_logs').select('employee_id, quantity, work_item:work_items(rate_config:rate_configs(work_type_id)), direct_rc:rate_configs(work_type_id)').gte('work_date', period.period_start).lte('work_date', period.period_end),
      supabase.from('payroll_work_type_map').select('work_type_id, pay_code_id').is('location_id', null),
      supabase.from('payroll_hours_imports').select('employee_id, employee_line_id, provider_employee_number, raw_name, hours, ot_hours').eq('period_id', period.id),
    ]);
    if (workLogsResult.error || mapsResult.error || hoursResult.error) { setWorking(false); toast.error('Could not read payroll source data'); return; }

    const codeByWorkType = new Map(((mapsResult.data || []) as Array<{ work_type_id: string; pay_code_id: string }>).map(item => [item.work_type_id, item.pay_code_id]));
    const unitTotals = aggregateWorkLogTotals((workLogsResult.data || []) as WorkLogForPayroll[], codeByWorkType);
    const importedHours = (hoursResult.data || []) as Array<{ employee_id: string | null; employee_line_id: string | null; provider_employee_number: string | null; raw_name: string; hours: number; ot_hours: number }>;
    const rows = activeLines.map(line => {
      const hours = importedHours.filter(item => item.employee_line_id === line.id || (item.employee_id && item.employee_id === line.employee_id) || (item.provider_employee_number && item.provider_employee_number === line.provider_employee_number) || item.raw_name.trim().toLowerCase() === line.display_name.trim().toLowerCase());
      const isHourly = line.pay_type.trim().toLowerCase() === 'hourly';
      const loggedTotal = unitTotals.get(`${line.employee_id}|${line.pay_code_id}`) || 0;
      const importedHoursTotal = hours.reduce((sum, item) => sum + Number(item.hours || 0), 0);
      return {
        period_id: period.id, employee_line_id: line.id, employee_id: line.employee_id, notes: null,
        code: line.pay_code?.code || '', department: line.department, task_label: line.task_label,
        display_name: line.display_name, provider_employee_number: line.provider_employee_number, rate: line.rate,
        quantity: resolveLineQuantity(line.pay_type, loggedTotal, importedHoursTotal),
        ot_hours: isHourly ? hours.reduce((sum, item) => sum + Number(item.ot_hours || 0), 0) : 0,
        pay_type: line.pay_type, sort_order: line.sort_order || 0,
      };
    });
    const { error: deleteError } = await supabase.from('payroll_run_lines').delete().eq('period_id', period.id);
    if (deleteError) { setWorking(false); toast.error('Could not refresh payroll run'); return; }
    const { error } = rows.length ? await supabase.from('payroll_run_lines').insert(rows) : { error: null };
    setWorking(false);
    if (error) { toast.error('Could not generate payroll run'); return; }
    await loadRun(period);
    toast.success(`Generated ${rows.length} payroll lines`);
  };

  const updateRunLine = async (line: RunLine, field: 'quantity' | 'ot_hours' | 'notes', value: string) => {
    if (!isPeriodEditable(period?.status)) return;
    const numeric = field === 'notes' ? undefined : Math.max(0, Number(value) || 0);
    const update = field === 'notes' ? { notes: value } : { [field]: numeric };
    const { error } = await supabase.from('payroll_run_lines').update(update).eq('id', line.id);
    if (error) toast.error('Could not save payroll line');
    else setRunLines(current => current.map(item => item.id === line.id ? { ...item, ...update } : item));
  };


  const addPayLine = async () => {
    if (!newLine.employee_id || !newLine.pay_code_id || !newLine.department || !newLine.task_label) { toast.error('Complete the employee, code, department, and task'); return; }
    const employee = employees.find(item => item.id === newLine.employee_id);
    const code = payCodes.find(item => item.id === newLine.pay_code_id);
    if (!employee || !code) return;
    const { error } = await supabase.from('payroll_employee_lines').insert({
      employee_id: employee.id, display_name: employee.name, provider_employee_number: newLine.provider_employee_number || null,
      pay_code_id: code.id, department: newLine.department, task_label: newLine.task_label, rate: Number(newLine.rate) || 0,
      pay_type: newLine.pay_type, effective_date: newLine.effective_date,
    });
    if (error) { toast.error('Could not save pay line'); return; }
    setNewLine(emptyLine); setShowPayLineForm(false); await loadSetup(); toast.success('Pay line added');
  };

  const importHours = async () => {
    if (!hoursFile || !period) { toast.error('Choose a file and pay period first'); return; }
    if (!isPeriodEditable(period.status)) { toast.error('This week is completed. Reopen it to import hours.'); return; }
    setWorking(true);
    try {
      const parsedRows = await parseHoursFile(hoursFile);
      if (parsedRows.length === 0) { toast.error('No employee rows were found in that file'); return; }
      const { error } = await supabase.from('payroll_hours_imports').delete().eq('period_id', period.id);
      if (error) throw error;
      const { error: insertError } = await supabase.from('payroll_hours_imports').insert(parsedRows.map(row => ({ ...row, period_id: period.id, source_filename: hoursFile.name })));
      if (insertError) throw insertError;
      toast.success(`Imported ${parsedRows.length} hour rows`);
      await generateRun();
    } catch (error) {
      console.error('Hours import failed:', error);
      toast.error('Could not import hours file');
    } finally {
      setWorking(false);
    }
  };


  const setWorkTypeCode = async (workTypeId: string, payCodeId: string) => {
    const previous = workTypeCodes[workTypeId] || '';
    setWorkTypeCodes(current => ({ ...current, [workTypeId]: payCodeId }));
    const { error: deleteError } = await supabase.from('payroll_work_type_map').delete().eq('work_type_id', workTypeId).is('location_id', null);
    if (deleteError) { setWorkTypeCodes(current => ({ ...current, [workTypeId]: previous })); toast.error('Could not save the code'); return; }
    if (!payCodeId) return;
    const { error } = await supabase.from('payroll_work_type_map').insert({ work_type_id: workTypeId, location_id: null, pay_code_id: payCodeId });
    if (error) { setWorkTypeCodes(current => ({ ...current, [workTypeId]: previous })); toast.error('Could not save the code'); }
  };

  const unmappedCount = useMemo(() => workTypes.filter(type => !workTypeCodes[type.id]).length, [workTypes, workTypeCodes]);

  const visibleWorkTypes = useMemo(() => {
    const term = codeSearch.trim().toLowerCase();
    return workTypes.filter(type => {
      const assigned = workTypeCodes[type.id];
      if (codeFilter === 'mapped' && !assigned) return false;
      if (codeFilter === 'unmapped' && assigned) return false;
      if (!term) return true;
      const code = assigned ? payCodeById[assigned] : undefined;
      return `${type.name} ${code ? `${code.code} ${code.department} ${code.description || ''}` : ''}`.toLowerCase().includes(term);
    });
  }, [workTypes, workTypeCodes, codeSearch, codeFilter, payCodeById]);

  const exportWorkbook = async () => {
    if (!period || runLines.length === 0) { toast.error('Generate a payroll run before exporting'); return; }
    setWorking(true);
    const blob = await buildPayrollWorkbook(runLines, period.period_start, period.period_end, period.check_date);
    downloadPayrollWorkbook(blob, period.period_end);
    setWorking(false);
  };

  if (loading) return <Layout><div className="flex items-center justify-center py-24"><Loader2 className="h-6 w-6 animate-spin" /></div></Layout>;

  return (
    <Layout>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h1 className="flex items-center gap-3 text-3xl font-bold tracking-tight"><Wallet className="h-8 w-8" /> Payroll Worksheet</h1>
            <p className="mt-1 text-muted-foreground">Build the weekly Future Systems payroll file from unit work and imported hours.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => void loadSetup()}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button>
            <Button onClick={() => void exportWorkbook()} disabled={working || !period || runLines.length === 0}><Download className="mr-2 h-4 w-4" />Export XLSX</Button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 border-b pb-2">
          {([['run', 'Weekly Run'], ['production', 'Washer Production'], ['lines', 'Pay Rates'], ['codes', 'Work Type Codes'], ['ecodes', 'E Codes'], ['hours', 'Import Hours']] as const).map(([value, label]) => (
            <Button key={value} variant={activeTab === value ? 'default' : 'ghost'} size="sm" onClick={() => setActiveTab(value)}>{label}</Button>
          ))}
        </div>

        {activeTab === 'run' && <>
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><CalendarRange className="h-5 w-5" />Pay period</CardTitle><CardDescription>Weeks run Monday through Sunday. Create a week, generate its lines, then review it.</CardDescription></CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-2"><Label htmlFor="periodStart">Week starting</Label><Input id="periodStart" type="date" value={periodStart} onChange={event => setPeriodStart(asDateInput(mondayOf(new Date(`${event.target.value}T00:00:00`))))} /></div>
                <div className="space-y-2"><Label htmlFor="periodEnd">Week ending</Label><div className="flex gap-2"><Input id="periodEnd" type="date" value={periodEnd} min={periodStart} readOnly={endLocked} onChange={event => setCustomEnd(event.target.value || null)} /><Button type="button" variant="outline" size="icon" title={endLocked ? 'Unlock to pick a custom end date' : 'Lock back to the full week'} aria-label={endLocked ? 'Unlock week ending' : 'Lock week ending'} onClick={() => { if (endLocked) setCustomEnd(periodEnd); else setCustomEnd(null); setEndLocked(value => !value); }}>{endLocked ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}</Button></div>{!endLocked && <p className="text-xs text-muted-foreground">Custom range — resets to the full week when you leave or refresh.</p>}</div>
                <div className="space-y-2"><Label htmlFor="checkDate">Check date</Label><Input id="checkDate" type="date" disabled={!period} value={period?.check_date || ''} onChange={async event => { if (!period) return; const value = event.target.value || null; const { error } = await supabase.from('payroll_periods').update({ check_date: value }).eq('id', period.id); if (error) { toast.error('Could not save the check date'); return; } setPeriod({ ...period, check_date: value }); setPeriods(current => current.map(item => item.id === period.id ? { ...item, check_date: value } : item)); toast.success('Check date saved'); }} />{!period && <p className="text-xs text-muted-foreground">Create or open a week first.</p>}</div>
              </div>
              <div className="flex flex-wrap gap-2"><Button onClick={() => void createPeriod()} disabled={working}><Plus className="mr-2 h-4 w-4" />Create / Select Week</Button><Button variant="outline" onClick={() => void generateRun()} disabled={working || !period || !isPeriodEditable(period.status)}><RefreshCw className="mr-2 h-4 w-4" />Generate Run</Button></div>
              {periods.length > 0 && (weeksListOpen || !period ? (
                <div className="space-y-2">
                  {period && <div className="flex justify-end"><Button size="sm" variant="ghost" onClick={() => setWeeksListOpen(false)}>Collapse</Button></div>}
                  {listedPeriods.length > 0 ? (
                    <div className="overflow-auto"><Table><TableHeader><TableRow><TableHead>Week</TableHead><TableHead>Check Date</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader><TableBody>{listedPeriods.map(item => <TableRow key={item.id}><TableCell>{item.period_start} – {item.period_end}</TableCell><TableCell>{item.check_date || '—'}</TableCell><TableCell><span className={`rounded-full px-2 py-0.5 text-xs capitalize ${item.status === 'completed' ? 'bg-green-500/15 text-green-600' : 'bg-muted text-muted-foreground'}`}>{item.status}</span></TableCell><TableCell className="text-right"><Button size="sm" variant="ghost" onClick={() => selectPeriod(item)}>Open</Button></TableCell></TableRow>)}</TableBody></Table></div>
                  ) : (
                    <p className="text-sm text-muted-foreground">No open payroll weeks.</p>
                  )}
                  {completedCount > 0 && (
                    <div><Button size="sm" variant="ghost" onClick={() => setShowCompleted(value => !value)}>{showCompleted ? 'Hide completed' : `Show completed (${completedCount})`}</Button></div>
                  )}
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-3 rounded-md border px-3 py-2 text-sm">
                  <span className="font-medium">{period.period_start} – {period.period_end}</span>
                  <span className="text-muted-foreground">Check date {period.check_date || '—'}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs capitalize ${period.status === 'completed' ? 'bg-green-500/15 text-green-600' : 'bg-muted text-muted-foreground'}`}>{period.status}</span>
                  {showCompleted ? (
                    <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setWeeksListOpen(true)}>Show all weeks ({periods.length})</Button>
                  ) : openPeriods.length > 0 ? (
                    <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setWeeksListOpen(true)}>Show open weeks ({openPeriods.length})</Button>
                  ) : completedCount > 0 ? (
                    <Button size="sm" variant="ghost" className="ml-auto" onClick={() => { setShowCompleted(true); setWeeksListOpen(true); }}>Show completed ({completedCount})</Button>
                  ) : null}
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="flex flex-wrap items-center justify-between gap-2 text-lg"><span>Payroll lines {period && <span className="text-muted-foreground">· {runLines.length}</span>}</span><div className="flex flex-wrap items-center gap-2">{period && (isPeriodEditable(period.status) ? <Button variant="secondary" onClick={() => void setPeriodStatus('completed')}><CheckCircle2 className="mr-2 h-4 w-4" />Mark completed</Button> : <Button variant="outline" onClick={() => void setPeriodStatus('draft')}>Reopen week</Button>)}{period && !isPeriodEditable(period.status) && <span className="text-sm font-normal text-muted-foreground">This week is completed.</span>}</div></CardTitle><CardDescription>Every employee may have multiple rows — one for each code, task, or department.</CardDescription></CardHeader>
            <CardContent>
              {runLines.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">Create a week and generate a run to see payroll lines.</p> : <div className="overflow-auto"><Table className="min-w-[1050px]"><TableHeader><TableRow><TableHead>Notes</TableHead><TableHead>Code</TableHead><TableHead>Department</TableHead><TableHead>Task</TableHead><TableHead>Name</TableHead><TableHead>Employee #</TableHead><TableHead>Rate</TableHead><TableHead>Hrs / Units</TableHead><TableHead>OT Hours</TableHead><TableHead>Type</TableHead><TableHead>Gross</TableHead></TableRow></TableHeader><TableBody>{runLines.map(line => <TableRow key={line.id}><TableCell><Input className="w-28" value={line.notes || ''} onChange={event => void updateRunLine(line, 'notes', event.target.value)} disabled={!isPeriodEditable(period?.status)} /></TableCell><TableCell>{line.code}</TableCell><TableCell>{line.department}</TableCell><TableCell>{line.task_label}</TableCell><TableCell>{line.display_name}</TableCell><TableCell>{line.provider_employee_number || '—'}</TableCell><TableCell>${line.rate.toFixed(2)}</TableCell><TableCell><Input className="w-24" type="number" min="0" step="0.01" value={line.quantity} onChange={event => void updateRunLine(line, 'quantity', event.target.value)} disabled={!isPeriodEditable(period?.status)} /></TableCell><TableCell><Input className="w-24" type="number" min="0" step="0.01" value={line.ot_hours} onChange={event => void updateRunLine(line, 'ot_hours', event.target.value)} disabled={!isPeriodEditable(period?.status) || line.pay_type.trim().toLowerCase() !== 'hourly'} /></TableCell><TableCell>{line.pay_type}</TableCell><TableCell>${(line.rate * line.quantity + line.ot_hours * line.rate * 1.5).toFixed(2)}</TableCell></TableRow>)}</TableBody></Table><Separator className="my-4" /><div className="flex justify-end text-lg font-semibold">Total Gross: ${totalGross.toFixed(2)}</div></div>}
            </CardContent>
          </Card>
        </>}

        {activeTab === 'production' && <PayrollProductionReport periodStart={periodStart} />}

        {activeTab === 'lines' && <Card>
          <CardHeader><CardTitle className="flex items-center justify-between text-lg">Recurring Pay Lines <div className="flex flex-wrap gap-2"><Button size="sm" onClick={() => setShowPayLineForm(value => !value)}><Plus className="mr-2 h-4 w-4" />Add Pay Line</Button></div></CardTitle><CardDescription>Set up the rows that should appear for each employee in the Future Systems worksheet. Add or change E codes on the E Codes tab.</CardDescription></CardHeader>
          <CardContent className="space-y-4">
            {showPayLineForm && <div className="grid gap-3 rounded-md border p-4 md:grid-cols-4"><div className="space-y-1"><Label>Employee</Label><select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={newLine.employee_id} onChange={event => setNewLine({ ...newLine, employee_id: event.target.value })}><option value="">Choose employee</option>{employees.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div><div className="space-y-1"><Label>Pay code</Label><select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={newLine.pay_code_id} onChange={event => { const code = payCodeById[event.target.value]; setNewLine({ ...newLine, pay_code_id: event.target.value, department: code?.department || newLine.department, pay_type: code?.default_pay_type || newLine.pay_type }); }}><option value="">Choose code</option>{activePayCodes.map(code => <option key={code.id} value={code.id}>{payCodeLabel(code)}</option>)}</select></div><div className="space-y-1"><Label>Department</Label><Input value={newLine.department} onChange={event => setNewLine({ ...newLine, department: event.target.value })} /></div><div className="space-y-1"><Label>Task / location label</Label><Input value={newLine.task_label} onChange={event => setNewLine({ ...newLine, task_label: event.target.value })} /></div><div className="space-y-1"><Label>Future Systems employee #</Label><Input value={newLine.provider_employee_number} onChange={event => setNewLine({ ...newLine, provider_employee_number: event.target.value })} /></div><div className="space-y-1"><Label>Rate</Label><Input type="number" min="0" step="0.01" value={newLine.rate} onChange={event => setNewLine({ ...newLine, rate: event.target.value })} /></div><div className="space-y-1"><Label>Type</Label><select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={newLine.pay_type} onChange={event => setNewLine({ ...newLine, pay_type: event.target.value })}>{payTypeOptions.map(option => <option key={option}>{option}</option>)}</select></div><div className="space-y-1"><Label>Effective date</Label><Input type="date" value={newLine.effective_date} onChange={event => setNewLine({ ...newLine, effective_date: event.target.value })} /></div><div className="flex items-end gap-2 md:col-span-4"><Button onClick={() => void addPayLine()}>Save Pay Line</Button><Button variant="outline" onClick={() => setShowPayLineForm(false)}>Cancel</Button></div></div>}
            <p className="text-sm text-muted-foreground">Rates for recorded work fill in automatically in the table below. Use "Add Pay Line" only for pay that has no wash records behind it, such as salary or travel.</p>
          </CardContent>
        </Card>}

        {activeTab === 'lines' && <PayrollRateSheet key={payLines.length} />}

        {activeTab === 'codes' && <Card>
          <CardHeader>
            <CardTitle className="text-lg">Work Type Codes</CardTitle>
            <CardDescription>Each work type gets one Future Systems E code, everywhere it is used. {unmappedCount > 0 ? `${unmappedCount} work types still need a code.` : 'Every work type has a code.'}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[240px] flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input className="pl-9" placeholder="Search work type or E code" value={codeSearch} onChange={event => setCodeSearch(event.target.value)} />
              </div>
              <div className="flex gap-2">
                {(['all', 'mapped', 'unmapped'] as const).map(option => (
                  <Button key={option} size="sm" variant={codeFilter === option ? 'default' : 'outline'} onClick={() => setCodeFilter(option)}>
                    {option === 'all' ? 'All' : option === 'mapped' ? 'Has a code' : 'Needs a code'}
                  </Button>
                ))}
              </div>
              <span className="text-sm text-muted-foreground">{visibleWorkTypes.length} of {workTypes.length}</span>
            </div>
            <div className="overflow-auto">
              <Table className="min-w-[640px]">
                <TableHeader><TableRow><TableHead>Work Type</TableHead><TableHead>E Code</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
                <TableBody>
                  {visibleWorkTypes.map(type => (
                    <TableRow key={type.id}>
                      <TableCell>{type.name}</TableCell>
                      <TableCell>
                        <select className="h-10 w-56 rounded-md border bg-background px-3 text-sm" value={workTypeCodes[type.id] || ''} onChange={event => void setWorkTypeCode(type.id, event.target.value)}>
                          <option value="">Not assigned</option>
                          {activePayCodes.map(code => <option key={code.id} value={code.id}>{payCodeLabel(code)}</option>)}
                          {(() => { const assigned = workTypeCodes[type.id]; const code = assigned ? payCodeById[assigned] : undefined; return code && !code.is_active ? <option key={code.id} value={code.id}>{payCodeLabel(code)} (retired)</option> : null; })()}
                        </select>
                      </TableCell>
                      <TableCell>{workTypeCodes[type.id] ? <span className="text-sm text-muted-foreground">Mapped</span> : <span className="rounded-full bg-destructive/10 px-2 py-1 text-xs font-medium text-destructive">Needs a code</span>}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {visibleWorkTypes.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No work types match your search.</p>}
            </div>
          </CardContent>
        </Card>}

        {activeTab === 'ecodes' && <PayrollPayCodes />}

        {activeTab === 'hours' && <Card>
          <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><Upload className="h-5 w-5" />Import Hours</CardTitle><CardDescription>Upload the weekly CSV or Excel file from the outside timekeeping system. The final step will map its columns into hours and overtime.</CardDescription></CardHeader>
          <CardContent className="space-y-4">
            <div className="max-w-md space-y-2">
              <Label htmlFor="hours-week">Payroll week</Label>
              <Select value={period && isPeriodEditable(period.status) ? period.id : ''} disabled={working} onValueChange={id => { const selected = openPeriods.find(item => item.id === id); if (selected) void selectPeriod(selected); }}>
                <SelectTrigger id="hours-week"><SelectValue placeholder="Select an open payroll week" /></SelectTrigger>
                <SelectContent>{openPeriods.map(item => <SelectItem key={item.id} value={item.id}>{item.period_start} – {item.period_end} · {item.status}</SelectItem>)}</SelectContent>
              </Select>
              {!period && <p className="text-sm text-muted-foreground">Select an open week before uploading hours.{openPeriods.length === 0 && ' Create one in Weekly Run first.'}</p>}
              {period && !isPeriodEditable(period.status) && <p className="text-sm text-muted-foreground">This week is completed. Reopen it in Weekly Run or pick an open week before uploading hours.</p>}
            </div>
            <div className="rounded-md border border-dashed p-8 text-center">
              <Input aria-label="Hours file" type="file" accept=".csv,.xlsx,.xls" disabled={working} onInput={event => setHoursFile(event.currentTarget.files?.[0] || null)} onChange={event => setHoursFile(event.currentTarget.files?.[0] || null)} />
              <p className="mt-2 text-sm text-muted-foreground">{hoursFile ? hoursFile.name : 'Choose a CSV or Excel file'}</p>
            </div>
            <Button onClick={() => void importHours()} disabled={working || !hoursFile || !period || !isPeriodEditable(period.status)}>{working ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}{working ? 'Importing hours…' : `Upload Hours for ${period ? `${period.period_start} – ${period.period_end}` : 'selected week'}`}</Button>
            <p className="text-sm text-muted-foreground">Required mapping: employee name or employee number, regular hours, and optional E02 overtime hours.</p>
          </CardContent>
        </Card>}
      </div>
    </Layout>
  );
};

export default PayrollDashboard;

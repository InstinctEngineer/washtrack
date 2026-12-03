import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { format, subDays, addDays, isToday, isFuture, startOfDay, startOfWeek, parseISO, differenceInDays } from 'date-fns';
import { Layout } from '@/components/Layout';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { CutoffBanner } from '@/components/CutoffBanner';
import { WorkItemGrid, WorkItemWithDetails } from '@/components/WorkItemGrid';
import { LogWorkModal, RateConfigWithDetails } from '@/components/LogWorkModal';
import { CarsWashedWheelCard } from '@/components/CarsWashedWheelCard';
import { GuidedDemo } from '@/components/GuidedDemo';
import { AddVehicleModal } from '@/components/AddVehicleModal';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { AlertCircle, Clock, Truck, ChevronLeft, ChevronRight, CalendarDays, Send, X, Loader2, MessageSquare, AlertTriangle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { getCurrentCutoff } from '@/lib/cutoff';
import { isGpsOnlyNote } from '@/lib/gpsNotes';
import { cn } from '@/lib/utils';
import { useTableSort } from '@/hooks/useTableSort';
import { SortableTableHead } from '@/components/SortableTableHead';
import { TableToolbar, matchesSearch } from '@/components/TableToolbar';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

interface Location {
  id: string;
  name: string;
}

interface WorkLogWithDetails {
  id: string;
  work_date: string;
  quantity: number;
  notes: string | null;
  created_at: string;
  work_item_id: string | null;
  rate_config_id: string | null;
  work_item: {
    id: string;
    identifier: string;
    rate_config: {
      id: string;
      rate: number | null;
      frequency: string | null;
      work_type: { id: string; name: string; rate_type: string };
    };
  } | null;
  direct_rate_config: {
    id: string;
    rate: number | null;
    frequency: string | null;
    work_type: { id: string; name: string; rate_type: string };
  } | null;
}

interface PendingEntry {
  workItemId: string;
  identifier: string;
  workTypeName: string;
  quantity: number;
}

function parseLocalDate(dateStr: string): Date {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export default function EmployeeDashboard() {
  const { user, userLocations } = useAuth();
  const navigate = useNavigate();
  const [locations, setLocations] = useState<Location[]>([]);
  const [selectedLocationId, setSelectedLocationId] = useState<string>('');
  const [hourlyConfigs, setHourlyConfigs] = useState<RateConfigWithDetails[]>([]);
  const [recentLogs, setRecentLogs] = useState<WorkLogWithDetails[]>([]);
  const [loadingLocations, setLoadingLocations] = useState(true);
  const [loadingHourly, setLoadingHourly] = useState(false);
  const [loadingLogs, setLoadingLogs] = useState(false);
  
  // Date navigation state
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [cutoffDate, setCutoffDate] = useState<Date | null>(null);
  
  // Pending entries for batch submit
  const [pendingEntries, setPendingEntries] = useState<Map<string, PendingEntry>>(new Map());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [workNote, setWorkNote] = useState('');
  const [isSendingNote, setIsSendingNote] = useState(false);
  
  // Completed items (already logged today at this location by anyone)
  const [completedWorkItemIds, setCompletedWorkItemIds] = useState<Set<string>>(new Set());

  // Client-requested items for this week at this location
  const [requestedWorkItemIds, setRequestedWorkItemIds] = useState<Set<string>>(new Set());
  
  // Modal state (for hourly)
  const [selectedRateConfig, setSelectedRateConfig] = useState<RateConfigWithDetails | null>(null);
  const [isLogModalOpen, setIsLogModalOpen] = useState(false);
  
  // Add vehicle modal state
  const [addVehicleModalOpen, setAddVehicleModalOpen] = useState(false);
  const [addVehiclePreselectedType, setAddVehiclePreselectedType] = useState<string>('');
  const [vehicleRefreshKey, setVehicleRefreshKey] = useState(0);
  
  // Work type filter for recent entries
  const [filterWorkType, setFilterWorkType] = useState<string>('all');
  const [search, setSearch] = useState('');

  // Cars Washed scroll-wheel state
  const [carsWashedQty, setCarsWashedQty] = useState(0);
  const [savedCarsWashedQty, setSavedCarsWashedQty] = useState<number | null>(null);
  const [savedCarsWashedLogId, setSavedCarsWashedLogId] = useState<string | null>(null);
  
  // Comment modal state
  const [commentModalOpen, setCommentModalOpen] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [recentComments, setRecentComments] = useState<any[]>([]);
  const [commentReplies, setCommentReplies] = useState<Record<string, any[]>>({});
  
  // Submit button visibility tracking for glow effect
  const [isSubmitButtonVisible, setIsSubmitButtonVisible] = useState(false);
  const submitButtonRef = useRef<HTMLDivElement>(null);

  // Identify the Cars Washed rate config (now stored as 'hourly' rate_type)
  const carsWashedConfig = useMemo(
    () => hourlyConfigs.find(c => c.work_type.name.toLowerCase() === 'cars washed') || null,
    [hourlyConfigs]
  );
  const gridHourlyConfigs = useMemo(
    () => hourlyConfigs.filter(c => c.work_type.name.toLowerCase() !== 'cars washed'),
    [hourlyConfigs]
  );
  const carsWashedDirty =
    !!carsWashedConfig &&
    (savedCarsWashedQty !== null ? carsWashedQty !== savedCarsWashedQty : carsWashedQty > 0);
  

  // Fetch cutoff date
  useEffect(() => {
    getCurrentCutoff().then(setCutoffDate);
  }, []);

  // Has anything to submit?
  const hasPending = pendingEntries.size > 0 || carsWashedDirty;

  // Track submit button visibility for glow transition
  useEffect(() => {
    if (!submitButtonRef.current || !hasPending) {
      setIsSubmitButtonVisible(false);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsSubmitButtonVisible(entry.isIntersecting);
      },
      { 
        threshold: 0.5,
        rootMargin: '0px' 
      }
    );

    observer.observe(submitButtonRef.current);
    return () => observer.disconnect();
  }, [hasPending]);

  // Fetch locations for employee
  useEffect(() => {
    const fetchLocations = async () => {
      if (!userLocations || userLocations.length === 0) {
        setLoadingLocations(false);
        return;
      }

      const { data, error } = await supabase
        .from('locations')
        .select('id, name')
        .in('id', userLocations)
        .eq('is_active', true)
        .order('name');

      if (!error && data) {
        setLocations(data);
        if (data.length > 0) {
          setSelectedLocationId(data[0].id);
        }
      }
      setLoadingLocations(false);
    };

    fetchLocations();
  }, [userLocations]);

  // Fetch hourly rate configs for selected location
  useEffect(() => {
    const fetchHourlyConfigs = async () => {
      if (!selectedLocationId) return;
      
      setLoadingHourly(true);
      const { data, error } = await supabase
        .from('rate_configs')
        .select(`
          id, rate, frequency,
          work_type:work_types!inner(id, name, rate_type)
        `)
        .eq('location_id', selectedLocationId)
        .eq('is_active', true);

      if (!error && data) {
        // Filter to hourly items
        const hourlyItems = data
          .filter((item: any) => item.work_type?.rate_type === 'hourly')
          .map((item: any) => ({
            id: item.id,
            rate: item.rate,
            frequency: item.frequency,
            work_type: item.work_type,
          })) as RateConfigWithDetails[];
        setHourlyConfigs(hourlyItems);
      }
      setLoadingHourly(false);
    };

    fetchHourlyConfigs();
  }, [selectedLocationId]);

  // Fetch completed work items for selected date at this location (by anyone)
  const fetchCompletedItems = useCallback(async () => {
    if (!selectedLocationId) return;
    
    const dateStr = format(selectedDate, 'yyyy-MM-dd');
    
    // First get work_item_ids at this location
    const { data: locationWorkItems } = await supabase
      .from('work_items')
      .select('id, rate_config:rate_configs!inner(location_id)')
      .eq('rate_config.location_id', selectedLocationId);
    
    const locationWorkItemIds = locationWorkItems?.map(wi => wi.id) || [];
    
    if (locationWorkItemIds.length === 0) {
      setCompletedWorkItemIds(new Set());
      return;
    }
    
    const { data, error } = await supabase
      .from('work_logs')
      .select('work_item_id')
      .eq('work_date', dateStr)
      .not('work_item_id', 'is', null)
      .in('work_item_id', locationWorkItemIds);
    
    if (!error && data) {
      setCompletedWorkItemIds(new Set(data.map(d => d.work_item_id).filter(Boolean) as string[]));
    }
  }, [selectedLocationId, selectedDate]);

  useEffect(() => {
    fetchCompletedItems();
  }, [fetchCompletedItems]);

  // Fetch client wash requests for the current week at the selected location
  const fetchRequestedItems = useCallback(async () => {
    if (!selectedLocationId) {
      setRequestedWorkItemIds(new Set());
      return;
    }
    const now = new Date();
    const day = now.getDay();
    const diffToMon = (day + 6) % 7;
    const monday = new Date(now);
    monday.setDate(now.getDate() - diffToMon);
    const weekStart = format(monday, 'yyyy-MM-dd');
    const { data } = await supabase
      .from('wash_requests' as any)
      .select('work_item_id')
      .eq('location_id', selectedLocationId)
      .eq('requested_for_week', weekStart)
      .is('fulfilled_at', null);
    setRequestedWorkItemIds(new Set(((data as any[]) || []).map((r) => r.work_item_id)));
  }, [selectedLocationId]);

  useEffect(() => {
    fetchRequestedItems();
  }, [fetchRequestedItems]);

  // Fetch existing Cars Washed log for this user/location/date
  const fetchSavedCarsWashed = useCallback(async () => {
    if (!user?.id || !carsWashedConfig) {
      setSavedCarsWashedQty(null);
      setSavedCarsWashedLogId(null);
      setCarsWashedQty(0);
      return;
    }
    const dateStr = format(selectedDate, 'yyyy-MM-dd');
    const { data } = await supabase
      .from('work_logs')
      .select('id, quantity')
      .eq('employee_id', user.id)
      .eq('rate_config_id', carsWashedConfig.id)
      .eq('work_date', dateStr)
      .is('work_item_id', null)
      .maybeSingle();
    if (data) {
      setSavedCarsWashedLogId(data.id);
      setSavedCarsWashedQty(Number(data.quantity));
      setCarsWashedQty(Number(data.quantity));
    } else {
      setSavedCarsWashedLogId(null);
      setSavedCarsWashedQty(null);
      setCarsWashedQty(0);
    }
  }, [user?.id, carsWashedConfig, selectedDate]);

  useEffect(() => {
    fetchSavedCarsWashed();
  }, [fetchSavedCarsWashed]);

  // Fetch recent work logs for the selected location (all employees)
  const fetchRecentLogs = useCallback(async () => {
    if (!selectedLocationId) return;
    
    setLoadingLogs(true);
    const weekStart = format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd');
    
    // First get work_item_ids at this location
    const { data: workItemData } = await supabase
      .from('work_items')
      .select('id, rate_config:rate_configs!inner(location_id)')
      .eq('rate_config.location_id', selectedLocationId);
    
    const workItemIds = workItemData?.map(wi => wi.id) || [];
    
    // Also get rate_config_ids at this location for hourly services
    const { data: rateConfigData } = await supabase
      .from('rate_configs')
      .select('id')
      .eq('location_id', selectedLocationId);
    
    const rateConfigIds = rateConfigData?.map(rc => rc.id) || [];
    
    // Fetch logs for work items OR direct rate configs at this location
    let query = supabase
      .from('work_logs')
      .select(`
        id, work_date, quantity, notes, created_at, work_item_id, rate_config_id, employee_id,
        work_item:work_items(
          id, identifier,
          rate_config:rate_configs(
            id, rate, frequency,
            work_type:work_types(id, name, rate_type)
          )
        ),
        direct_rate_config:rate_configs(
          id, rate, frequency,
          work_type:work_types(id, name, rate_type)
        )
      `)
      .gte('work_date', weekStart)
      .order('work_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(500);
    
    // Build OR filter for work_item_id or rate_config_id
    const orConditions: string[] = [];
    if (workItemIds.length > 0) {
      orConditions.push(`work_item_id.in.(${workItemIds.join(',')})`);
    }
    if (rateConfigIds.length > 0) {
      orConditions.push(`rate_config_id.in.(${rateConfigIds.join(',')})`);
    }
    
    if (orConditions.length === 0) {
      setRecentLogs([]);
      setLoadingLogs(false);
      return;
    }
    
    const { data, error } = await query.or(orConditions.join(','));

    if (!error && data) {
      setRecentLogs(data as unknown as WorkLogWithDetails[]);
    }
    setLoadingLogs(false);
  }, [selectedLocationId]);

  useEffect(() => {
    fetchRecentLogs();
  }, [fetchRecentLogs]);

  // Date navigation handlers
  const canGoNext = !isToday(selectedDate);
  const canGoPrev = true; // Employees can always navigate to past dates
  const isNotToday = !isToday(selectedDate);

  const handlePrevDay = () => {
    if (canGoPrev) {
      setSelectedDate(prev => subDays(prev, 1));
    }
  };

  const handleNextDay = () => {
    if (canGoNext) {
      setSelectedDate(prev => addDays(prev, 1));
    }
  };

  const handleGoToToday = () => {
    setSelectedDate(new Date());
  };

  // Work item toggle handler for batch selection
  const handleWorkItemToggle = (workItem: WorkItemWithDetails) => {
    setPendingEntries(prev => {
      const next = new Map(prev);
      if (next.has(workItem.id)) {
        next.delete(workItem.id);
      } else {
        next.set(workItem.id, {
          workItemId: workItem.id,
          identifier: workItem.identifier,
          workTypeName: workItem.rate_config.work_type.name,
          quantity: 1,
        });
      }
      return next;
    });
  };

  // Get selected IDs for WorkItemGrid
  const selectedWorkItemIds = new Set(pendingEntries.keys());

  // Batch submit handler
  const handleBatchSubmit = async () => {
    if (!user || (pendingEntries.size === 0 && !carsWashedDirty)) return;
    
    setIsSubmitting(true);
    try {
      const noteText = workNote.trim() || null;
      const workDateStr = format(selectedDate, 'yyyy-MM-dd');
      
      const entries = Array.from(pendingEntries.values()).map(entry => ({
        work_item_id: entry.workItemId,
        rate_config_id: null,
        employee_id: user.id,
        work_date: workDateStr,
        quantity: entry.quantity,
        notes: noteText,
      }));
      
      let insertedLogs: { id: string }[] | null = null;
      if (entries.length > 0) {
        const { data, error } = await supabase
          .from('work_logs')
          .insert(entries)
          .select('id');
        if (error) {
          if (error.code === '23505') {
            toast.error('Some items were already logged for this date');
            await fetchCompletedItems();
            setPendingEntries(new Map());
            return;
          }
          throw error;
        }
        insertedLogs = data;
      }

      // Cars Washed upsert (single row per user/rate_config/date)
      let carsWashedSaved = false;
      if (carsWashedConfig && carsWashedDirty) {
        if (savedCarsWashedLogId) {
          if (carsWashedQty === 0) {
            const { error } = await supabase
              .from('work_logs')
              .delete()
              .eq('id', savedCarsWashedLogId);
            if (error) throw error;
          } else {
            const { error } = await supabase
              .from('work_logs')
              .update({ quantity: carsWashedQty, notes: noteText })
              .eq('id', savedCarsWashedLogId);
            if (error) throw error;
          }
        } else if (carsWashedQty > 0) {
          const { data, error } = await supabase
            .from('work_logs')
            .insert({
              work_item_id: null,
              rate_config_id: carsWashedConfig.id,
              employee_id: user.id,
              work_date: workDateStr,
              quantity: carsWashedQty,
              notes: noteText,
            })
            .select('id');
          if (error) throw error;
          if (data && data.length > 0) {
            insertedLogs = [...(insertedLogs || []), ...data];
          }
        }
        carsWashedSaved = true;
      }
      
      // If there was a note, also create employee_comments entry for finance visibility
      if (noteText && !isGpsOnlyNote(noteText) && insertedLogs && insertedLogs.length > 0) {
        const weekStart = format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd');
        await supabase.from('employee_comments').insert({
          employee_id: user.id,
          location_id: selectedLocationId || null,
          comment_text: noteText,
          week_start_date: weekStart,
          work_submission_date: workDateStr,
          work_log_ids: insertedLogs.map(l => l.id),
        });
      }
      
      const totalCount = pendingEntries.size + (carsWashedSaved ? 1 : 0);
      const noteMsg = noteText ? ' with note' : '';
      toast.success(`Submitted ${totalCount} ${totalCount === 1 ? 'entry' : 'entries'}${noteMsg}`);
      setPendingEntries(new Map());
      setWorkNote('');
      fetchRecentLogs();
      fetchCompletedItems();
      fetchSavedCarsWashed();
    } catch (error: any) {
      toast.error(error.message || 'Failed to submit entries');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Send standalone note without work items
  const handleSendStandaloneNote = async () => {
    if (!user || !workNote.trim()) return;
    
    setIsSendingNote(true);
    try {
      const weekStart = format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd');
      await supabase.from('employee_comments').insert({
        employee_id: user.id,
        location_id: selectedLocationId || null,
        comment_text: workNote.trim(),
        week_start_date: weekStart,
      });
      
      toast.success('Message sent to finance');
      setWorkNote('');
    } catch (error: any) {
      toast.error('Failed to send message');
    } finally {
      setIsSendingNote(false);
    }
  };

  // Clear all selections
  const handleClearSelections = () => {
    setPendingEntries(new Map());
  };

  const handleHourlySelect = (config: RateConfigWithDetails) => {
    setSelectedRateConfig(config);
    setIsLogModalOpen(true);
  };

  const handleLogSuccess = () => {
    fetchRecentLogs();
  };


  const getLogDisplayInfo = (log: WorkLogWithDetails) => {
    if (log.work_item_id && log.work_item) {
      return {
        label: log.work_item.identifier,
        typeName: log.work_item.rate_config?.work_type?.name || 'Unknown',
        isHourly: false,
        workItemId: log.work_item_id,
      };
    } else if (log.rate_config_id && log.direct_rate_config) {
      return {
        label: log.direct_rate_config.work_type?.name || 'Unknown',
        typeName: null,
        isHourly: true,
        workItemId: null,
      };
    }
    return { label: 'Unknown', typeName: null, isHourly: false, workItemId: null };
  };

  // Compute weekly statistics for the summary card
  const weeklyStats = useMemo(() => {
    const perUnitLogs = recentLogs.filter(log => log.work_item_id !== null);
    const myLogs = perUnitLogs.filter(log => (log as any).employee_id === user?.id);
    
    // Group by work type
    const byType: Record<string, number> = {};
    perUnitLogs.forEach(log => {
      const typeName = log.work_item?.rate_config?.work_type?.name || 'Unknown';
      byType[typeName] = (byType[typeName] || 0) + 1;
    });
    
    return {
      total: perUnitLogs.length,
      myTotal: myLogs.length,
      byType
    };
  }, [recentLogs, user?.id]);

  // Compute back-to-back day flags for work items
  const backToBackFlags = useMemo(() => {
    const flags = new Set<string>(); // Set of work_log IDs that are back-to-back
    
    // Only check logs with work_item_id (per-unit items, not hourly)
    const perUnitLogs = recentLogs.filter(log => log.work_item_id);
    
    // Group by work_item_id
    const logsByWorkItem: Record<string, WorkLogWithDetails[]> = {};
    perUnitLogs.forEach(log => {
      const key = log.work_item_id!;
      if (!logsByWorkItem[key]) logsByWorkItem[key] = [];
      logsByWorkItem[key].push(log);
    });
    
    // For each work item, check for consecutive days
    Object.values(logsByWorkItem).forEach(logs => {
      if (logs.length < 2) return;
      
      // Sort by date
      const sorted = [...logs].sort((a, b) => 
        parseLocalDate(a.work_date).getTime() - parseLocalDate(b.work_date).getTime()
      );
      
      for (let i = 1; i < sorted.length; i++) {
        const prevDate = parseLocalDate(sorted[i - 1].work_date);
        const currDate = parseLocalDate(sorted[i].work_date);
        const diff = differenceInDays(currDate, prevDate);
        
        if (diff === 1) {
          // Mark both as flagged
          flags.add(sorted[i - 1].id);
          flags.add(sorted[i].id);
        }
      }
    });
    
    return flags;
  }, [recentLogs]);

  // Get unique work types from logs for filtering
  const uniqueWorkTypes = useMemo(() => {
    const types = new Set<string>();
    recentLogs.forEach(log => {
      const typeName = log.work_item?.rate_config?.work_type?.name 
                    || log.direct_rate_config?.work_type?.name;
      if (typeName) types.add(typeName);
    });
    return Array.from(types).sort();
  }, [recentLogs]);

  // Filter recent logs by work type
  const filteredLogs = useMemo(() => {
    return recentLogs.filter(log => {
      const typeName = log.work_item?.rate_config?.work_type?.name 
                    || log.direct_rate_config?.work_type?.name;
      const matchesType = filterWorkType === 'all' || typeName === filterWorkType;
      const matchesText = matchesSearch(search, [
        log.work_item?.identifier,
        typeName,
        log.notes
      ]);
      return matchesType && matchesText;
    });
  }, [recentLogs, filterWorkType, search]);

  const logsSort = useTableSort(filteredLogs, {
    initialColumn: 'date',
    initialDirection: 'desc',
    getValue: (log, col) => {
      switch (col) {
        case 'date': return log.work_date;
        case 'item': return log.work_item?.identifier
          || log.direct_rate_config?.work_type?.name || '';
        case 'qty': return Number(log.quantity);
        default: return '';
      }
    },
  });

  // Add vehicle handler
  const handleAddVehicle = (typeName: string) => {
    setAddVehiclePreselectedType(typeName);
    setAddVehicleModalOpen(true);
  };

  const handleVehicleAdded = () => {
    setVehicleRefreshKey(prev => prev + 1);
    fetchCompletedItems();
  };

  // Fetch recent comments and replies for this week
  const fetchRecentComments = useCallback(async () => {
    if (!user?.id) return;
    
    const weekStart = format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd');
    
    const { data } = await supabase
      .from('employee_comments')
      .select('*')
      .eq('employee_id', user.id)
      .eq('week_start_date', weekStart)
      .order('created_at', { ascending: false });
    
    const visibleComments = (data || []).filter(c => !isGpsOnlyNote(c.comment_text));
    setRecentComments(visibleComments);
    
    // Fetch replies for these comments
    if (visibleComments.length > 0) {
      const commentIds = visibleComments.map(c => c.id);
      const { data: repliesData } = await supabase
        .from('message_replies')
        .select('*, users!message_replies_user_id_fkey(id, name)')
        .in('comment_id', commentIds)
        .order('created_at', { ascending: true });
      
      // Group replies by comment_id
      const grouped: Record<string, any[]> = {};
      (repliesData || []).forEach(r => {
        if (!grouped[r.comment_id]) grouped[r.comment_id] = [];
        grouped[r.comment_id].push(r);
      });
      setCommentReplies(grouped);
    } else {
      setCommentReplies({});
    }
  }, [user?.id]);

  useEffect(() => {
    if (commentModalOpen) {
      fetchRecentComments();
    }
  }, [commentModalOpen, fetchRecentComments]);

  const handleSubmitComment = async () => {
    if (!commentText.trim() || !user?.id) return;
    
    setSubmittingComment(true);
    try {
      const weekStart = format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd');
      
      const { error } = await supabase
        .from('employee_comments')
        .insert({
          employee_id: user.id,
          location_id: selectedLocationId || null,
          comment_text: commentText.trim(),
          week_start_date: weekStart,
        });

      if (error) throw error;

      toast.success('Message sent to finance');
      setCommentText('');
      fetchRecentComments();
    } catch (error: any) {
      console.error('Error submitting comment:', error);
      toast.error('Failed to send message');
    } finally {
      setSubmittingComment(false);
    }
  };

  if (!userLocations || userLocations.length === 0) {
    return (
      <Layout>
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Contact admin to assign your location before tracking work
          </AlertDescription>
        </Alert>
      </Layout>
    );
  }

  if (loadingLocations) {
    return (
      <Layout>
        <div className="space-y-4">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-64" />
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-4 pb-8">
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-2xl font-bold">Log Work</h1>
          <GuidedDemo />
        </div>

        {/* Date Navigation */}
        <div data-demo="date-nav" className="flex items-center justify-between gap-2 p-3 bg-card border rounded-lg">
          <Button
            data-demo="prev-day"
            variant="ghost"
            size="icon"
            onClick={handlePrevDay}
            disabled={!canGoPrev}
            className="h-12 w-12 shrink-0"
          >
            <ChevronLeft className="h-6 w-6" />
          </Button>
          
          <div className="flex-1 text-center">
            <div className="flex items-center justify-center gap-2">
              <CalendarDays className="h-4 w-4 text-muted-foreground" />
              <span className="font-semibold text-base">
                {format(selectedDate, 'EEE, MMM d, yyyy')}
              </span>
            </div>
            {isNotToday && (
              <Button
                variant="link"
                size="sm"
                onClick={handleGoToToday}
                className="text-primary p-0 h-auto mt-1"
              >
                Go to Today
              </Button>
            )}
          </div>
          
          <Button
            data-demo="next-day"
            variant="ghost"
            size="icon"
            onClick={handleNextDay}
            disabled={!canGoNext}
            className="h-12 w-12 shrink-0"
          >
            <ChevronRight className="h-6 w-6" />
          </Button>
        </div>

        {/* Past Date Warning Banner */}
        {isNotToday && (
          <div className="sticky top-0 z-50 animate-pulse">
            <div className="bg-amber-500 text-white px-4 py-3 rounded-lg shadow-lg">
              <div className="flex items-center justify-center gap-2">
                <AlertCircle className="h-5 w-5 shrink-0" />
                <span className="font-bold text-center">
                  LOGGING FOR {format(selectedDate, 'MMMM d, yyyy').toUpperCase()}
                </span>
              </div>
              <p className="text-center text-sm mt-1 text-amber-100">
                Entries will be recorded for this past date
              </p>
            </div>
          </div>
        )}

        <CutoffBanner />

        {/* Location selector (only if multiple) */}
        {locations.length > 1 && (
          <div data-demo="location-select" className="flex items-center gap-3">
            <span className="text-sm font-medium">Location:</span>
            <Select value={selectedLocationId} onValueChange={setSelectedLocationId}>
              <SelectTrigger className="w-[200px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {locations.map((loc) => (
                  <SelectItem key={loc.id} value={loc.id}>
                    {loc.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {/* Weekly Stats Summary */}
        <Card className="border-primary/20">
          <CardContent className="p-4">
            {loadingLogs ? (
              <Skeleton className="h-6 w-32" />
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">Total Washed:</span>
                <span className="text-2xl font-bold">{weeklyStats.total}</span>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Cars Washed scroll wheel (count-based) */}
        {carsWashedConfig && (
          <CarsWashedWheelCard
            value={carsWashedQty}
            onChange={setCarsWashedQty}
            savedValue={savedCarsWashedQty}
          />
        )}

        {/* Vehicles / Equipment Section */}
        <Card data-demo="vehicles-grid">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Truck className="h-5 w-5" />
              Vehicles / Equipment
            </CardTitle>
            {pendingEntries.size === 0 && (
              <p className="text-sm text-muted-foreground">
                Tap vehicles to select them, then submit all at once
              </p>
            )}
          </CardHeader>
          <CardContent>
            <div className="mb-4">
              <TableToolbar
                search={search}
                onSearchChange={setSearch}
                placeholder="Search entries..."
                filters={uniqueWorkTypes.length > 1 ? [
                  {
                    key: 'workType',
                    label: 'Work Type',
                    value: filterWorkType,
                    onChange: setFilterWorkType,
                    options: uniqueWorkTypes.map(t => ({ value: t, label: t })),
                  }
                ] : []}
                shown={filteredLogs.length}
                total={recentLogs.length}
              />
            </div>

            {selectedLocationId && (
              <WorkItemGrid
                locationId={selectedLocationId}
                selectedIds={selectedWorkItemIds}
                completedIds={completedWorkItemIds}
                requestedIds={requestedWorkItemIds}
                onToggle={handleWorkItemToggle}
                onAddVehicle={handleAddVehicle}
                refreshKey={vehicleRefreshKey}
                hourlyConfigs={gridHourlyConfigs}
                onSelectHourly={handleHourlySelect}
              />
            )}
          </CardContent>
        </Card>

        {/* Selection Summary & Submit Button */}
        {hasPending && (
          <div className="space-y-3">
            <Card data-demo="selection-summary" className="border-green-500/50 bg-green-500/5">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="h-8 w-8 rounded-full bg-green-500/20 flex items-center justify-center">
                      <span className="font-bold text-green-600 dark:text-green-400">
                        {pendingEntries.size + (carsWashedDirty ? 1 : 0)}
                      </span>
                    </div>
                    <span className="text-sm font-medium">
                      pending {pendingEntries.size + (carsWashedDirty ? 1 : 0) === 1 ? 'entry' : 'entries'}
                    </span>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      handleClearSelections();
                      setCarsWashedQty(savedCarsWashedQty ?? 0);
                    }}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <X className="h-4 w-4 mr-1" />
                    Clear
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Submit Button with underglow effect */}
            <div data-demo="submit-button" ref={submitButtonRef}>
              {/* Container for positioning */}
              <div className="relative">
                {/* Glow layer - sits behind button, only this animates */}
                {isSubmitButtonVisible && !isSubmitting && (
                  <div 
                    className="pending-glow-layer absolute inset-[-4px] rounded-lg pointer-events-none"
                    aria-hidden="true"
                  />
                )}
                {/* Button - static, sits above glow */}
                <Button
                  onClick={handleBatchSubmit}
                  disabled={isSubmitting}
                  className={cn(
                    "submit-button-clean",
                    "relative z-10 w-full h-14 text-lg font-bold",
                    "bg-green-700 hover:bg-green-800 text-white",
                    "transition-all duration-500"
                  )}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-5 w-5 mr-2 animate-spin" />
                      Submitting...
                    </>
                  ) : (
                    <>
                      <Send className="h-5 w-5 mr-2" />
                      SUBMIT {pendingEntries.size + (carsWashedDirty ? 1 : 0)}{' '}
                      {pendingEntries.size + (carsWashedDirty ? 1 : 0) === 1 ? 'ENTRY' : 'ENTRIES'}
                    </>
                  )}
                </Button>
              </div>
              <p className="text-center text-sm text-muted-foreground mt-2">
                For {format(selectedDate, 'EEEE, MMMM d, yyyy')}
              </p>
            </div>
          </div>
        )}

        {/* Bottom Edge Glow - shows when items selected but Submit button not visible */}
        {hasPending && !isSubmitButtonVisible && (
          <div 
            className={cn(
              "fixed bottom-0 left-0 right-0 h-2",
              "pending-glow-edge",
              "z-40 pointer-events-none"
            )}
          />
        )}

        {/* Hourly services are now merged into WorkItemGrid's Services section */}

        {/* Message/Note Field - Always visible */}
        <Card className="border-muted">
          <CardContent className="p-4 space-y-3">
            <label htmlFor="work-note" className="text-sm font-medium flex items-center gap-2">
              <MessageSquare className="h-4 w-4" />
              Message for Office (optional)
            </label>
            <Textarea
              id="work-note"
              placeholder="e.g., 'Truck had damage', 'Worked extra due to weather'"
              rows={3}
              value={workNote}
              onChange={(e) => setWorkNote(e.target.value)}
              className="resize-none"
            />
            <p className="text-xs text-muted-foreground">
              {pendingEntries.size > 0 && workNote.trim()
                ? `✓ Will be attached to your ${pendingEntries.size} selected item(s) when submitted`
                : 'Leave blank if no message needed'}
            </p>
            <Button
              variant="outline"
              size="sm"
              disabled={!workNote.trim() || isSendingNote}
              onClick={handleSendStandaloneNote}
              className="w-full"
            >
              {isSendingNote ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Send className="h-4 w-4 mr-2" />
              )}
              Send Message Now
            </Button>
          </CardContent>
        </Card>

        {/* Recent Entries Section */}
        <Card data-demo="recent-entries">
          <CardHeader>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <CardTitle>Recent Entries (Current Week)</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <div className="mb-4">
              <TableToolbar
                search={search}
                onSearchChange={setSearch}
                placeholder="Search entries..."
                filters={uniqueWorkTypes.length > 1 ? [
                  {
                    key: 'workType',
                    label: 'Work Type',
                    value: filterWorkType,
                    onChange: setFilterWorkType,
                    options: uniqueWorkTypes.map(t => ({ value: t, label: t })),
                  }
                ] : []}
                shown={filteredLogs.length}
                total={recentLogs.length}
              />
            </div>

            {loadingLogs ? (
              <div className="space-y-2">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-12" />
                ))}
              </div>
            ) : filteredLogs.length === 0 ? (
              <p className="text-center text-sm text-muted-foreground py-2">
                {recentLogs.length === 0 ? 'No entries this week' : 'No entries match the selected filter'}
              </p>
            ) : (
              <TooltipProvider>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <SortableTableHead column="date" sortColumn={logsSort.sortColumn} sortDirection={logsSort.sortDirection} onSort={logsSort.handleSort}>Date</SortableTableHead>
                      <SortableTableHead column="item" sortColumn={logsSort.sortColumn} sortDirection={logsSort.sortDirection} onSort={logsSort.handleSort}>Item / Service</SortableTableHead>
                      <SortableTableHead column="qty" sortColumn={logsSort.sortColumn} sortDirection={logsSort.sortDirection} onSort={logsSort.handleSort} align="right">Qty</SortableTableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {logsSort.sortedData.map((log) => {
                      const info = getLogDisplayInfo(log);
                      const isFlagged = backToBackFlags.has(log.id);
                      
                      return (
                        <TableRow key={log.id} className={cn(isFlagged && "bg-amber-500/5")}>
                          <TableCell className="font-medium">
                            <div className="flex items-center gap-1.5">
                              {format(parseLocalDate(log.work_date), 'MMM d')}
                              {isFlagged && (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <AlertTriangle className="h-4 w-4 text-amber-500" />
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    <p>Back-to-back: This vehicle was also logged on consecutive day(s)</p>
                                  </TooltipContent>
                                </Tooltip>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span>{info.label}</span>
                              {info.typeName && (
                                <Badge variant="outline" className="text-xs">
                                  {info.typeName}
                                </Badge>
                              )}
                              {info.isHourly && (
                                <Badge variant="secondary" className="text-xs">
                                  Hourly
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-right">
                            {info.isHourly ? `${log.quantity}h` : log.quantity}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TooltipProvider>
            )}
          </CardContent>
        </Card>
      </div>


      {/* Log Work Modal (for hourly) */}
      <LogWorkModal
        open={isLogModalOpen}
        onOpenChange={setIsLogModalOpen}
        workItem={undefined}
        rateConfig={selectedRateConfig || undefined}
        onSuccess={handleLogSuccess}
      />

      {/* Floating Message Button */}
      <button
        data-demo="comment-button"
        onClick={() => navigate('/messages')}
        className="fixed bottom-6 right-6 z-50 h-14 w-14 rounded-full bg-green-600 text-white shadow-lg hover:bg-green-700 transition-all hover:scale-105 flex items-center justify-center"
        aria-label="View my messages"
      >
        <MessageSquare className="h-6 w-6" />
      </button>

      {/* Comment Modal */}
      <Dialog open={commentModalOpen} onOpenChange={setCommentModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MessageSquare className="h-5 w-5" />
              Message to Finance
            </DialogTitle>
            <DialogDescription>
              Send a message to the finance team. They will see your name, location, and submission date.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            {/* Comment Input */}
            <Textarea
              placeholder="Type your message here... (e.g., equipment issues, schedule changes, questions)"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              className="min-h-[100px] resize-none"
            />
            
            {/* Previous Comments This Week */}
            {recentComments.length > 0 && (
              <div className="border-t pt-4 space-y-2">
                <p className="text-sm font-medium text-muted-foreground">Your messages this week:</p>
                <div className="max-h-[200px] overflow-y-auto space-y-3">
                  {recentComments.map((c) => (
                    <div key={c.id} className="space-y-2">
                      <div className="bg-accent/30 rounded-lg p-3">
                        <p className="text-sm">{c.comment_text}</p>
                        <p className="text-xs text-muted-foreground mt-1">
                          {format(new Date(c.created_at), 'MMM d, h:mm a')}
                        </p>
                      </div>
                      {/* Show replies */}
                      {commentReplies[c.id]?.map((reply) => (
                        <div key={reply.id} className="ml-4 bg-primary/10 border-l-2 border-primary rounded-lg p-3">
                          <p className="text-xs text-primary font-medium">
                            {reply.users?.name || 'Finance Team'}
                          </p>
                          <p className="text-sm">{reply.reply_text}</p>
                          <p className="text-xs text-muted-foreground mt-1">
                            {format(new Date(reply.created_at), 'MMM d, h:mm a')}
                          </p>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setCommentModalOpen(false)}>
              Cancel
            </Button>
            <Button 
              onClick={handleSubmitComment} 
              disabled={submittingComment || !commentText.trim()}
            >
              {submittingComment ? 'Sending...' : 'Send Message'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Vehicle Modal */}
      {selectedLocationId && (
        <AddVehicleModal
          open={addVehicleModalOpen}
          onOpenChange={setAddVehicleModalOpen}
          locationId={selectedLocationId}
          preselectedTypeName={addVehiclePreselectedType}
          onSuccess={handleVehicleAdded}
        />
      )}

    </Layout>
  );
}

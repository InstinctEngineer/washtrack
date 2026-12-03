import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Layout } from '@/components/Layout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { hasRoleOrHigher } from '@/lib/roleUtils';
import { UserRole } from '@/types/database';
import { format, startOfWeek, addWeeks, subWeeks, isSameWeek } from 'date-fns';
import { 
  MessageSquare, ChevronLeft, ChevronRight, ChevronDown, MapPin, 
  Calendar, Search, RefreshCw, Eye, Reply, Send, ArrowLeft, UserPlus, User, X, FileText, ImageIcon, CalendarDays, CalendarRange
} from 'lucide-react';
import { useUnreadMessageCount } from '@/hooks/useUnreadMessageCount';
import { useUnreadTicketCount } from '@/hooks/useUnreadTicketCount';
import { UserSearchInput } from '@/components/UserSearchInput';
import { MyErrorReports } from '@/components/MyErrorReports';
import { TicketList } from '@/components/tickets/TicketList';
import { isGpsOnlyNote } from '@/lib/gpsNotes';


interface EmployeeComment {
  id: string;
  employee_id: string;
  location_id: string | null;
  comment_text: string;
  week_start_date: string;
  created_at: string;
  work_log_ids: string[] | null;
  employee?: {
    id: string;
    name: string;
    email?: string;
    employee_id?: string;
  };
  location?: {
    id: string;
    name: string;
  };
  recipient_id?: string | null;
  recipient?: {
    id: string;
    name: string;
    email?: string;
  };
  is_portal_user?: boolean;
}

interface MessageRead {
  id: string;
  comment_id: string;
  user_id: string;
  read_at: string;
  user?: {
    id: string;
    name: string;
  };
}

interface MessageReply {
  id: string;
  comment_id: string;
  user_id: string;
  reply_text: string;
  created_at: string;
  user?: {
    id: string;
    name: string;
  };
}

interface Location {
  id: string;
  name: string;
}

export default function Messages() {
  const { user, userRole, userLocations } = useAuth();
  const navigate = useNavigate();
  const routeLocation = useLocation();
  
  // Role-based feature flags
  const isOfficeStaff = userRole && hasRoleOrHigher(userRole, 'finance' as UserRole);
  
  const [comments, setComments] = useState<EmployeeComment[]>([]);
  const [messageReads, setMessageReads] = useState<Record<string, MessageRead[]>>({});
  const [messageReplies, setMessageReplies] = useState<Record<string, MessageReply[]>>({});
  const [replyInputs, setReplyInputs] = useState<Record<string, string>>({});
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [submittingReply, setSubmittingReply] = useState(false);
  const [expandedMessages, setExpandedMessages] = useState<Set<string>>(new Set());
  const [locations, setLocations] = useState<Location[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentWeek, setCurrentWeek] = useState(new Date());
  const [selectedLocation, setSelectedLocation] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'week' | 'all'>('week');
  const [showGpsLogs, setShowGpsLogs] = useState(false);
  
  // Employee-specific state
  const [newMessage, setNewMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [selectedLocationId, setSelectedLocationId] = useState<string>('');
  
  // Office staff message state
  const [officeMessage, setOfficeMessage] = useState('');
  const [selectedRecipient, setSelectedRecipient] = useState<{
    id: string;
    name: string;
    email: string;
    employee_id: string;
  } | null>(null);
  const [sendingOfficeMessage, setSendingOfficeMessage] = useState(false);
  const [showComposeDialog, setShowComposeDialog] = useState(false);
  
  const { markAsRead } = useUnreadMessageCount();
  const { markTicketsAsRead } = useUnreadTicketCount();
  const [activeSection, setActiveSection] = useState<'messages' | 'tickets'>(() =>
    routeLocation.search.includes('section=tickets') ? 'tickets' : 'messages'
  );

  const weekStart = startOfWeek(currentWeek, { weekStartsOn: 1 });
  const weekStartStr = format(weekStart, 'yyyy-MM-dd');

  // Mark messages as read when office staff loads page
  useEffect(() => {
    if (isOfficeStaff) {
      markAsRead();
    }
  }, [isOfficeStaff]);

  useEffect(() => {
    if (isOfficeStaff && activeSection === 'tickets') {
      markTicketsAsRead();
    }
    // Ticket views are marked when the dedicated section is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOfficeStaff, activeSection]);

  // Fetch locations
  useEffect(() => {
    fetchLocations();
  }, [userLocations, isOfficeStaff]);

  useEffect(() => {
    if (user?.id) {
      fetchComments();
    }
  }, [weekStartStr, selectedLocation, user?.id, isOfficeStaff, viewMode]);

  const fetchLocations = async () => {
    try {
      if (isOfficeStaff) {
        // Office staff sees all locations
        const { data, error } = await supabase
          .from('locations')
          .select('id, name')
          .eq('is_active', true)
          .order('name');

        if (error) throw error;
        setLocations(data || []);
      } else {
        // Employees see only their assigned locations
        if (!userLocations || userLocations.length === 0) return;
        
        const { data } = await supabase
          .from('locations')
          .select('id, name')
          .in('id', userLocations)
          .eq('is_active', true)
          .order('name');

        if (data) {
          setLocations(data);
          if (data.length > 0) {
            setSelectedLocationId(data[0].id);
          }
        }
      }
    } catch (error) {
      console.error('Error fetching locations:', error);
    }
  };

  const fetchComments = async () => {
    if (!user?.id) return;
    
    setLoading(true);
    try {
      let query = supabase
        .from('employee_comments')
        .select('*')
        .order('created_at', { ascending: false });

      if (viewMode === 'week') {
        query = query.eq('week_start_date', weekStartStr);
      } else {
        // All messages mode: cap to last 1000 for performance
        query = query.limit(1000);
      }

      if (isOfficeStaff) {
        // Office staff can filter by location
        if (selectedLocation !== 'all') {
          query = query.eq('location_id', selectedLocation);
        }
      } else {
        // Employees see their own messages AND messages addressed to them
        query = query.or(`employee_id.eq.${user.id},recipient_id.eq.${user.id}`);
      }

      const { data, error } = await query;

      if (error) throw error;
      const rawComments = (data || []).filter(
        (c: any) => !(c.comment_text || '').startsWith('Response to your error report:')
      );

      if (rawComments.length === 0) {
        setComments([]);
        setMessageReads({});
        setMessageReplies({});
        setLoading(false);
        return;
      }

      const commentIds = rawComments.map(c => c.id);
      const locationIds = [...new Set(rawComments.map(c => c.location_id).filter(Boolean))] as string[];
      const recipientIds = [...new Set(rawComments.map(c => c.recipient_id).filter(Boolean))] as string[];

      // Fetch locations, replies, and reads in parallel
      const [locationsResult, repliesResult, readsResult] = await Promise.all([
        locationIds.length > 0 
          ? supabase.from('locations').select('id, name').in('id', locationIds)
          : Promise.resolve({ data: [] as Location[] }),
        supabase.from('message_replies').select('*').in('comment_id', commentIds).order('created_at', { ascending: true }),
        isOfficeStaff 
          ? supabase.from('message_reads').select('*').in('comment_id', commentIds)
          : Promise.resolve({ data: [] as MessageRead[] })
      ]);

      const locationsMap = new Map<string, Location>((locationsResult.data || []).map((l) => [l.id, l as Location]));
      const rawReplies = repliesResult.data || [];
      const rawReads = readsResult.data || [];

      // Collect all unique user IDs
      const employeeIds = rawComments.map(c => c.employee_id);
      const readUserIds = rawReads.map((r) => r.user_id);
      const replyUserIds = rawReplies.map((r) => r.user_id);
      const allUserIds = [...new Set([...employeeIds, ...readUserIds, ...replyUserIds, ...recipientIds])];

      // Fetch user display info using security definer function (bypasses RLS for names)
      const { data: usersData } = await supabase
        .rpc('get_user_display_info', { user_ids: allUserIds });

      const usersMap = new Map((usersData || []).map(u => [u.id, u]));

      // Resolve portal users (they are not in the public.users table)
      const missingUserIds = allUserIds.filter(id => !usersMap.has(id));
      const portalUserIds = new Set<string>();
      if (missingUserIds.length > 0) {
        const { data: portalUsers } = await supabase
          .from('client_portal_users')
          .select('auth_user_id, first_name, last_name, email')
          .in('auth_user_id', missingUserIds);
        (portalUsers || []).forEach((p: any) => {
          if (!p.auth_user_id) return;
          portalUserIds.add(p.auth_user_id);
          const name = [p.first_name, p.last_name].filter(Boolean).join(' ').trim() || p.email || 'Portal User';
          usersMap.set(p.auth_user_id, { id: p.auth_user_id, name } as any);
        });
      }

      // Attach employee, recipient, and location data to comments
      const commentsWithData: EmployeeComment[] = rawComments.map(comment => ({
        ...comment,
        employee: usersMap.get(comment.employee_id) || undefined,
        location: comment.location_id ? locationsMap.get(comment.location_id) : undefined,
        recipient: comment.recipient_id ? usersMap.get(comment.recipient_id) : undefined,
        is_portal_user: portalUserIds.has(comment.employee_id),
      }));
      setComments(commentsWithData);

      // Attach user data to replies and group by comment_id
      const repliesByComment: Record<string, MessageReply[]> = {};
      rawReplies.forEach((reply: MessageReply) => {
        const replyWithUser: MessageReply = {
          ...reply,
          user: usersMap.get(reply.user_id) || undefined,
        };
        if (!repliesByComment[reply.comment_id]) {
          repliesByComment[reply.comment_id] = [];
        }
        repliesByComment[reply.comment_id].push(replyWithUser);
      });
      setMessageReplies(repliesByComment);

      // Handle reads for office staff
      if (isOfficeStaff) {
        const readsByComment: Record<string, MessageRead[]> = {};
        rawReads.forEach((read: MessageRead) => {
          const readWithUser: MessageRead = {
            ...read,
            user: usersMap.get(read.user_id) || undefined,
          };
          if (!readsByComment[read.comment_id]) {
            readsByComment[read.comment_id] = [];
          }
          readsByComment[read.comment_id].push(readWithUser);
        });
        setMessageReads(readsByComment);

        // Mark unread messages as read
        const existingReads = new Set(
          rawReads
            .filter((r: MessageRead) => r.user_id === user.id)
            .map((r: MessageRead) => r.comment_id)
        );

        const unreadCommentIds = commentIds.filter(id => !existingReads.has(id));
        
        if (unreadCommentIds.length > 0) {
          const readRecords = unreadCommentIds.map(comment_id => ({
            comment_id,
            user_id: user.id,
          }));

          await supabase.from('message_reads').insert(readRecords);
          
          // Refetch reads to update UI
          const { data: updatedReads } = await supabase
            .from('message_reads')
            .select('*')
            .in('comment_id', commentIds);

          if (updatedReads) {
            const updatedReadsByComment: Record<string, MessageRead[]> = {};
            updatedReads.forEach((read: MessageRead) => {
              const readWithUser: MessageRead = {
                ...read,
                user: usersMap.get(read.user_id) || undefined,
              };
              if (!updatedReadsByComment[read.comment_id]) {
                updatedReadsByComment[read.comment_id] = [];
              }
              updatedReadsByComment[read.comment_id].push(readWithUser);
            });
            setMessageReads(updatedReadsByComment);
          }
        }
      }
    } catch (error: any) {
      console.error('Error fetching comments:', error);
      toast.error('Failed to load messages');
    } finally {
      setLoading(false);
    }
  };

  const handleSendMessage = async () => {
    if (!user?.id || !newMessage.trim()) return;

    setSubmitting(true);
    try {
      const { error } = await supabase.from('employee_comments').insert({
        employee_id: user.id,
        location_id: selectedLocationId || null,
        comment_text: newMessage.trim(),
        week_start_date: format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd'),
      });

      if (error) throw error;

      toast.success('Message sent to office');
      setNewMessage('');
      fetchComments();
    } catch (error: any) {
      console.error('Error sending message:', error);
      toast.error('Failed to send message');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitReply = async (commentId: string) => {
    const replyText = replyInputs[commentId]?.trim();
    if (!replyText || !user?.id) return;

    setSubmittingReply(true);
    try {
      const { error } = await supabase
        .from('message_replies')
        .insert({
          comment_id: commentId,
          user_id: user.id,
          reply_text: replyText,
        });

      if (error) throw error;

      toast.success('Reply sent to employee');
      setReplyInputs(prev => ({ ...prev, [commentId]: '' }));
      setReplyingTo(null);
      fetchComments();
    } catch (error: any) {
      console.error('Error sending reply:', error);
      toast.error('Failed to send reply');
    } finally {
      setSubmittingReply(false);
    }
  };

  const handleSendOfficeMessage = async () => {
    if (!user?.id || !officeMessage.trim() || !selectedRecipient) return;

    setSendingOfficeMessage(true);
    try {
      const { error } = await supabase.from('employee_comments').insert({
        employee_id: user.id,
        recipient_id: selectedRecipient.id,
        comment_text: officeMessage.trim(),
        week_start_date: format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd'),
      });

      if (error) throw error;

      toast.success(`Message sent to ${selectedRecipient.name}`);
      setOfficeMessage('');
      setSelectedRecipient(null);
      setShowComposeDialog(false);
      fetchComments();
    } catch (error: any) {
      console.error('Error sending message:', error);
      toast.error('Failed to send message');
    } finally {
      setSendingOfficeMessage(false);
    }
  };

  const hiddenGpsCount = comments.filter(c => isGpsOnlyNote(c.comment_text)).length;

  const filteredComments = comments.filter(comment => {
    if (!showGpsLogs && isGpsOnlyNote(comment.comment_text)) return false;
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    return (
      comment.comment_text.toLowerCase().includes(query) ||
      comment.employee?.name?.toLowerCase().includes(query) ||
      comment.location?.name?.toLowerCase().includes(query)
    );
  });

  const isCurrentWeek = isSameWeek(currentWeek, new Date(), { weekStartsOn: 1 });

  return (
    <Layout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-center gap-3">
            {!isOfficeStaff && (
              <Button 
                variant="ghost" 
                size="icon"
                onClick={() => navigate('/employee/dashboard')}
                className="shrink-0"
              >
                <ArrowLeft className="h-5 w-5" />
              </Button>
            )}
            <div>
              <h1 className="text-2xl font-bold flex items-center gap-2">
                <MessageSquare className="h-6 w-6" />
                {isOfficeStaff ? 'Messages' : 'My Messages'}
              </h1>
              <p className="text-muted-foreground">
                {isOfficeStaff 
                  ? 'Messages from employees to finance and management'
                  : 'Your conversations with the office team'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {isOfficeStaff && isCurrentWeek && (
              <Button onClick={() => setShowComposeDialog(true)} size="sm">
                <UserPlus className="h-4 w-4 mr-2" />
                New Message
              </Button>
            )}
            <Button 
              variant="outline" 
              size="icon"
              onClick={fetchComments} 
              disabled={loading}
              title="Refresh"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        </div>

         {isOfficeStaff && (
           <div className="flex items-center gap-1 border rounded-md p-1 w-fit">
             <Button
               variant={activeSection === 'messages' ? 'default' : 'ghost'}
               size="sm"
               onClick={() => setActiveSection('messages')}
               className="h-8 gap-1.5"
             >
               <MessageSquare className="h-3.5 w-3.5" /> Messages
             </Button>
             <Button
               variant={activeSection === 'tickets' ? 'default' : 'ghost'}
               size="sm"
               onClick={() => setActiveSection('tickets')}
               className="h-8 gap-1.5"
             >
               <FileText className="h-3.5 w-3.5" /> Tickets
             </Button>
           </div>
         )}

         {activeSection === 'tickets' && isOfficeStaff ? (
           <Card>
             <CardHeader className="pb-3">
               <CardTitle className="text-lg flex items-center gap-2">
                 <FileText className="h-5 w-5 text-primary" /> Tickets
               </CardTitle>
               <CardDescription>Manager-submitted tickets requiring office attention</CardDescription>
             </CardHeader>
             <CardContent>
               <TicketList canSeeAll onViewed={() => { void markTicketsAsRead(); }} />
             </CardContent>
           </Card>
         ) : (
           <>
         {/* Filters Card */}
         <Card>
          <CardContent className="p-4">
            <div className="flex flex-col md:flex-row gap-4 items-start md:items-center">
              {/* View mode toggle */}
              <div className="flex items-center gap-1 border rounded-md p-1">
                <Button
                  variant={viewMode === 'week' ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => setViewMode('week')}
                  className="h-7"
                >
                  <CalendarDays className="h-3.5 w-3.5 mr-1" />
                  By Week
                </Button>
                <Button
                  variant={viewMode === 'all' ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => setViewMode('all')}
                  className="h-7"
                >
                  <CalendarRange className="h-3.5 w-3.5 mr-1" />
                  All Messages
                </Button>
              </div>

              {/* Week Navigation - only in week mode */}
              {viewMode === 'week' && (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => setCurrentWeek(prev => subWeeks(prev, 1))}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <div className="text-center min-w-[180px]">
                  <div className="font-medium">
                    {isCurrentWeek ? 'This Week' : format(weekStart, 'MMM d') + ' - ' + format(addWeeks(weekStart, 1), 'MMM d')}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Week of {format(weekStart, 'MMM d, yyyy')}
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => setCurrentWeek(prev => addWeeks(prev, 1))}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
                {!isCurrentWeek && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentWeek(new Date())}
                  >
                    Today
                  </Button>
                )}
              </div>
              )}

              {/* Location Filter - Office staff only */}
              {isOfficeStaff && (
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-muted-foreground" />
                  <Select value={selectedLocation} onValueChange={setSelectedLocation}>
                    <SelectTrigger className="w-[180px]">
                      <SelectValue placeholder="All Locations" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Locations</SelectItem>
                      {locations.map(loc => (
                        <SelectItem key={loc.id} value={loc.id}>{loc.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {/* Search */}
              <div className="relative flex-1 max-w-sm">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search messages..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9"
                />
              </div>

              {(hiddenGpsCount > 0 || showGpsLogs) && (
                <Button
                  variant={showGpsLogs ? 'secondary' : 'outline'}
                  size="sm"
                  onClick={() => setShowGpsLogs(prev => !prev)}
                  className="gap-1.5 shrink-0"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  {showGpsLogs ? 'Hide GPS logs' : `GPS logs (${hiddenGpsCount})`}
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Send New Message - Employees only, current week only */}
        {!isOfficeStaff && isCurrentWeek && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center gap-2">
                <Send className="h-4 w-4" />
                Send New Message
              </CardTitle>
              <CardDescription>
                Send a message to the office team
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {locations.length > 1 && (
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-muted-foreground" />
                  <select
                    value={selectedLocationId}
                    onChange={(e) => setSelectedLocationId(e.target.value)}
                    className="flex h-9 w-full max-w-[200px] rounded-md border border-input bg-background px-3 py-1 text-sm"
                  >
                    {locations.map(loc => (
                      <option key={loc.id} value={loc.id}>{loc.name}</option>
                    ))}
                  </select>
                </div>
              )}
              <Textarea
                placeholder="Type your message here..."
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                className="min-h-[80px] resize-none"
              />
              <div className="flex justify-end">
                <Button 
                  onClick={handleSendMessage} 
                  disabled={submitting || !newMessage.trim()}
                >
                  {submitting ? 'Sending...' : 'Send Message'}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* My Error Reports - visible to all users */}
        <MyErrorReports />

        {/* Compose Message Dialog - Office staff */}
        <Dialog open={showComposeDialog} onOpenChange={setShowComposeDialog}>
          <DialogContent className="sm:max-w-[500px]">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <UserPlus className="h-4 w-4" />
                Start Conversation
              </DialogTitle>
              <DialogDescription>
                Send a message to any employee
              </DialogDescription>
            </DialogHeader>
            
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>To:</Label>
                {selectedRecipient ? (
                  <Badge variant="secondary" className="flex items-center gap-2 w-fit">
                    <User className="h-3 w-3" />
                    {selectedRecipient.name}
                    <button 
                      onClick={() => setSelectedRecipient(null)}
                      className="hover:text-destructive transition-colors"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ) : (
                  <UserSearchInput
                    onUserSelect={setSelectedRecipient}
                    selectedUser={selectedRecipient}
                    placeholder="Search by name or email..."
                    excludeUserId={user?.id}
                  />
                )}
              </div>
              
              {selectedRecipient && (
                <div className="space-y-2">
                  <Label>Message:</Label>
                  <Textarea
                    placeholder="Type your message..."
                    value={officeMessage}
                    onChange={(e) => setOfficeMessage(e.target.value)}
                    className="min-h-[100px]"
                    autoFocus
                  />
                </div>
              )}
            </div>
            
            <DialogFooter>
              <Button 
                variant="outline" 
                onClick={() => {
                  setShowComposeDialog(false);
                  setSelectedRecipient(null);
                  setOfficeMessage("");
                }}
              >
                Cancel
              </Button>
              <Button 
                onClick={handleSendOfficeMessage}
                disabled={!selectedRecipient || !officeMessage.trim() || sendingOfficeMessage}
              >
                <Send className="h-4 w-4 mr-2" />
                Send
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Messages List */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-lg">
              {isOfficeStaff ? 'Messages' : 'Conversations'}
              <Badge variant="secondary" className="ml-2">
                {filteredComments.length}
              </Badge>
            </CardTitle>
            <CardDescription>
              {viewMode === 'all'
                ? 'All messages, newest first (last 1000)'
                : isCurrentWeek 
                  ? (isOfficeStaff ? "This week's messages from employees" : "This week's messages and replies")
                  : `Messages from week of ${format(weekStart, 'MMM d, yyyy')}`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="text-center py-8 text-muted-foreground">
                Loading messages...
              </div>
            ) : filteredComments.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground bg-accent/30 rounded-lg">
                <MessageSquare className="h-8 w-8 mx-auto mb-2 opacity-50" />
                <p>No messages for this week</p>
                {!isOfficeStaff && isCurrentWeek && (
                  <p className="text-sm mt-1">Send a message using the form above</p>
                )}
                {isOfficeStaff && selectedLocation !== 'all' && (
                  <p className="text-sm mt-1">Try selecting "All Locations"</p>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {filteredComments.map((comment, index) => {
                  const reads = messageReads[comment.id] || [];
                  const replies = messageReplies[comment.id] || [];
                  const isReplying = replyingTo === comment.id;
                  const isExpanded = expandedMessages.has(comment.id);
                  const hasReplies = replies.length > 0;
                  const dateKey = format(new Date(comment.created_at), 'yyyy-MM-dd');
                  const prevDateKey = index > 0
                    ? format(new Date(filteredComments[index - 1].created_at), 'yyyy-MM-dd')
                    : null;
                  const showDateHeader = viewMode === 'all' && dateKey !== prevDateKey;

                  const toggleExpanded = () => {
                    setExpandedMessages(prev => {
                      const newSet = new Set(prev);
                      if (newSet.has(comment.id)) {
                        newSet.delete(comment.id);
                      } else {
                        newSet.add(comment.id);
                      }
                      return newSet;
                    });
                  };

                  return (
                    <div key={comment.id}>
                      {showDateHeader && (
                        <div className="sticky top-0 z-10 bg-background/95 backdrop-blur px-2 py-1.5 mt-3 first:mt-0 border-b text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                          {format(new Date(comment.created_at), 'EEEE, MMMM d, yyyy')}
                        </div>
                      )}
                      <Collapsible
                        open={isExpanded}
                        onOpenChange={toggleExpanded}
                      >
                      <div className={`border rounded-lg transition-colors ${
                        comment.is_portal_user
                          ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800'
                          : (index % 2 === 0 ? 'bg-card' : 'bg-muted/30')
                      } ${isExpanded ? 'ring-1 ring-primary/20' : ''}`}>
                        {/* Message Header */}
                        <CollapsibleTrigger asChild>
                          <div className="flex items-center gap-3 p-3 cursor-pointer hover:bg-accent/50 transition-colors">
                            <ChevronDown className={`h-4 w-4 text-muted-foreground shrink-0 transition-transform ${isExpanded ? 'rotate-0' : '-rotate-90'}`} />
                            
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-medium text-sm">
                                  {isOfficeStaff 
                                    ? (comment.employee?.name || 'Unknown') 
                                    : (comment.employee_id === user?.id ? 'You' : (comment.employee?.name || 'Office'))}
                                </span>
                                {comment.is_portal_user && (
                                  <Badge className="text-xs px-1.5 py-0 bg-amber-500 hover:bg-amber-500 text-white border-transparent">
                                    Portal User
                                  </Badge>
                                )}
                                {comment.recipient && (
                                  <span className="text-xs text-muted-foreground">
                                    → {comment.recipient_id === user?.id ? 'You' : comment.recipient.name}
                                  </span>
                                )}
                                {comment.location && (
                                  <Badge variant="secondary" className="text-xs px-1.5 py-0">
                                    {comment.location.name}
                                  </Badge>
                                )}
                                {hasReplies && (
                                  <Badge variant="outline" className="text-xs px-1.5 py-0 bg-green-500/10 text-green-700 border-green-200">
                                    {replies.length} {replies.length === 1 ? 'reply' : 'replies'}
                                  </Badge>
                                )}
                              </div>
                              <p className="text-sm text-muted-foreground truncate mt-0.5">
                                {comment.comment_text.length > 60 
                                  ? comment.comment_text.substring(0, 60) + '...' 
                                  : comment.comment_text}
                              </p>
                            </div>
                            
                            <div className="flex items-center gap-2 shrink-0">
                              {/* Read indicator - Office staff only */}
                              {isOfficeStaff && reads.length > 0 && (
                                <div className="flex items-center gap-1">
                                  <Eye className="h-3 w-3 text-green-600" />
                                  <span className="text-xs text-green-600">{reads.length}</span>
                                </div>
                              )}
                              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                <Calendar className="h-3 w-3" />
                                {format(new Date(comment.created_at), 'MMM d, h:mm a')}
                              </div>
                            </div>
                          </div>
                        </CollapsibleTrigger>
                        
                        {/* Expanded Content */}
                        <CollapsibleContent>
                          <div className="border-t px-4 py-3 space-y-3">
                            {/* Full Message */}
                            <div className="bg-accent/30 rounded-lg p-3">
                              <p className="text-sm whitespace-pre-wrap">{comment.comment_text}</p>
                              {comment.work_log_ids && comment.work_log_ids.length > 0 && (
                                <div className="flex items-center gap-2 mt-2">
                                  <span className="text-xs text-muted-foreground">
                                    📎 Linked to {comment.work_log_ids.length} work {comment.work_log_ids.length === 1 ? 'item' : 'items'}
                                  </span>
                                  {isOfficeStaff && (
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="h-6 text-xs"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        navigate(`/finance/this-week?workLogIds=${comment.work_log_ids!.join(',')}`);
                                      }}
                                    >
                                      <FileText className="h-3 w-3 mr-1" />
                                      View Items
                                    </Button>
                                  )}
                                </div>
                              )}
                            </div>

                            {/* Employee ID with view work link - Office staff only */}
                            {isOfficeStaff && (
                              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                <span>Employee ID: {comment.employee?.employee_id || 'N/A'}</span>
                                <Button
                                  variant="link"
                                  size="sm"
                                  className="h-auto p-0 text-xs text-primary"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    navigate(`/finance/this-week?employeeId=${comment.employee_id}`);
                                  }}
                                >
                                  View all work →
                                </Button>
                              </div>
                            )}
                            
                            {/* Replies */}
                            {hasReplies && (
                              <div className="space-y-2">
                                {!isOfficeStaff && <p className="text-xs font-medium text-muted-foreground">Replies from Office:</p>}
                                {replies.map((reply) => (
                                  <div 
                                    key={reply.id} 
                                    className="bg-primary/5 border-l-2 border-primary rounded-lg p-3"
                                  >
                                    <div className="flex items-center gap-2 mb-1">
                                      <Reply className="h-3 w-3 text-primary" />
                                      <span className="text-xs font-medium text-primary">
                                        {reply.user?.name || 'Office Team'}
                                      </span>
                                      <span className="text-xs text-muted-foreground">
                                        {format(new Date(reply.created_at), 'MMM d, h:mm a')}
                                      </span>
                                    </div>
                                    <p className="text-sm whitespace-pre-wrap">{reply.reply_text}</p>
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* No reply message - Employees only */}
                            {!isOfficeStaff && !hasReplies && (
                              <p className="text-sm text-muted-foreground italic">No reply yet</p>
                            )}

                            {/* Reply Input - Office staff only */}
                            {isOfficeStaff && (
                              <>
                                {isReplying ? (
                                  <div className="space-y-2">
                                    <Textarea
                                      placeholder="Type your reply..."
                                      value={replyInputs[comment.id] || ''}
                                      onChange={(e) => setReplyInputs(prev => ({ ...prev, [comment.id]: e.target.value }))}
                                      className="min-h-[60px] resize-none text-sm"
                                    />
                                    <div className="flex gap-2">
                                      <Button
                                        size="sm"
                                        onClick={() => handleSubmitReply(comment.id)}
                                        disabled={submittingReply || !replyInputs[comment.id]?.trim()}
                                      >
                                        <Send className="h-3 w-3 mr-1" />
                                        {submittingReply ? 'Sending...' : 'Send'}
                                      </Button>
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => setReplyingTo(null)}
                                      >
                                        Cancel
                                      </Button>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="flex items-center justify-between pt-2 border-t">
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setReplyingTo(comment.id);
                                      }}
                                    >
                                      <Reply className="h-3 w-3 mr-1" />
                                      Reply
                                    </Button>

                                    {/* Read By Section */}
                                    {reads.length > 0 && (
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="text-xs text-muted-foreground">Read by:</span>
                                        {reads.map((read) => (
                                          <Badge 
                                            key={read.id} 
                                            variant="outline" 
                                            className="text-xs px-1.5 py-0 bg-green-500/10 text-green-700 dark:text-green-400 border-green-500/20"
                                          >
                                            {read.user?.name || 'Unknown'}
                                          </Badge>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        </CollapsibleContent>
                      </div>
                      </Collapsible>
                    </div>
                  );
                })}
              </div>
            )}
           </CardContent>
         </Card>
           </>
         )}
       </div>
    </Layout>
  );
}

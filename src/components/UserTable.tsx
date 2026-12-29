import { useState } from "react";
import { User, UserRole } from "@/types/database";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Edit, Search, KeyRound, ChevronDown, Copy, Mail, Loader2, Trash2, LockOpen } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import { EditUserModal } from "@/components/EditUserModal";
import { Skeleton } from "@/components/ui/skeleton";
import { useTableSort } from "@/hooks/useTableSort";
import { SortableTableHead } from "@/components/SortableTableHead";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";

interface UserTableProps {
  users: (User & {
    location?: { name: string } | null;
    manager?: { name: string } | null;
    locations?: Array<{ name: string; is_primary: boolean }>;
    credentials_shared_at?: string | null;
    must_change_password?: boolean;
    locked_at?: string | null;
  })[];
  roleMap: Map<string, string>;
  isLoading: boolean;
  onRefresh: () => void;
  onCopyUser?: (user: User) => void;
  roleFilter: string;
  setRoleFilter: (value: string) => void;
  statusFilter: string;
  setStatusFilter: (value: string) => void;
  searchQuery: string;
  setSearchQuery: (value: string) => void;
  currentUserRole?: string | null;
}

const roleColors: Record<UserRole, string> = {
  employee: "bg-gray-500",
  manager: "bg-blue-500",
  finance: "bg-green-500",
  admin: "bg-red-500",
  super_admin: "bg-purple-500",
};

const LocationCell = ({ locations }: { locations: Array<{ name: string; is_primary: boolean }> }) => {
  const [expanded, setExpanded] = useState(false);
  const primaryIdx = locations.findIndex((l) => l.is_primary);
  const firstIdx = primaryIdx >= 0 ? primaryIdx : 0;
  const hiddenCount = locations.length - 1;

  const renderBadge = (loc: { name: string; is_primary: boolean }, idx: number) => (
    <Badge key={idx} variant={loc.is_primary ? "default" : "secondary"} className="text-xs">
      {loc.name}
      {loc.is_primary && " (Primary)"}
    </Badge>
  );

  if (!expanded) {
    return (
      <div className="flex flex-wrap items-center gap-1">
        {renderBadge(locations[firstIdx], firstIdx)}
        {hiddenCount > 0 && (
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="text-xs text-primary hover:underline whitespace-nowrap"
            title="Show all locations"
          >
            +{hiddenCount} more
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-1">
      {locations.map((loc, idx) => renderBadge(loc, idx))}
      {hiddenCount > 0 && (
        <button
          type="button"
          onClick={() => setExpanded(false)}
          className="text-xs text-muted-foreground hover:underline whitespace-nowrap"
        >
          Show less
        </button>
      )}
    </div>
  );
};

export const UserTable = ({
  users,
  roleMap,
  isLoading,
  onRefresh,
  onCopyUser,
  roleFilter,
  setRoleFilter,
  statusFilter,
  setStatusFilter,
  searchQuery,
  setSearchQuery,
  currentUserRole,
}: UserTableProps) => {
  const { toast } = useToast();
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [isTableOpen, setIsTableOpen] = useState(true);
  const [resendingFor, setResendingFor] = useState<string | null>(null);
  const [resettingFor, setResettingFor] = useState<string | null>(null);
  const [unlockingFor, setUnlockingFor] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [manualResetTarget, setManualResetTarget] = useState<User | null>(null);
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [manualResetComplete, setManualResetComplete] = useState(false);
  const [isSettingTemporaryPassword, setIsSettingTemporaryPassword] = useState(false);
  const isSuperAdmin = currentUserRole === "super_admin";
  const canSetTemporaryPassword = currentUserRole === "admin" || currentUserRole === "super_admin";

  const generateTemporaryPassword = () => {
    const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    const lower = "abcdefghijkmnopqrstuvwxyz";
    const numbers = "23456789";
    const special = "!@#$%";
    const all = upper + lower + numbers + special;

    const pick = (chars: string) => {
      const values = new Uint32Array(1);
      window.crypto.getRandomValues(values);
      return chars[values[0] % chars.length];
    };

    let password =
      pick(upper) +
      pick(lower) +
      pick(numbers) +
      pick(special);

    for (let i = password.length; i < 12; i += 1) {
      password += pick(all);
    }

    const chars = password.split("");
    for (let i = chars.length - 1; i > 0; i -= 1) {
      const values = new Uint32Array(1);
      window.crypto.getRandomValues(values);
      const j = values[0] % (i + 1);
      const current = chars[i];
      chars[i] = chars[j];
      chars[j] = current;
    }

    return chars.join("");
  };

  const openManualResetDialog = (user: User) => {
    setManualResetTarget(user);
    setTemporaryPassword(generateTemporaryPassword());
    setManualResetComplete(false);
  };

  const closeManualResetDialog = () => {
    if (isSettingTemporaryPassword) return;
    setManualResetTarget(null);
    setTemporaryPassword("");
    setManualResetComplete(false);
  };

  const copyTemporaryPassword = async () => {
    if (!temporaryPassword) return;
    await navigator.clipboard.writeText(temporaryPassword);
    toast({ title: "Temporary password copied" });
  };

  const handleManualPasswordReset = async () => {
    if (!manualResetTarget) return;

    if (temporaryPassword.length < 8) {
      toast({
        title: "Password too short",
        description: "Temporary password must be at least 8 characters.",
        variant: "destructive",
      });
      return;
    }

    if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/.test(temporaryPassword)) {
      toast({
        title: "Password needs more complexity",
        description: "Use uppercase, lowercase, and a number.",
        variant: "destructive",
      });
      return;
    }

    setIsSettingTemporaryPassword(true);
    try {
      const { data, error } = await supabase.functions.invoke("reset-user-password", {
        body: { userId: manualResetTarget.id, newPassword: temporaryPassword },
      });

      if (error) throw error;
      if (data && data.success === false) {
        throw new Error(data.error || "Failed to set temporary password");
      }

      setManualResetComplete(true);
      toast({
        title: "Temporary password set",
        description: `${manualResetTarget.name} must change it on next login.`,
      });
      onRefresh();
    } catch (err: any) {
      console.error("reset-user-password error:", err);
      toast({
        title: "Failed to set temporary password",
        description: err.message || "Unknown error",
        variant: "destructive",
      });
    } finally {
      setIsSettingTemporaryPassword(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      const { data, error } = await supabase.functions.invoke("delete-user", {
        body: { user_id: deleteTarget.id },
      });
      if (error) throw error;
      if (data && data.success === false) {
        throw new Error(data.error || "Failed to delete user");
      }
      const cleanupErrors: string[] = Array.isArray(data?.errors) ? data.errors : [];
      if (cleanupErrors.length > 0) {
        toast({
          title: "Login disabled, cleanup incomplete",
          description: `${deleteTarget.name}'s auth account was removed, but ${cleanupErrors.length} cleanup step(s) failed. Check function logs.`,
          variant: "destructive",
        });
      } else {
        toast({
          title: "User deleted",
          description: `${deleteTarget.name} has been permanently removed.`,
        });
      }
      setDeleteTarget(null);
      onRefresh();
    } catch (err: any) {
      console.error("delete-user error:", err);
      toast({
        title: "Failed to delete user",
        description: err.message || "Unknown error",
        variant: "destructive",
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleUnlock = async (user: User) => {
    setUnlockingFor(user.id);
    try {
      const { error } = await supabase.rpc("unlock_internal_user", { _user_id: user.id });
      if (error) throw error;
      toast({
        title: "Account unlocked",
        description: `${user.name} can sign in again.`,
      });
      onRefresh();
    } catch (err: any) {
      console.error("unlock_internal_user error:", err);
      toast({
        title: "Failed to unlock account",
        description: err.message || "Unknown error",
        variant: "destructive",
      });
    } finally {
      setUnlockingFor(null);
    }
  };

  const sendAccountEmail = async (
    user: User,
    mode: "welcome" | "reset",
  ) => {
    if (!user.email) {
      toast({ title: "No email on file", variant: "destructive" });
      return;
    }
    const setter = mode === "reset" ? setResettingFor : setResendingFor;
    setter(user.id);
    try {
      const { data, error } = await supabase.functions.invoke("send-welcome-email", {
        body: { email: user.email, name: user.name, mode },
      });
      if (error) throw error;
      if (data && data.success === false) {
        throw new Error(data.error || "Failed to send email");
      }
      toast({
        title: mode === "reset" ? "Password reset email sent" : "Setup email resent",
        description: `Sent to ${user.email}.`,
      });
    } catch (err: any) {
      console.error("send-welcome-email error:", err);
      toast({
        title: "Failed to send email",
        description: err.message || "Unknown error",
        variant: "destructive",
      });
    } finally {
      setter(null);
    }
  };

  const { sortedData: sortedUsers, sortColumn, sortDirection, handleSort } = useTableSort(users, {
    getValue: (u, col) => {
      switch (col) {
        case "employee_id": return u.employee_id || "";
        case "name": return u.name;
        case "email": return u.email || "";
        case "location": return (u.locations && u.locations[0]?.name) || "";
        case "role": return roleMap.get(u.id) || u.role;
        case "manager": return u.manager?.name || "";
        case "is_active": return u.is_active;
        default: return "";
      }
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <Card>
      <Collapsible open={isTableOpen} onOpenChange={setIsTableOpen}>
        <CardHeader className="cursor-pointer" onClick={() => setIsTableOpen(!isTableOpen)}>
          <div className="flex items-center gap-2">
            <ChevronDown className={cn("h-5 w-5 transition-transform", !isTableOpen && "-rotate-90")} />
            <div>
              <CardTitle>Users</CardTitle>
              <CardDescription>{users.length} user{users.length !== 1 ? 's' : ''}</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CollapsibleContent>
          <CardContent className="space-y-4">
            <div className="flex gap-4 items-center">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search by name, email, or employee ID..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9"
                />
              </div>
              <Select value={roleFilter} onValueChange={setRoleFilter}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder="Filter by role" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Roles</SelectItem>
                  <SelectItem value="employee">Employee</SelectItem>
                  <SelectItem value="manager">Manager</SelectItem>
                  <SelectItem value="finance">Finance</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder="Filter by status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>

      <div className="border rounded-lg">
        <Table>
          <TableHeader>
            <TableRow>
              <SortableTableHead column="employee_id" sortColumn={sortColumn} sortDirection={sortDirection} onSort={handleSort}>Employee ID</SortableTableHead>
              <SortableTableHead column="name" sortColumn={sortColumn} sortDirection={sortDirection} onSort={handleSort}>Name</SortableTableHead>
              <SortableTableHead column="email" sortColumn={sortColumn} sortDirection={sortDirection} onSort={handleSort}>Email</SortableTableHead>
              <SortableTableHead column="location" sortColumn={sortColumn} sortDirection={sortDirection} onSort={handleSort}>Location</SortableTableHead>
              <SortableTableHead column="role" sortColumn={sortColumn} sortDirection={sortDirection} onSort={handleSort}>Role</SortableTableHead>
              <SortableTableHead column="manager" sortColumn={sortColumn} sortDirection={sortDirection} onSort={handleSort}>Manager</SortableTableHead>
              <SortableTableHead column="is_active" sortColumn={sortColumn} sortDirection={sortDirection} onSort={handleSort}>Status</SortableTableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortedUsers.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                  No users found
                </TableCell>
              </TableRow>
            ) : (
              sortedUsers.map((user) => {
                const userRole = (roleMap.get(user.id) || user.role) as UserRole;
                return (
                  <TableRow key={user.id}>
                    <TableCell className="font-medium">{user.employee_id}</TableCell>
                    <TableCell>{user.name}</TableCell>
                    <TableCell>{user.email}</TableCell>
                    <TableCell className="max-w-[220px]">
                      {user.locations && user.locations.length > 0 ? (
                        <LocationCell locations={user.locations} />
                      ) : (
                        <span className="text-muted-foreground">Not Assigned</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge className={roleColors[userRole]}>
                        {userRole}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {user.manager?.name || (
                        <span className="text-muted-foreground">None</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Badge variant={user.is_active ? "default" : "secondary"}>
                          {user.is_active ? "Active" : "Inactive"}
                        </Badge>
                        {user.locked_at && (
                          <Badge variant="destructive" className="whitespace-nowrap">
                            Locked (inactivity)
                          </Badge>
                        )}
                        {user.must_change_password && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 px-2 text-orange-600 border-orange-300 hover:bg-orange-50 gap-1"
                            onClick={() => sendAccountEmail(user, "welcome")}
                            disabled={resendingFor === user.id}
                            title="Resend account setup email"
                          >
                            {resendingFor === user.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Mail className="h-3 w-3" />
                            )}
                            Resend Email
                          </Button>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        {user.locked_at && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleUnlock(user)}
                            disabled={unlockingFor === user.id}
                          >
                            {unlockingFor === user.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <LockOpen className="h-4 w-4" />
                            )}
                            Unlock
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setEditingUser(user)}
                          title="Edit user"
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onCopyUser?.(user)}
                          title="Copy user"
                        >
                          <Copy className="h-4 w-4" />
                        </Button>
                        {canSetTemporaryPassword && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openManualResetDialog(user)}
                            title="Set temporary password"
                          >
                            <KeyRound className="h-4 w-4" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => sendAccountEmail(user, "reset")}
                          disabled={resettingFor === user.id}
                          title="Send password reset email"
                        >
                          {resettingFor === user.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Mail className="h-4 w-4" />
                          )}
                        </Button>
                        {isSuperAdmin && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setDeleteTarget(user)}
                            title="Permanently delete user"
                            className="text-destructive hover:text-destructive hover:bg-destructive/10"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {editingUser && (
        <EditUserModal
          user={editingUser}
          userRole={roleMap.get(editingUser.id) || editingUser.role}
          open={!!editingUser}
          onOpenChange={(open) => !open && setEditingUser(null)}
          onSuccess={() => {
            setEditingUser(null);
            onRefresh();
          }}
        />
      )}

      <Dialog open={!!manualResetTarget} onOpenChange={(open) => !open && closeManualResetDialog()}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Set temporary password</DialogTitle>
            <DialogDescription>
              {manualResetTarget?.name} will use this password once, then must create a new password on login.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="temporary-password">Temporary password</Label>
              <div className="flex gap-2">
                <Input
                  id="temporary-password"
                  value={temporaryPassword}
                  onChange={(e) => setTemporaryPassword(e.target.value)}
                  disabled={isSettingTemporaryPassword || manualResetComplete}
                  autoComplete="new-password"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setTemporaryPassword(generateTemporaryPassword())}
                  disabled={isSettingTemporaryPassword || manualResetComplete}
                >
                  Generate
                </Button>
              </div>
            </div>
            {manualResetComplete && (
              <div className="rounded-md border border-primary/30 bg-primary/5 p-3 text-sm">
                Password is set. Copy it now; this dialog is the only place it will be shown.
              </div>
            )}
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={closeManualResetDialog} disabled={isSettingTemporaryPassword}>
              {manualResetComplete ? "Done" : "Cancel"}
            </Button>
            {manualResetComplete ? (
              <Button type="button" onClick={copyTemporaryPassword}>
                Copy password
              </Button>
            ) : (
              <Button type="button" onClick={handleManualPasswordReset} disabled={isSettingTemporaryPassword}>
                {isSettingTemporaryPassword ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    Setting...
                  </>
                ) : (
                  "Set password"
                )}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && !isDeleting && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Permanently delete this user?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete <strong>{deleteTarget?.name}</strong> ({deleteTarget?.email}),
              their login, role assignments, messages, error reports, and related records.
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleDeleteUser();
              }}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Deleting...
                </>
              ) : (
                "Delete permanently"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

          </CardContent>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
};

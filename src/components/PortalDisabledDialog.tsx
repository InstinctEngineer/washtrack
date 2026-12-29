import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { getPortalLockMessage } from '@/lib/accountLock';

export interface DisabledPortalAccount {
  reason: string | null;
  phone: string | null;
}

interface Props {
  /** The disabled account to explain, or null when there is nothing to show. */
  account: DisabledPortalAccount | null;
  onClose: () => void;
}

export const PortalDisabledDialog = ({ account, onClose }: Props) => {
  if (!account) return null;
  const { title, text } = getPortalLockMessage(account.reason);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{text}</DialogDescription>
        </DialogHeader>
        {account.phone && (
          <div className="py-2 text-center text-lg font-semibold">{account.phone}</div>
        )}
        <DialogFooter>
          <Button onClick={onClose} className="w-full">OK</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

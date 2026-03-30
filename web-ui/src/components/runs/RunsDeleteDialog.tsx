import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Session } from "@/hooks/queries";

export type DeleteConfirmState =
  | { kind: "session"; session: Session }
  | { kind: "batch"; sessionCount: number };

export type RunsDeleteDialogProps = {
  open: boolean;
  deleteConfirm: DeleteConfirmState | null;
  onOpenChange: (open: boolean) => void;
  onCancel: () => void;
  onConfirm: () => void;
  deleteSessionPending: boolean;
  deleteBatchPending: boolean;
};

export function RunsDeleteDialog({
  open,
  deleteConfirm,
  onOpenChange,
  onCancel,
  onConfirm,
  deleteSessionPending,
  deleteBatchPending,
}: RunsDeleteDialogProps) {
  const busy = deleteSessionPending || deleteBatchPending;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          if (busy) return;
          onOpenChange(false);
        }
      }}
    >
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>
            {deleteConfirm?.kind === "batch"
              ? "Delete batch?"
              : "Delete session?"}
          </DialogTitle>
          <DialogDescription>
            {deleteConfirm?.kind === "batch"
              ? `This will delete this batch and all ${deleteConfirm.sessionCount} session(s). Dev servers will be stopped and files on disk will be removed.`
              : "Dev server will be stopped and project files on disk will be removed."}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={busy}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? (
              <>
                <Loader2 className="w-3 h-3 animate-spin" />
                Deleting…
              </>
            ) : (
              "Delete"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

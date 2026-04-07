import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Outlet, useNavigate, useParams } from "react-router";
import {
  useBatches,
  useBatch,
  useRunningSessions,
  useDeleteSession,
  useDeleteBatch,
  useRunBatch,
  type Session,
  type Batch,
} from "@/hooks/queries";
import {
  RunsDeleteDialog,
  type DeleteConfirmState,
} from "@/components/runs/RunsDeleteDialog";
import { RunsHeader } from "@/components/runs/RunsHeader";
import { PortStatusFloat } from "@/components/runs/PortStatus";

export type RunsOutletContext = {
  requestDeleteSession: (session: Session) => void;
  /** Loaded in layout when `batchId` is set (detail route). */
  selectedBatch: Batch | undefined;
  batchId: number | null;
};

export default function RunsLayout() {
  const { batchId: batchIdParam } = useParams<{ batchId?: string }>();
  const batchId = batchIdParam ? +batchIdParam : null;
  const [deleteConfirm, setDeleteConfirm] = useState<DeleteConfirmState | null>(
    null,
  );

  const { data: batches, refetch: refetchBatches } = useBatches();
  const { data: selectedBatch } = useBatch(batchId);
  const { data: runningSessions } = useRunningSessions();
  const deleteBatch = useDeleteBatch();
  const deleteSession = useDeleteSession();
  const runBatch = useRunBatch();
  const navigate = useNavigate();

  const runnableSessions = useMemo(() => {
    if (batchId !== null && selectedBatch?.sessions) {
      return selectedBatch.sessions.filter(
        (s) => s.status === "uninitialized" || s.status === "setup_failed",
      );
    }
    return (
      runningSessions?.filter(
        (s) => s.status === "uninitialized" || s.status === "setup_failed",
      ) ?? []
    );
  }, [batchId, selectedBatch?.sessions, runningSessions]);

  function handleRunBatch() {
    if (!batchId) {
      toast.message("Select a batch from the dropdown first");
      return;
    }
    runBatch.mutate(batchId, {
      onSuccess: (data) => {
        const started = data.results.filter((r) => r.status === "started").length;
        const failed = data.results.filter((r) => r.status === "failed").length;
        const parts: string[] = [];
        if (started > 0) parts.push(`Started ${started}`);
        if (failed > 0) parts.push(`${failed} failed to start`);
        if (data.skippedNotRunnable > 0) {
          parts.push(`${data.skippedNotRunnable} skipped (already active)`);
        }
        if (parts.length === 0) {
          toast.message("No sessions were ready to run");
        } else {
          toast.success(parts.join(" · "));
        }
      },
      onError: (err) =>
        toast.error(err instanceof Error ? err.message : "Run batch failed"),
    });
  }

  function requestDeleteSession(session: Session) {
    setDeleteConfirm({ kind: "session", session });
  }

  function requestDeleteBatch() {
    if (!batchId) return;
    const n = selectedBatch?.sessions?.length ?? 0;
    setDeleteConfirm({ kind: "batch", sessionCount: n });
  }

  function confirmDelete() {
    if (!deleteConfirm) return;
    if (deleteConfirm.kind === "session") {
      const session = deleteConfirm.session;
      deleteSession.mutate(session.id, {
        onSuccess: (data) => {
          setDeleteConfirm(null);
          toast.success("Session deleted");
          if (data.batchDeleted) navigate("/runs", { replace: true });
        },
        onError: (err) =>
          toast.error(
            err instanceof Error ? err.message : "Failed to delete session",
          ),
      });
      return;
    }
    if (!batchId) {
      setDeleteConfirm(null);
      return;
    }
    deleteBatch.mutate(batchId, {
      onSuccess: () => {
        setDeleteConfirm(null);
        toast.success("Batch deleted");
        navigate("/runs", { replace: true });
      },
      onError: (err) =>
        toast.error(
          err instanceof Error ? err.message : "Failed to delete batch",
        ),
    });
  }

  const outletContext: RunsOutletContext = {
    requestDeleteSession,
    selectedBatch: selectedBatch ?? undefined,
    batchId,
  };

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden">
      <RunsHeader
        batches={batches}
        selectedBatchId={batchId}
        selectedBatch={selectedBatch ?? undefined}
        runnableCount={runnableSessions.length}
        onRunBatch={handleRunBatch}
        runBatchPending={runBatch.isPending}
        onDeleteBatch={batchId ? requestDeleteBatch : () => {}}
        deleteBatchPending={deleteBatch.isPending}
        onRefreshBatches={refetchBatches}
      />

      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        <Outlet context={outletContext} />
      </div>

      <PortStatusFloat />

      <RunsDeleteDialog
        open={deleteConfirm !== null}
        deleteConfirm={deleteConfirm}
        onOpenChange={(open) => {
          if (!open) setDeleteConfirm(null);
        }}
        onCancel={() => setDeleteConfirm(null)}
        onConfirm={confirmDelete}
        deleteSessionPending={deleteSession.isPending}
        deleteBatchPending={deleteBatch.isPending}
      />
    </div>
  );
}

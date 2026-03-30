import { useState, useMemo, useEffect } from "react";
import { toast } from "sonner";
import { useNavigate, useParams } from "react-router";
import {
  useBatches,
  useBatch,
  useRunningSessions,
  useDeleteSession,
  useDeleteBatch,
  useRunBatch,
  type Session,
} from "@/hooks/queries";
import { AddModelsToBatch } from "@/components/runs/AddModelsToBatch";
import {
  RunsDeleteDialog,
  type DeleteConfirmState,
} from "@/components/runs/RunsDeleteDialog";
import { RunsEmptyState } from "@/components/runs/RunsEmptyState";
import { RunsHeader } from "@/components/runs/RunsHeader";
import { RunsPromptBanner } from "@/components/runs/RunsPromptBanner";
import { RunsSessionGrid } from "@/components/runs/RunsSessionGrid";

export default function Runs() {
  const [expandedRun, setExpandedRun] = useState<number | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<DeleteConfirmState | null>(
    null,
  );

  const { batchId: batchIdParam } = useParams<{ batchId?: string }>();
  const navigate = useNavigate();

  const selectedBatchId = useMemo(() => {
    if (!batchIdParam) return null;
    const id = parseInt(batchIdParam, 10);
    return Number.isFinite(id) ? id : null;
  }, [batchIdParam]);

  useEffect(() => {
    if (batchIdParam != null && selectedBatchId === null) {
      navigate("/runs", { replace: true });
    }
  }, [batchIdParam, selectedBatchId, navigate]);

  const { data: batches, refetch: refetchBatches } = useBatches();
  const { data: selectedBatch } = useBatch(selectedBatchId);
  const { data: runningSessions } = useRunningSessions();
  const deleteBatch = useDeleteBatch();
  const deleteSession = useDeleteSession();
  const runBatch = useRunBatch();

  const runnableSessions = useMemo(
    () =>
      selectedBatch?.sessions.filter(
        (s) => s.status === "uninitialized" || s.status === "setup_failed",
      ) ?? [],
    [selectedBatch?.sessions],
  );

  const inBatchKeys = useMemo(
    () =>
      new Set(
        (selectedBatch?.sessions ?? []).map(
          (s) => `${s.providerId}\0${s.modelId}`,
        ),
      ),
    [selectedBatch?.sessions],
  );

  function handleRunBatch() {
    if (!selectedBatchId) return;
    runBatch.mutate(selectedBatchId, {
      onSuccess: (data) => {
        const started = data.results.filter((r) => r.status === "started")
          .length;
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
    if (!selectedBatchId) return;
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
          setExpandedRun((prev) => (prev === session.id ? null : prev));
          if (data.batchDeleted) {
            navigate("/runs", { replace: true });
          }
        },
        onError: (err) =>
          toast.error(
            err instanceof Error ? err.message : "Failed to delete session",
          ),
      });
      return;
    }
    if (!selectedBatchId) {
      setDeleteConfirm(null);
      return;
    }
    deleteBatch.mutate(selectedBatchId, {
      onSuccess: () => {
        setDeleteConfirm(null);
        toast.success("Batch deleted");
        navigate("/runs", { replace: true });
        setExpandedRun(null);
      },
      onError: (err) =>
        toast.error(
          err instanceof Error ? err.message : "Failed to delete batch",
        ),
    });
  }

  const handleToggleExpand = (id: number) => {
    setExpandedRun((prev) => (prev === id ? null : id));
  };

  const sessionsToShow: Session[] =
    selectedBatch?.sessions ?? runningSessions ?? [];

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden">
      <RunsHeader
        batches={batches}
        selectedBatchId={selectedBatchId}
        onNavigateBatch={(id) => {
          if (id == null) navigate("/runs");
          else navigate(`/runs/${id}`);
        }}
        runnableCount={runnableSessions.length}
        onRunBatch={handleRunBatch}
        runBatchPending={runBatch.isPending}
        onDeleteBatch={requestDeleteBatch}
        deleteBatchPending={deleteBatch.isPending}
        onRefreshBatches={refetchBatches}
      />

      {selectedBatch?.prompt && (
        <RunsPromptBanner prompt={selectedBatch.prompt} />
      )}

      {selectedBatchId && (
        <div className="px-6 py-3 border-b bg-background">
          <AddModelsToBatch
            batchId={selectedBatchId}
            inBatchKeys={inBatchKeys}
          />
        </div>
      )}

      <div className="flex-1 p-4 overflow-auto">
        {sessionsToShow.length === 0 ? (
          <RunsEmptyState hasBatches={!!batches && batches.length > 0} />
        ) : (
          <RunsSessionGrid
            sessions={sessionsToShow}
            expandedSessionId={expandedRun}
            onToggleExpand={handleToggleExpand}
            showBatchName={!selectedBatchId}
            onRequestDeleteSession={requestDeleteSession}
            isDeletePending={deleteSession.isPending}
          />
        )}
      </div>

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

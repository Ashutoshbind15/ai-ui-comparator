import { Loader2, Play, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { BatchWithoutSessions } from "@/hooks/queries";
import { BatchSelector } from "./BatchSelector";
import { PortStatus } from "./PortStatus";

export type RunsHeaderProps = {
  batches: BatchWithoutSessions[] | undefined;
  selectedBatchId: number | null;
  onNavigateBatch: (id: number | null) => void;
  runnableCount: number;
  onRunBatch: () => void;
  runBatchPending: boolean;
  onDeleteBatch: () => void;
  deleteBatchPending: boolean;
  onRefreshBatches: () => void;
};

export function RunsHeader({
  batches,
  selectedBatchId,
  onNavigateBatch,
  runnableCount,
  onRunBatch,
  runBatchPending,
  onDeleteBatch,
  deleteBatchPending,
  onRefreshBatches,
}: RunsHeaderProps) {
  return (
    <div className="flex items-center justify-between px-6 py-3 border-b bg-background/80 backdrop-blur-lg z-10">
      <div className="flex items-center gap-4">
        <h1 className="text-lg font-semibold flex items-center gap-2">
          <span className="inline-block w-2 h-2 rounded-full bg-primary animate-pulse"></span>
          Live Comparison
        </h1>
        <PortStatus />
      </div>
      <div className="flex items-center gap-3">
        {batches && batches.length > 0 && (
          <BatchSelector
            batches={batches}
            selectedBatchId={selectedBatchId}
            onSelect={onNavigateBatch}
          />
        )}
        {selectedBatchId && runnableCount > 0 && (
          <Button
            size="sm"
            className="gap-2"
            onClick={onRunBatch}
            disabled={runBatchPending}
          >
            {runBatchPending ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Play className="w-3 h-3" />
            )}
            Run batch
          </Button>
        )}
        {selectedBatchId && (
          <Button
            variant="destructive"
            size="sm"
            className="gap-2"
            onClick={onDeleteBatch}
            disabled={deleteBatchPending}
          >
            {deleteBatchPending ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Trash2 className="w-3 h-3" />
            )}
            Delete batch
          </Button>
        )}
        <Button
          variant="outline"
          size="sm"
          className="gap-2"
          onClick={() => onRefreshBatches()}
        >
          <RefreshCw className="w-3 h-3" />
          Refresh
        </Button>
      </div>
    </div>
  );
}

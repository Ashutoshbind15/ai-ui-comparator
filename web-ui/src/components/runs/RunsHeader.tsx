import { useMemo, useState } from "react";
import { Info, Loader2, Play, Plus, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { Batch, BatchWithoutSessions } from "@/hooks/queries";
import { BatchSelector } from "./BatchSelector";
import { AddModelsToBatchDialog } from "./AddModelsToBatch";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

export type RunsHeaderProps = {
  batches: BatchWithoutSessions[] | undefined;
  selectedBatchId: number | null;
  selectedBatch: Batch | undefined;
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
  selectedBatch,
  runnableCount,
  onRunBatch,
  onDeleteBatch,
  deleteBatchPending,
  runBatchPending,
  onRefreshBatches,
}: RunsHeaderProps) {
  const [addModelsOpen, setAddModelsOpen] = useState(false);

  const inBatchKeys = useMemo(
    () =>
      new Set(
        (selectedBatch?.sessions ?? []).map(
          (s) => `${s.providerId}\0${s.modelId}`,
        ),
      ),
    [selectedBatch?.sessions],
  );

  const starterTemplate = selectedBatch?.sessions?.[0]?.starterTemplate;
  const hasPromptInfo =
    selectedBatch &&
    (selectedBatch.promptTitle.trim() !== "" ||
      selectedBatch.promptText.trim() !== "");

  return (
    <>
      <div className="flex items-center justify-between px-4 py-2 border-b bg-background/80 backdrop-blur-lg z-10 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {batches && batches.length > 0 && (
            <BatchSelector
              batches={batches}
              selectedBatchId={selectedBatchId}
            />
          )}

          {hasPromptInfo && (
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="gap-1.5 text-muted-foreground min-w-0"
                >
                  <Info className="w-3.5 h-3.5 shrink-0" />
                  <span className="max-w-[180px] truncate text-xs">
                    {selectedBatch.promptTitle || "Prompt details"}
                  </span>
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-96">
                <div className="space-y-3">
                  <div>
                    <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
                      Prompt
                    </p>
                    {selectedBatch.promptTitle && (
                      <p className="font-semibold text-sm mt-1">
                        {selectedBatch.promptTitle}
                      </p>
                    )}
                  </div>
                  {selectedBatch.promptText && (
                    <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-foreground/80 max-h-48 overflow-y-auto">
                      {selectedBatch.promptText}
                    </pre>
                  )}
                  {starterTemplate && (
                    <div className="flex items-center gap-2 pt-2 border-t">
                      <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
                        Template
                      </span>
                      <Badge variant="secondary" className="text-xs font-mono">
                        {starterTemplate}
                      </Badge>
                    </div>
                  )}
                </div>
              </PopoverContent>
            </Popover>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {selectedBatchId && (
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => setAddModelsOpen(true)}
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Add models</span>
            </Button>
          )}

          {selectedBatchId != null && runnableCount > 0 && (
            <Button
              size="sm"
              className="gap-1.5"
              onClick={onRunBatch}
              disabled={runBatchPending}
            >
              {runBatchPending ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Play className="w-3 h-3" />
              )}
              Run
            </Button>
          )}

          {selectedBatchId != null && (
            <Button
              variant="destructive"
              size="sm"
              className="gap-1.5"
              onClick={onDeleteBatch}
              disabled={deleteBatchPending}
            >
              {deleteBatchPending ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Trash2 className="w-3 h-3" />
              )}
              <span className="hidden sm:inline">Delete</span>
            </Button>
          )}

          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => onRefreshBatches()}
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {selectedBatchId != null && (
        <AddModelsToBatchDialog
          open={addModelsOpen}
          onOpenChange={setAddModelsOpen}
          batchId={selectedBatchId}
          inBatchKeys={inBatchKeys}
        />
      )}
    </>
  );
}

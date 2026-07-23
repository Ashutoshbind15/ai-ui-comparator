import { useState } from "react";
import { Info, Loader2, Play, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { Batch, BatchWithoutSessions } from "@/hooks/queries";
import { BatchSelector } from "./BatchSelector";
import { AddModelsToBatchDialog } from "./AddModelsToBatch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export type RunsHeaderProps = {
  batches: BatchWithoutSessions[] | undefined;
  selectedBatchId: number | null;
  selectedBatch: Batch | undefined;
  runnableCount: number;
  onRunBatch: () => void;
  runBatchPending: boolean;
  onDeleteBatch: () => void;
  deleteBatchPending: boolean;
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
}: RunsHeaderProps) {
  const [addModelsOpen, setAddModelsOpen] = useState(false);
  const summary = selectedBatch?.summary;
  const sessionInputs = summary?.inputGroups ?? [];
  const singleInput = sessionInputs.length === 1 ? sessionInputs[0] : null;
  const canAddModels = sessionInputs.length === 1;
  const batchKindLabel =
    summary?.kind === "single_input_many_models"
      ? "Multiple models, one input"
      : summary?.kind === "single_model_many_inputs"
        ? "One model, multiple inputs"
        : summary?.kind === "mixed"
          ? "Mixed configuration"
          : null;

  return (
    <>
      <div className="z-10 flex flex-wrap items-center justify-between gap-2 bg-background/80 px-2 py-2 backdrop-blur-lg sm:px-4">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {batches && batches.length > 0 && (
            <BatchSelector
              batches={batches}
              selectedBatchId={selectedBatchId}
            />
          )}

          {summary && sessionInputs.length > 0 && (
            <Dialog>
              <DialogTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="min-w-0 gap-1.5 text-muted-foreground"
                >
                  <Info className="h-3.5 w-3.5 shrink-0" />
                  <span className="max-w-[180px] truncate text-xs">
                    {singleInput
                      ? singleInput.promptTitle || "Prompt details"
                      : `${sessionInputs.length} session inputs`}
                  </span>
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle>
                    {singleInput
                      ? singleInput.promptTitle || "Prompt details"
                      : "Session inputs"}
                  </DialogTitle>
                  <DialogDescription>
                    {singleInput
                      ? "Shared prompt and starter for this batch."
                      : `${sessionInputs.length} distinct prompt/template combinations.`}
                  </DialogDescription>
                </DialogHeader>

                {singleInput ? (
                  <div className="space-y-4">
                    {singleInput.promptText && (
                      <pre className="max-h-[min(40vh,20rem)] overflow-y-auto whitespace-pre-wrap rounded-md bg-muted/40 px-3 py-2.5 font-mono text-xs leading-relaxed text-foreground/80">
                        {singleInput.promptText}
                      </pre>
                    )}
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                        Template
                      </span>
                      <Badge variant="secondary" className="font-mono text-xs">
                        {singleInput.starterTemplate}
                      </Badge>
                    </div>
                  </div>
                ) : (
                  <div className="max-h-[min(50vh,24rem)] space-y-4 overflow-y-auto">
                    {sessionInputs.map((input) => (
                      <div
                        key={`${input.promptId}-${input.starterTemplate}`}
                        className="space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <p className="truncate text-sm font-medium">
                            {input.promptTitle || "Untitled prompt"}
                          </p>
                          <Badge variant="outline" className="shrink-0">
                            {input.sessionCount} session
                            {input.sessionCount === 1 ? "" : "s"}
                          </Badge>
                        </div>
                        <p className="font-mono text-xs text-muted-foreground">
                          {input.starterTemplate}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </DialogContent>
            </Dialog>
          )}

          {batchKindLabel && (
            <Badge
              variant="outline"
              className="hidden text-[10px] uppercase tracking-wide lg:inline-flex"
            >
              {batchKindLabel}
            </Badge>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {selectedBatchId && (
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => setAddModelsOpen(true)}
              disabled={!canAddModels}
              title={
                canAddModels
                  ? undefined
                  : "Add models is only available for single-input batches"
              }
            >
              <Plus className="h-3.5 w-3.5" />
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
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Play className="h-3 w-3" />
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
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Trash2 className="h-3 w-3" />
              )}
              <span className="hidden sm:inline">Delete</span>
            </Button>
          )}
        </div>
      </div>

      {selectedBatchId != null && (
        <AddModelsToBatchDialog
          open={addModelsOpen}
          onOpenChange={setAddModelsOpen}
          batchId={selectedBatchId}
          existingSessions={selectedBatch?.sessions ?? []}
          inputGroup={singleInput}
        />
      )}
    </>
  );
}

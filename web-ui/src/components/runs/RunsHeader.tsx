import { useMemo, useState } from "react";
import { Info, Loader2, Play, Plus, Trash2 } from "lucide-react";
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

  const sessionInputs = useMemo(() => {
    const byKey = new Map<
      string,
      {
        promptId: number;
        promptTitle: string;
        promptText: string;
        starterTemplate: string;
        sessionCount: number;
      }
    >();

    for (const session of selectedBatch?.sessions ?? []) {
      const key = `${session.promptId}\0${session.starterTemplate}`;
      const existing = byKey.get(key);
      if (existing) {
        existing.sessionCount += 1;
        continue;
      }

      byKey.set(key, {
        promptId: session.promptId,
        promptTitle: session.promptTitle,
        promptText: session.promptText,
        starterTemplate: session.starterTemplate,
        sessionCount: 1,
      });
    }

    return [...byKey.values()];
  }, [selectedBatch?.sessions]);

  const hasPromptInfo = sessionInputs.length > 0;
  const singleInput = sessionInputs.length === 1 ? sessionInputs[0] : null;
  const modelCount = useMemo(() => {
    const keys = new Set(
      (selectedBatch?.sessions ?? []).map(
        (session) => `${session.providerId}\0${session.modelId}`,
      ),
    );
    return keys.size;
  }, [selectedBatch?.sessions]);
  const comparisonLabel =
    modelCount > 1 && sessionInputs.length === 1
      ? "Model vs model"
      : modelCount === 1 && sessionInputs.length > 1
        ? "Input vs input"
        : modelCount > 1 && sessionInputs.length > 1
          ? "Mixed batch"
          : null;

  return (
    <>
      <div className="flex items-center justify-between px-4 py-2 bg-background/80 backdrop-blur-lg z-10 gap-2">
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
                    {singleInput
                      ? singleInput.promptTitle || "Prompt details"
                      : `${sessionInputs.length} session inputs`}
                  </span>
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-96">
                {singleInput ? (
                  <div className="space-y-3">
                    <div>
                      <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
                        Prompt
                      </p>
                      {singleInput.promptTitle && (
                        <p className="font-semibold text-sm mt-1">
                          {singleInput.promptTitle}
                        </p>
                      )}
                    </div>
                    {singleInput.promptText && (
                      <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-foreground/80 max-h-48 overflow-y-auto">
                        {singleInput.promptText}
                      </pre>
                    )}
                    <div className="flex items-center gap-2 pt-2 border-t">
                      <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
                        Template
                      </span>
                      <Badge variant="secondary" className="text-xs font-mono">
                        {singleInput.starterTemplate}
                      </Badge>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <p className="text-sm text-muted-foreground">
                      This batch contains {sessionInputs.length} distinct
                      prompt/template combinations.
                    </p>
                    <div className="space-y-2 max-h-64 overflow-y-auto">
                      {sessionInputs.map((input) => (
                        <div
                          key={`${input.promptId}-${input.starterTemplate}`}
                          className="rounded-md border p-3 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <p className="text-sm font-medium truncate">
                              {input.promptTitle || "Untitled prompt"}
                            </p>
                            <Badge variant="outline" className="shrink-0">
                              {input.sessionCount} session
                              {input.sessionCount === 1 ? "" : "s"}
                            </Badge>
                          </div>
                          <p className="text-xs text-muted-foreground font-mono">
                            {input.starterTemplate}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </PopoverContent>
            </Popover>
          )}

          {comparisonLabel && (
            <Badge variant="outline" className="text-[10px] uppercase tracking-wide">
              {comparisonLabel}
            </Badge>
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
        </div>
      </div>

      {selectedBatchId != null && (
        <AddModelsToBatchDialog
          open={addModelsOpen}
          onOpenChange={setAddModelsOpen}
          batchId={selectedBatchId}
          existingSessions={selectedBatch?.sessions ?? []}
        />
      )}
    </>
  );
}

import { useState, useMemo, useEffect } from "react";
import { Cpu, Loader2, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useModels,
  useAddBatchSessions,
  type BatchInputGroup,
  type ModelConfig,
  type Session,
  type ThinkingLevel,
} from "@/hooks/queries";
import { cn } from "@/lib/utils";

const REASONING_LABELS: Record<ThinkingLevel, string> = {
  off: "Off",
  minimal: "Minimal",
  low: "Low",
  medium: "Medium",
  high: "High",
  xhigh: "Extra high",
};

function reasoningLevelsForModel(m: ModelConfig): ThinkingLevel[] {
  const base: ThinkingLevel[] = [
    "off",
    "minimal",
    "low",
    "medium",
    "high",
  ];
  return m.supportsXhigh ? [...base, "xhigh"] : base;
}

type PickedModel = {
  modelId: string;
  providerId: string;
  thinkingLevel: ThinkingLevel;
};

export type AddModelsToBatchDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  batchId: number;
  existingSessions: Session[];
  inputGroup: BatchInputGroup | null;
};

export function AddModelsToBatchDialog({
  open,
  onOpenChange,
  batchId,
  existingSessions,
  inputGroup,
}: AddModelsToBatchDialogProps) {
  const [modelSearch, setModelSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [picked, setPicked] = useState<PickedModel[]>([]);

  const { data: modelsData } = useModels();
  const addSessions = useAddBatchSessions();
  const availableModels = modelsData?.models ?? [];

  const inBatchKeys = useMemo(() => {
    if (!inputGroup) return new Set<string>();
    return new Set(
      existingSessions
        .filter(
          (session) =>
            session.promptId === inputGroup.promptId &&
            session.starterTemplate === inputGroup.starterTemplate,
        )
        .map((session) => `${session.providerId}\0${session.modelId}`),
    );
  }, [existingSessions, inputGroup]);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(modelSearch), 200);
    return () => window.clearTimeout(t);
  }, [modelSearch]);

  const filteredModels = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    if (!q) return availableModels;
    return availableModels.filter((m) => {
      const hay =
        `${m.modelName} ${m.providerName} ${m.id} ${m.providerId}`.toLowerCase();
      return hay.includes(q);
    });
  }, [availableModels, debouncedSearch]);

  const pickedWithReasoning = useMemo(
    () =>
      picked.filter((p) =>
        availableModels.some(
          (m) =>
            m.id === p.modelId &&
            m.providerId === p.providerId &&
            m.supportsReasoning,
        ),
      ),
    [picked, availableModels],
  );

  function toggleModel(modelId: string, providerId: string) {
    const key = `${providerId}\0${modelId}`;
    setPicked((prev) => {
      const has = prev.some(
        (p) => p.providerId === providerId && p.modelId === modelId,
      );
      if (has) {
        return prev.filter(
          (p) => !(p.providerId === providerId && p.modelId === modelId),
        );
      }
      if (inBatchKeys.has(key)) return prev;
      const cfg = availableModels.find(
        (m) => m.id === modelId && m.providerId === providerId,
      );
      return [
        ...prev,
        {
          modelId,
          providerId,
          thinkingLevel: cfg?.supportsReasoning ? "medium" : "off",
        },
      ];
    });
  }

  function setThinkingLevel(
    modelId: string,
    providerId: string,
    thinkingLevel: ThinkingLevel,
  ) {
    setPicked((prev) =>
      prev.map((p) =>
        p.modelId === modelId && p.providerId === providerId
          ? { ...p, thinkingLevel }
          : p,
      ),
    );
  }

  async function handleAdd() {
    if (picked.length === 0 || !inputGroup) return;
    try {
      const result = await addSessions.mutateAsync({
        batchId,
        sessions: picked.map((p) => ({
          modelConfig: {
            providerId: p.providerId,
            id: p.modelId,
          },
          promptId: inputGroup.promptId,
          starterTemplate: inputGroup.starterTemplate,
          thinkingLevel: p.thinkingLevel,
        })),
      });
      const n = result.added.length;
      const d = result.skippedDuplicates.length;
      if (n > 0) {
        toast.success(
          d > 0
            ? `Added ${n} model(s); ${d} already in batch`
            : `Added ${n} model(s) to batch`,
        );
      } else if (d > 0) {
        toast.message("All selected models were already in this batch");
      }
      setPicked([]);
      setModelSearch("");
      setDebouncedSearch("");
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to add models");
    }
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setPicked([]);
      setModelSearch("");
      setDebouncedSearch("");
    }
    onOpenChange(nextOpen);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="flex max-h-[min(36rem,calc(100vh-2rem))] flex-col gap-0 overflow-hidden p-0 sm:max-w-md">
        <DialogHeader className="shrink-0 space-y-1.5 border-b px-6 py-4 text-left">
          <DialogTitle>Add models to batch</DialogTitle>
          <DialogDescription>
            Reuse the batch&apos;s shared prompt and starter template.
          </DialogDescription>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-6 py-4">
          <div className="shrink-0 space-y-1.5">
            <Label className="text-xs text-muted-foreground">Session input</Label>
            {inputGroup ? (
              <div className="space-y-0.5">
                <div className="text-sm font-medium">{inputGroup.promptTitle}</div>
                <div className="text-xs text-muted-foreground">
                  {inputGroup.starterTemplate}
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Add models is only available for batches with one shared input.
              </p>
            )}
          </div>

          <div className="relative shrink-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Label htmlFor="add-model-search-dlg" className="sr-only">
              Search models
            </Label>
            <Input
              id="add-model-search-dlg"
              type="search"
              value={modelSearch}
              onChange={(e) => setModelSearch(e.target.value)}
              placeholder="Search models..."
              className="pl-9"
              autoComplete="off"
              spellCheck={false}
              disabled={addSessions.isPending}
            />
          </div>

          {availableModels.length === 0 ? (
            <p className="py-2 text-sm text-muted-foreground">
              No models available
            </p>
          ) : (
            <div className="h-[min(12rem,32vh)] shrink-0 overflow-y-auto overscroll-contain rounded-md bg-muted/30 p-2">
              <div className="flex flex-wrap content-start gap-2">
                {filteredModels.map((model: ModelConfig) => {
                  const key = `${model.providerId}\0${model.id}`;
                  const inBatch = inBatchKeys.has(key);
                  const isPicked = picked.some(
                    (p) =>
                      p.providerId === model.providerId &&
                      p.modelId === model.id,
                  );
                  return (
                    <button
                      key={`${model.id}-${model.providerId}`}
                      type="button"
                      disabled={inBatch || addSessions.isPending}
                      onClick={() => toggleModel(model.id, model.providerId)}
                      className={cn(
                        "inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition-all duration-150 select-none",
                        inBatch &&
                          "cursor-not-allowed bg-muted/30 opacity-40",
                        !inBatch &&
                          isPicked &&
                          "bg-primary text-primary-foreground shadow-sm",
                        !inBatch &&
                          !isPicked &&
                          "bg-background hover:bg-accent/60",
                      )}
                    >
                      <Cpu className="h-3.5 w-3.5 shrink-0 opacity-70" />
                      <span className="text-left leading-tight">
                        <span className="block font-medium">
                          {model.modelName}
                        </span>
                        <span className="block text-[10px] opacity-80">
                          {model.providerName}
                          {inBatch ? " · in batch" : ""}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {pickedWithReasoning.length > 0 && (
            <div className="shrink-0 space-y-2 rounded-md bg-muted/30 p-3">
              <div>
                <p className="text-sm font-medium">Reasoning effort</p>
                <p className="text-xs text-muted-foreground">
                  Per model. Only models that support extended thinking are
                  listed.
                </p>
              </div>
              <div className="space-y-2">
                {pickedWithReasoning.map((sel) => {
                  const meta = availableModels.find(
                    (m) =>
                      m.id === sel.modelId && m.providerId === sel.providerId,
                  );
                  if (!meta) return null;
                  const levels = reasoningLevelsForModel(meta);
                  return (
                    <div
                      key={`${sel.modelId}-${sel.providerId}`}
                      className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <span className="truncate pr-2 text-sm text-muted-foreground">
                        {meta.modelName}
                      </span>
                      <Select
                        value={sel.thinkingLevel}
                        onValueChange={(v) =>
                          setThinkingLevel(
                            sel.modelId,
                            sel.providerId,
                            v as ThinkingLevel,
                          )
                        }
                        disabled={addSessions.isPending}
                      >
                        <SelectTrigger className="w-full sm:w-[160px]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {levels.map((lv) => (
                            <SelectItem key={lv} value={lv}>
                              {REASONING_LABELS[lv]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="shrink-0 border-t px-6 py-3 sm:justify-end">
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={handleAdd}
            disabled={
              picked.length === 0 || addSessions.isPending || !inputGroup
            }
          >
            {addSessions.isPending ? (
              <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="mr-2 h-3.5 w-3.5" />
            )}
            Add {picked.length > 0 ? `(${picked.length})` : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import { useState, useMemo, useEffect } from "react";
import { Cpu, Loader2, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  useModels,
  useAddBatchSessions,
  type ModelConfig,
  type Session,
} from "@/hooks/queries";
import { cn } from "@/lib/utils";

export type AddModelsToBatchDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  batchId: number;
  existingSessions: Session[];
};

export function AddModelsToBatchDialog({
  open,
  onOpenChange,
  batchId,
  existingSessions,
}: AddModelsToBatchDialogProps) {
  const [modelSearch, setModelSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [picked, setPicked] = useState<
    { modelId: string; providerId: string }[]
  >([]);
  const [selectedInputKey, setSelectedInputKey] = useState<string | undefined>(
    undefined,
  );

  const { data: modelsData } = useModels();
  const addSessions = useAddBatchSessions();

  const inputOptions = useMemo(() => {
    const byId = new Map<
      string,
      {
        key: string;
        promptId: number;
        promptTitle: string;
        promptText: string;
        starterTemplate: string;
      }
    >();

    for (const session of existingSessions) {
      const key = `${session.promptId}\0${session.starterTemplate}`;
      if (!byId.has(key)) {
        byId.set(key, {
          key,
          promptId: session.promptId,
          promptTitle: session.promptTitle,
          promptText: session.promptText,
          starterTemplate: session.starterTemplate,
        });
      }
    }

    return [...byId.values()];
  }, [existingSessions]);

  const selectedInput = useMemo(() => {
    const effectiveInputKey =
      selectedInputKey && inputOptions.some((option) => option.key === selectedInputKey)
        ? selectedInputKey
        : inputOptions[0]?.key;

    if (!effectiveInputKey) return null;
    return inputOptions.find((option) => option.key === effectiveInputKey) ?? null;
  }, [inputOptions, selectedInputKey]);

  const inBatchKeys = useMemo(() => {
    if (!selectedInput) return new Set<string>();
    return new Set(
      existingSessions
        .filter(
          (session) =>
            session.promptId === selectedInput.promptId &&
            session.starterTemplate === selectedInput.starterTemplate,
        )
        .map((session) => `${session.providerId}\0${session.modelId}`),
    );
  }, [existingSessions, selectedInput]);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(modelSearch), 200);
    return () => window.clearTimeout(t);
  }, [modelSearch]);

  const filteredModels = useMemo(() => {
    const models = modelsData?.models ?? [];
    const q = debouncedSearch.trim().toLowerCase();
    if (!q) return models;
    return models.filter((m) => {
      const hay =
        `${m.modelName} ${m.providerName} ${m.id} ${m.providerId}`.toLowerCase();
      return hay.includes(q);
    });
  }, [modelsData?.models, debouncedSearch]);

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
      return [...prev, { modelId, providerId }];
    });
  }

  async function handleAdd() {
    if (picked.length === 0 || !selectedInput) return;
    try {
      const result = await addSessions.mutateAsync({
        batchId,
        sessions: picked.map((p) => ({
          modelConfig: {
            providerId: p.providerId,
            id: p.modelId,
          },
          promptId: selectedInput.promptId,
          starterTemplate: selectedInput.starterTemplate,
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
      setSelectedInputKey(undefined);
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
      setSelectedInputKey(undefined);
    }
    onOpenChange(nextOpen);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add models to batch</DialogTitle>
          <DialogDescription>
            Choose which existing session input these new models should use.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-2">
            <Label htmlFor="add-model-input-set">Session input</Label>
            {inputOptions.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                This batch has no reusable session inputs yet.
              </p>
            ) : (
              <Select
                value={
                  selectedInput ? selectedInput.key : selectedInputKey
                }
                onValueChange={setSelectedInputKey}
                disabled={addSessions.isPending}
              >
                <SelectTrigger id="add-model-input-set">
                  <SelectValue placeholder="Choose an input set" />
                </SelectTrigger>
                <SelectContent>
                  {inputOptions.map((option) => (
                    <SelectItem
                      key={option.key}
                      value={option.key}
                    >
                      {option.promptTitle} · {option.starterTemplate}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground pointer-events-none" />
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

          {(modelsData?.models ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground py-2">
              No models available
            </p>
          ) : (
            <div className="flex flex-wrap gap-2 max-h-56 overflow-y-auto">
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
                      "inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-all duration-150 select-none",
                      inBatch &&
                        "opacity-40 cursor-not-allowed border-muted bg-muted/30",
                      !inBatch &&
                        isPicked &&
                        "border-primary bg-primary text-primary-foreground shadow-sm",
                      !inBatch &&
                        !isPicked &&
                        "border-border hover:bg-accent/60",
                    )}
                  >
                    <Cpu className="w-3.5 h-3.5 shrink-0 opacity-70" />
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
          )}

          <div className="flex justify-end gap-2 pt-2">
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
                picked.length === 0 ||
                addSessions.isPending ||
                !selectedInput
              }
            >
              {addSessions.isPending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin mr-2" />
              ) : (
                <Plus className="w-3.5 h-3.5 mr-2" />
              )}
              Add {picked.length > 0 ? `(${picked.length})` : ""}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

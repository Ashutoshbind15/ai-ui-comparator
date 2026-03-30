import { useState, useMemo, useEffect } from "react";
import { Cpu, Loader2, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  useModels,
  useAddBatchSessions,
  type ModelConfig,
} from "@/hooks/queries";
import { cn } from "@/lib/utils";

export type AddModelsToBatchProps = {
  batchId: number;
  inBatchKeys: Set<string>;
};

export function AddModelsToBatch({
  batchId,
  inBatchKeys,
}: AddModelsToBatchProps) {
  const [open, setOpen] = useState(false);
  const [modelSearch, setModelSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [picked, setPicked] = useState<
    { modelId: string; providerId: string }[]
  >([]);

  const { data: modelsData } = useModels();
  const addSessions = useAddBatchSessions();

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
    if (picked.length === 0) return;
    try {
      const result = await addSessions.mutateAsync({
        batchId,
        modelConfigs: picked.map((p) => ({
          providerId: p.providerId,
          id: p.modelId,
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
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to add models");
    }
  }

  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      className="rounded-lg border bg-card/50"
    >
      <CollapsibleTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-between px-4 py-3 h-auto rounded-b-none border-0 data-[state=open]:rounded-b-none"
        >
          <span className="flex items-center gap-2 text-sm font-medium">
            <Plus className="w-4 h-4" />
            Add models to this batch
          </span>
          <span className="text-xs text-muted-foreground">
            {open ? "Hide" : "Show"}
          </span>
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="px-4 pb-4 pt-0 space-y-3 border-t">
          <p className="text-xs text-muted-foreground pt-3">
            New sessions use the same starter template as the rest of this batch.
          </p>
          <div className="space-y-2">
            <Label htmlFor="add-model-search" className="sr-only">
              Search models
            </Label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground pointer-events-none" />
              <Input
                id="add-model-search"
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
          </div>
          {(modelsData?.models ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground py-2">
              No models available
            </p>
          ) : (
            <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto">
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
          <div className="flex justify-end gap-2">
            <Button
              size="sm"
              onClick={handleAdd}
              disabled={picked.length === 0 || addSessions.isPending}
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
      </CollapsibleContent>
    </Collapsible>
  );
}

import { useState, useMemo, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Check,
  Loader2,
  ChevronDown,
  ChevronUp,
  FileText,
  Cpu,
  Plus,
  Pencil,
  Trash2,
  Save,
  X,
  Layers,
  Search,
  AlertCircle,
} from "lucide-react";
import { useNavigate } from "react-router";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  useModels,
  useCreateBatch,
  usePrompts,
  useCreatePrompt,
  useUpdatePrompt,
  useDeletePrompt,
  useStarters,
  type Prompt,
  type ModelConfig,
} from "@/hooks/queries";
import { toast } from "sonner";

const CUSTOM_PROMPT_ID = "__custom__";

type Model = {
  modelId: string;
  providerId: string;
};

export default function Requests() {
  const [selectedModels, setSelectedModels] = useState<Model[]>([]);
  const [selectedPromptId, setSelectedPromptId] = useState<string>("");
  const [customPromptTitle, setCustomPromptTitle] = useState("");
  const [customPromptText, setCustomPromptText] = useState("");
  const [isPromptExpanded, setIsPromptExpanded] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedStarterId, setSelectedStarterId] = useState("");
  const [modelSearch, setModelSearch] = useState("");
  const [debouncedModelSearch, setDebouncedModelSearch] = useState("");

  // Edit mode state
  const [editingPromptId, setEditingPromptId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");

  const navigate = useNavigate();
  const {
    data: modelsData,
    isLoading: modelsLoading,
    error: modelsError,
  } = useModels();
  const { data: startersData, isLoading: startersLoading } = useStarters();
  const { data: promptsData, isLoading: promptsLoading } = usePrompts();
  const createBatch = useCreateBatch();
  const createPrompt = useCreatePrompt();
  const updatePrompt = useUpdatePrompt();
  const deletePrompt = useDeletePrompt();

  const availableModels = modelsData?.models || [];
  const filteredModels = useMemo(() => {
    const q = debouncedModelSearch.trim().toLowerCase();
    if (!q) return availableModels;
    return availableModels.filter((m) => {
      const hay =
        `${m.modelName} ${m.providerName} ${m.id} ${m.providerId}`.toLowerCase();
      return hay.includes(q);
    });
  }, [availableModels, debouncedModelSearch]);
  const availableStarters = startersData || [];

  useEffect(() => {
    if (availableStarters.length === 0) return;
    setSelectedStarterId((prev) => {
      if (prev && availableStarters.some((s) => s.id === prev)) return prev;
      return availableStarters[0].id;
    });
  }, [availableStarters]);

  useEffect(() => {
    const t = window.setTimeout(
      () => setDebouncedModelSearch(modelSearch),
      200,
    );
    return () => window.clearTimeout(t);
  }, [modelSearch]);
  const storedPrompts = useMemo(
    () => promptsData?.prompts || [],
    [promptsData?.prompts],
  );

  const isCustomPrompt = selectedPromptId === CUSTOM_PROMPT_ID;

  const selectedPrompt = useMemo(() => {
    if (isCustomPrompt) return null;
    return (
      storedPrompts.find((p) => p.id.toString() === selectedPromptId) || null
    );
  }, [selectedPromptId, storedPrompts, isCustomPrompt]);

  const selectedStarter = useMemo(
    () => availableStarters.find((s) => s.id === selectedStarterId),
    [availableStarters, selectedStarterId],
  );

  const currentPromptText = isCustomPrompt
    ? customPromptText
    : selectedPrompt?.description || "";

  const toggleModel = (id: string, providerId: string) => {
    setSelectedModels((prev) => {
      const isSelected = prev.some(
        (mod) => mod.modelId === id && mod.providerId === providerId,
      );
      if (isSelected) {
        return prev.filter(
          (mod) => !(mod.modelId === id && mod.providerId === providerId),
        );
      }
      return [...prev, { modelId: id, providerId }];
    });
  };

  // Separate function to save custom prompt
  const handleSaveCustomPrompt = async () => {
    if (!customPromptTitle.trim() || !customPromptText.trim()) {
      toast.error("Please provide both title and description");
      return;
    }

    try {
      const saved = await createPrompt.mutateAsync({
        title: customPromptTitle.trim(),
        description: customPromptText.trim(),
      });
      toast.success("Prompt saved!");
      // Select the newly created prompt
      setSelectedPromptId(saved.id.toString());
      setCustomPromptTitle("");
      setCustomPromptText("");
    } catch (error) {
      console.error("Error saving prompt:", error);
      toast.error("Failed to save prompt");
    }
  };

  // Start editing a prompt
  const handleStartEdit = (prompt: Prompt) => {
    setEditingPromptId(prompt.id);
    setEditTitle(prompt.title);
    setEditDescription(prompt.description);
  };

  // Cancel editing
  const handleCancelEdit = () => {
    setEditingPromptId(null);
    setEditTitle("");
    setEditDescription("");
  };

  // Save edited prompt
  const handleSaveEdit = async () => {
    if (!editingPromptId || !editTitle.trim() || !editDescription.trim()) {
      toast.error("Please provide both title and description");
      return;
    }

    try {
      await updatePrompt.mutateAsync({
        id: editingPromptId,
        title: editTitle.trim(),
        description: editDescription.trim(),
      });
      toast.success("Prompt updated!");
      handleCancelEdit();
    } catch (error) {
      console.error("Error updating prompt:", error);
      toast.error("Failed to update prompt");
    }
  };

  // Remove from library only (canonical prompt remains for existing batches)
  const handleRemoveFromLibrary = async (libraryId: number, promptId: number) => {
    try {
      await deletePrompt.mutateAsync(libraryId);
      toast.success("Removed from library");
      if (selectedPromptId === promptId.toString()) {
        setSelectedPromptId("");
      }
    } catch (error) {
      console.error("Error removing prompt from library:", error);
      toast.error("Failed to remove from library");
    }
  };

  // Start comparison (batch creation only)
  const handleStartComparison = async () => {
    if (selectedModels.length === 0 || !selectedStarterId) {
      return;
    }

    let resolvedPromptId: number | undefined;
    if (isCustomPrompt) {
      if (!customPromptTitle.trim() || !customPromptText.trim()) {
        toast.error("Add a title and prompt text, or choose a saved prompt");
        return;
      }
    } else {
      if (!selectedPromptId || !currentPromptText.trim()) {
        return;
      }
      const parsed = parseInt(selectedPromptId, 10);
      if (Number.isNaN(parsed)) return;
      resolvedPromptId = parsed;
    }

    const modelConfigs = selectedModels
      .map((model) => {
        return {
          id: model.modelId,
          providerId: model.providerId,
        };
      })
      .filter((config) => config.providerId);

    setIsSubmitting(true);
    try {
      let promptId = resolvedPromptId;
      if (isCustomPrompt) {
        const saved = await createPrompt.mutateAsync({
          title: customPromptTitle.trim(),
          description: customPromptText.trim(),
        });
        promptId = saved.id;
        setSelectedPromptId(saved.id.toString());
        setCustomPromptTitle("");
        setCustomPromptText("");
      }
      if (promptId === undefined) {
        toast.error("Could not resolve prompt");
        return;
      }

      const created = await createBatch.mutateAsync({
        modelConfigs,
        promptId,
        starterTemplate: selectedStarterId,
      });

      toast.success("Batch created successfully!");
      navigate(`/runs/${created.batchId}`);
    } catch (error) {
      console.error("Error creating batch:", error);
      toast.error("Error creating batch. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const isLoading = modelsLoading || promptsLoading || startersLoading;
  const isEditing = editingPromptId !== null;

  if (isLoading) {
    return (
      <div className="container py-10 mx-auto max-w-4xl space-y-6">
        <div className="space-y-2">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-full max-w-xl" />
        </div>
        <Skeleton className="h-[220px] w-full rounded-xl" />
        <Skeleton className="h-14 w-full rounded-xl" />
        <Skeleton className="h-[180px] w-full rounded-xl" />
      </div>
    );
  }

  if (modelsError || !modelsData?.success) {
    return (
      <div className="container py-10 mx-auto max-w-4xl">
        <Alert variant="destructive">
          <AlertCircle className="size-4" />
          <AlertTitle>Could not load models</AlertTitle>
          <AlertDescription>
            {modelsError?.message ||
              modelsData?.error ||
              "Failed to load models"}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="container py-8 mx-auto max-w-4xl">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight mb-2">
          New Comparison
        </h1>
        <p className="text-muted-foreground text-sm">
          Select a prompt and models to compare their UI generation
          capabilities.
        </p>
      </div>

      <div className="space-y-6">
        {/* Prompt Selection */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-medium flex items-center gap-2">
              <FileText className="w-4 h-4" />
              Prompt
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Prompt Selector */}
            <div className="flex gap-3">
              <Select
                value={selectedPromptId}
                onValueChange={(value) => {
                  setSelectedPromptId(value);
                  setIsPromptExpanded(false);
                  handleCancelEdit();
                }}
              >
                <SelectTrigger className="flex-1">
                  <SelectValue placeholder="Select a prompt..." />
                </SelectTrigger>
                <SelectContent>
                  {storedPrompts.map((prompt) => (
                    <SelectItem key={prompt.id} value={prompt.id.toString()}>
                      {prompt.title}
                    </SelectItem>
                  ))}
                  <SelectItem value={CUSTOM_PROMPT_ID}>
                    <span className="flex items-center gap-2">
                      <Plus className="w-3 h-3 shrink-0" />
                      Write custom prompt...
                    </span>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Custom Prompt Input */}
            {isCustomPrompt && (
              <div className="space-y-3 rounded-lg border border-dashed bg-muted/30 p-4">
                <Input
                  value={customPromptTitle}
                  onChange={(e) => setCustomPromptTitle(e.target.value)}
                  placeholder="Prompt title"
                  disabled={isSubmitting}
                />
                <Textarea
                  value={customPromptText}
                  onChange={(e) => setCustomPromptText(e.target.value)}
                  placeholder="Describe what you want the AI to build..."
                  className="min-h-[120px] resize-y"
                  disabled={isSubmitting}
                />
                <div className="flex justify-end">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleSaveCustomPrompt}
                    disabled={
                      !customPromptTitle.trim() ||
                      !customPromptText.trim() ||
                      createPrompt.isPending
                    }
                  >
                    {createPrompt.isPending ? (
                      <Loader2 className="w-4 h-4 animate-spin mr-2" />
                    ) : (
                      <Save className="w-4 h-4 mr-2" />
                    )}
                    Save Prompt
                  </Button>
                </div>
              </div>
            )}

            {/* Prompt Preview (for stored prompts) */}
            {selectedPrompt && !isEditing && (
              <Collapsible
                open={isPromptExpanded}
                onOpenChange={setIsPromptExpanded}
                className="space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <CollapsibleTrigger asChild>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="gap-2 text-muted-foreground hover:text-foreground"
                    >
                      {isPromptExpanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                      <span>
                        {isPromptExpanded ? "Hide" : "Show"} prompt details
                      </span>
                    </Button>
                  </CollapsibleTrigger>

                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2"
                      onClick={() => handleStartEdit(selectedPrompt)}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-destructive hover:text-destructive"
                      onClick={() =>
                        handleRemoveFromLibrary(
                          selectedPrompt.libraryId,
                          selectedPrompt.id,
                        )
                      }
                      disabled={deletePrompt.isPending}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>

                <CollapsibleContent>
                  <div className="p-4 bg-muted/50 rounded-lg border text-sm">
                    <pre className="whitespace-pre-wrap font-sans leading-relaxed text-foreground/90">
                      {selectedPrompt.description}
                    </pre>
                  </div>
                </CollapsibleContent>
              </Collapsible>
            )}

            {/* Edit Mode */}
            {selectedPrompt && isEditing && (
              <div className="space-y-3 rounded-lg border bg-muted/30 p-4">
                <Input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  placeholder="Prompt title"
                  disabled={updatePrompt.isPending}
                />
                <Textarea
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  placeholder="Prompt description..."
                  className="min-h-[120px] resize-y"
                  disabled={updatePrompt.isPending}
                />
                <div className="flex justify-end gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleCancelEdit}
                    disabled={updatePrompt.isPending}
                  >
                    <X className="w-4 h-4 mr-2" />
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    onClick={handleSaveEdit}
                    disabled={
                      !editTitle.trim() ||
                      !editDescription.trim() ||
                      updatePrompt.isPending
                    }
                  >
                    {updatePrompt.isPending ? (
                      <Loader2 className="w-4 h-4 animate-spin mr-2" />
                    ) : (
                      <Save className="w-4 h-4 mr-2" />
                    )}
                    Save Changes
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Starter template */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-medium flex items-center gap-2">
              <Layers className="w-4 h-4" />
              Starter template
            </CardTitle>
          </CardHeader>
          <CardContent>
            {availableStarters.length === 0 ? (
              <div className="py-6 text-center text-muted-foreground text-sm">
                No starter templates available
              </div>
            ) : (
              <Select
                value={selectedStarterId}
                onValueChange={setSelectedStarterId}
                disabled={isSubmitting}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select a starter template...">
                    {selectedStarter?.name}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {availableStarters.map((starter) => (
                    <SelectItem key={starter.id} value={starter.id}>
                      <div className="flex flex-col gap-0.5 py-0.5 text-left max-w-[min(100vw-4rem,28rem)]">
                        <span className="font-medium leading-tight">
                          {starter.name}
                        </span>
                        <span className="text-xs text-muted-foreground font-normal leading-snug line-clamp-2">
                          {starter.description}
                        </span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </CardContent>
        </Card>

        {/* Model Selection */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-medium flex items-center gap-2">
                <Cpu className="w-4 h-4" />
                Models
              </CardTitle>
              <span className="text-xs text-muted-foreground">
                {selectedModels.length} selected
              </span>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="model-search" className="sr-only">
                Search models
              </Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                <Input
                  id="model-search"
                  type="search"
                  value={modelSearch}
                  onChange={(e) => setModelSearch(e.target.value)}
                  placeholder="Search models..."
                  disabled={isSubmitting}
                  className="pl-9"
                  autoComplete="off"
                  spellCheck={false}
                />
              </div>
            </div>
            {availableModels.length === 0 ? (
              <div className="py-8 text-center text-muted-foreground text-sm">
                No models available
              </div>
            ) : filteredModels.length === 0 ? (
              <div className="py-8 text-center text-muted-foreground text-sm">
                No models match &ldquo;{debouncedModelSearch.trim()}&rdquo;
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {filteredModels.map((model: ModelConfig) => {
                  const isSelected = selectedModels.some(
                    (mod) =>
                      mod.modelId === model.id &&
                      mod.providerId === model.providerId,
                  );
                  return (
                    <button
                      key={`${model.id}-${model.providerId}`}
                      type="button"
                      onClick={() => toggleModel(model.id, model.providerId)}
                      disabled={isSubmitting}
                      className={`
                        inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm
                        transition-all duration-150 select-none
                        ${
                          isSelected
                            ? "border-primary bg-primary text-primary-foreground shadow-sm"
                            : "border-border bg-background hover:border-primary/50 hover:bg-muted"
                        }
                        disabled:cursor-not-allowed disabled:opacity-50
                      `}
                    >
                      <span
                        className={`
                          flex size-4 shrink-0 items-center justify-center rounded border transition-colors duration-150
                          ${
                            isSelected
                              ? "border-primary-foreground/30 bg-primary-foreground/20"
                              : "border-muted-foreground/30"
                          }
                        `}
                      >
                        {isSelected && <Check className="size-3" />}
                      </span>
                      <span className="font-medium">{model.modelName}</span>
                      <Badge
                        variant="secondary"
                        className={`px-1.5 py-0 text-[10px] ${
                          isSelected
                            ? "border-0 bg-primary-foreground/20 text-primary-foreground"
                            : ""
                        }`}
                      >
                        {model.providerName}
                      </Badge>
                    </button>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Submit */}
        <div className="flex justify-end pt-2">
          <Button
            size="lg"
            onClick={handleStartComparison}
            disabled={
              selectedModels.length === 0 ||
              isSubmitting ||
              !currentPromptText.trim() ||
              !selectedStarterId
            }
            className="min-w-[180px]"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Creating...
              </>
            ) : (
              <>
                Start Comparison
                {selectedModels.length > 0 && (
                  <Badge
                    variant="secondary"
                    className="ml-2 bg-primary-foreground/20 text-primary-foreground border-0"
                  >
                    {selectedModels.length}
                  </Badge>
                )}
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}

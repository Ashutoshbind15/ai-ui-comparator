import { useEffect, useMemo, useState } from "react";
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
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Cpu,
  FileText,
  Layers,
  Loader2,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useNavigate } from "react-router";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  useCreateBatch,
  useCreatePrompt,
  useDeletePrompt,
  useModels,
  usePrompts,
  useStarters,
  useUpdatePrompt,
  type ModelConfig,
  type Prompt,
  type SessionDefinitionPayload,
  type ThinkingLevel,
} from "@/hooks/queries";
import { toast } from "sonner";

const CUSTOM_PROMPT_ID = "__custom__";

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

type ModelSelection = {
  modelId: string;
  providerId: string;
  thinkingLevel: ThinkingLevel;
};

type ComparisonMode = "many-models" | "many-inputs";

type InputDraft = {
  id: string;
  selectedPromptId: string;
  customPromptTitle: string;
  customPromptText: string;
  isPromptExpanded: boolean;
  starterTemplateId: string;
};

const createInputDraft = (starterTemplateId = ""): InputDraft => ({
  id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
  selectedPromptId: "",
  customPromptTitle: "",
  customPromptText: "",
  isPromptExpanded: false,
  starterTemplateId,
});

export default function Requests() {
  const [comparisonMode, setComparisonMode] =
    useState<ComparisonMode>("many-models");
  const [selectedModels, setSelectedModels] = useState<ModelSelection[]>([]);
  const [selectedSingleModel, setSelectedSingleModel] =
    useState<ModelSelection | null>(null);
  const [selectedPromptId, setSelectedPromptId] = useState<string>("");
  const [customPromptTitle, setCustomPromptTitle] = useState("");
  const [customPromptText, setCustomPromptText] = useState("");
  const [isPromptExpanded, setIsPromptExpanded] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedStarterId, setSelectedStarterId] = useState("");
  const [modelSearch, setModelSearch] = useState("");
  const [debouncedModelSearch, setDebouncedModelSearch] = useState("");
  const [inputDrafts, setInputDrafts] = useState<InputDraft[]>([
    createInputDraft(),
  ]);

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

  const availableModels = useMemo(
    () => modelsData?.models ?? [],
    [modelsData?.models],
  );
  const availableStarters = useMemo(() => startersData ?? [], [startersData]);
  const storedPrompts = useMemo(
    () => promptsData?.prompts ?? [],
    [promptsData?.prompts],
  );
  const defaultStarterId = availableStarters[0]?.id ?? "";

  const filteredModels = useMemo(() => {
    const q = debouncedModelSearch.trim().toLowerCase();
    if (!q) return availableModels;
    return availableModels.filter((m) => {
      const hay =
        `${m.modelName} ${m.providerName} ${m.id} ${m.providerId}`.toLowerCase();
      return hay.includes(q);
    });
  }, [availableModels, debouncedModelSearch]);

  const singleModelReasoningMeta = useMemo(() => {
    if (!selectedSingleModel) return null;
    return (
      availableModels.find(
        (m) =>
          m.id === selectedSingleModel.modelId &&
          m.providerId === selectedSingleModel.providerId,
      ) ?? null
    );
  }, [availableModels, selectedSingleModel]);

  useEffect(() => {
    if (availableStarters.length === 0) return;
    setSelectedStarterId((prev) => {
      if (prev && availableStarters.some((starter) => starter.id === prev)) {
        return prev;
      }
      return availableStarters[0]!.id;
    });
  }, [availableStarters]);

  useEffect(() => {
    const t = window.setTimeout(
      () => setDebouncedModelSearch(modelSearch),
      200,
    );
    return () => window.clearTimeout(t);
  }, [modelSearch]);

  const isCustomPrompt = selectedPromptId === CUSTOM_PROMPT_ID;
  const selectedPrompt = useMemo(() => {
    if (isCustomPrompt) return null;
    return storedPrompts.find((p) => p.id.toString() === selectedPromptId) ?? null;
  }, [isCustomPrompt, selectedPromptId, storedPrompts]);

  const selectedStarter = useMemo(
    () => availableStarters.find((starter) => starter.id === selectedStarterId),
    [availableStarters, selectedStarterId],
  );

  const currentPromptText = isCustomPrompt
    ? customPromptText
    : selectedPrompt?.description ?? "";

  const getStoredPrompt = (promptId: string) =>
    storedPrompts.find((prompt) => prompt.id.toString() === promptId) ?? null;

  const getEffectiveStarterId = (starterTemplateId: string) => {
    if (
      starterTemplateId &&
      availableStarters.some((starter) => starter.id === starterTemplateId)
    ) {
      return starterTemplateId;
    }
    return defaultStarterId;
  };

  const isInputDraftCustom = (draft: InputDraft) =>
    draft.selectedPromptId === CUSTOM_PROMPT_ID;

  const isInputDraftComplete = (draft: InputDraft) => {
    const starterTemplateId = getEffectiveStarterId(draft.starterTemplateId);
    if (!starterTemplateId) return false;

    if (isInputDraftCustom(draft)) {
      return (
        draft.customPromptTitle.trim().length > 0 &&
        draft.customPromptText.trim().length > 0
      );
    }

    const prompt = getStoredPrompt(draft.selectedPromptId);
    return prompt !== null;
  };

  const canSubmitManyModels =
    selectedModels.length > 0 &&
    !isSubmitting &&
    currentPromptText.trim().length > 0 &&
    selectedStarterId !== "";

  const canSubmitManyInputs =
    selectedSingleModel !== null &&
    inputDrafts.length > 0 &&
    inputDrafts.every(isInputDraftComplete) &&
    !isSubmitting;

  const toggleModel = (id: string, providerId: string) => {
    setSelectedModels((prev) => {
      const isSelected = prev.some(
        (model) => model.modelId === id && model.providerId === providerId,
      );
      if (isSelected) {
        return prev.filter(
          (model) => !(model.modelId === id && model.providerId === providerId),
        );
      }
      const cfg = availableModels.find(
        (m) => m.id === id && m.providerId === providerId,
      );
      return [
        ...prev,
        {
          modelId: id,
          providerId,
          thinkingLevel: cfg?.supportsReasoning ? "medium" : "off",
        },
      ];
    });
  };

  const toggleSingleModel = (id: string, providerId: string) => {
    setSelectedSingleModel((prev) => {
      if (prev?.modelId === id && prev.providerId === providerId) {
        return null;
      }
      const cfg = availableModels.find(
        (m) => m.id === id && m.providerId === providerId,
      );
      return {
        modelId: id,
        providerId,
        thinkingLevel: cfg?.supportsReasoning ? "medium" : "off",
      };
    });
  };

  const setThinkingForSelectedModel = (
    modelId: string,
    providerId: string,
    thinkingLevel: ThinkingLevel,
  ) => {
    setSelectedModels((prev) =>
      prev.map((m) =>
        m.modelId === modelId && m.providerId === providerId
          ? { ...m, thinkingLevel }
          : m,
      ),
    );
  };

  const setSingleModelThinking = (thinkingLevel: ThinkingLevel) => {
    setSelectedSingleModel((prev) =>
      prev ? { ...prev, thinkingLevel } : prev,
    );
  };

  const updateInputDraft = (draftId: string, patch: Partial<InputDraft>) => {
    setInputDrafts((prev) =>
      prev.map((draft) => (draft.id === draftId ? { ...draft, ...patch } : draft)),
    );
  };

  const addInputDraft = () => {
    setInputDrafts((prev) => [
      ...prev,
      createInputDraft(selectedStarterId || defaultStarterId),
    ]);
  };

  const removeInputDraft = (draftId: string) => {
    setInputDrafts((prev) =>
      prev.length === 1 ? prev : prev.filter((draft) => draft.id !== draftId),
    );
  };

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
      setSelectedPromptId(saved.id.toString());
      setCustomPromptTitle("");
      setCustomPromptText("");
    } catch (error) {
      console.error("Error saving prompt:", error);
      toast.error("Failed to save prompt");
    }
  };

  const handleStartEdit = (prompt: Prompt) => {
    setEditingPromptId(prompt.id);
    setEditTitle(prompt.title);
    setEditDescription(prompt.description);
  };

  const handleCancelEdit = () => {
    setEditingPromptId(null);
    setEditTitle("");
    setEditDescription("");
  };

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

  const resolveManyModelsPromptId = async () => {
    if (isCustomPrompt) {
      if (!customPromptTitle.trim() || !customPromptText.trim()) {
        throw new Error("Add a title and prompt text, or choose a saved prompt");
      }

      const saved = await createPrompt.mutateAsync({
        title: customPromptTitle.trim(),
        description: customPromptText.trim(),
      });
      setSelectedPromptId(saved.id.toString());
      setCustomPromptTitle("");
      setCustomPromptText("");
      return saved.id;
    }

    if (!selectedPromptId || !currentPromptText.trim()) {
      throw new Error("Choose a prompt before starting the comparison");
    }

    const parsed = Number.parseInt(selectedPromptId, 10);
    if (Number.isNaN(parsed)) {
      throw new Error("Could not resolve prompt");
    }

    return parsed;
  };

  const buildManyModelsSessions = (
    promptId: number,
  ): SessionDefinitionPayload[] => {
    return selectedModels.map((model) => ({
      modelConfig: {
        id: model.modelId,
        providerId: model.providerId,
      },
      promptId,
      starterTemplate: selectedStarterId,
      thinkingLevel: model.thinkingLevel,
    }));
  };

  const buildManyInputsSessions = async (): Promise<SessionDefinitionPayload[]> => {
    if (!selectedSingleModel) {
      throw new Error("Choose one model to compare across inputs");
    }

    const sessions: SessionDefinitionPayload[] = [];

    for (const draft of inputDrafts) {
      let promptId: number;
      if (isInputDraftCustom(draft)) {
        const saved = await createPrompt.mutateAsync({
          title: draft.customPromptTitle.trim(),
          description: draft.customPromptText.trim(),
        });
        promptId = saved.id;
      } else {
        const parsed = Number.parseInt(draft.selectedPromptId, 10);
        if (Number.isNaN(parsed)) {
          throw new Error("Could not resolve one of the selected prompts");
        }
        promptId = parsed;
      }

      const starterTemplate = getEffectiveStarterId(draft.starterTemplateId);
      if (!starterTemplate) {
        throw new Error("Choose a starter template for every input");
      }

      sessions.push({
        modelConfig: {
          id: selectedSingleModel.modelId,
          providerId: selectedSingleModel.providerId,
        },
        promptId,
        starterTemplate,
        thinkingLevel: selectedSingleModel.thinkingLevel,
      });
    }

    return sessions;
  };

  const startManyModelsComparison = async () => {
    if (!selectedStarterId || selectedModels.length === 0) return;

    setIsSubmitting(true);
    try {
      const promptId = await resolveManyModelsPromptId();
      const created = await createBatch.mutateAsync({
        sessions: buildManyModelsSessions(promptId),
      });
      toast.success("Batch created successfully!");
      navigate(`/runs/${created.batchId}`);
    } catch (error) {
      console.error("Error creating batch:", error);
      toast.error(
        error instanceof Error
          ? error.message
          : "Error creating batch. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const startManyInputsComparison = async () => {
    if (!selectedSingleModel) {
      toast.error("Choose one model to compare across inputs");
      return;
    }

    if (inputDrafts.length === 0 || !inputDrafts.every(isInputDraftComplete)) {
      toast.error("Complete every input before starting the comparison");
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await createBatch.mutateAsync({
        sessions: await buildManyInputsSessions(),
      });
      toast.success("Batch created successfully!");
      navigate(`/runs/${created.batchId}`);
    } catch (error) {
      console.error("Error creating batch:", error);
      toast.error(
        error instanceof Error
          ? error.message
          : "Error creating batch. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStartComparison = async () => {
    if (comparisonMode === "many-models") {
      await startManyModelsComparison();
      return;
    }

    await startManyInputsComparison();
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
      <div className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight mb-2">
          New Comparison
        </h1>
        <p className="text-muted-foreground text-sm">
          {comparisonMode === "many-models"
            ? "Compare multiple models on the same session input."
            : "Compare one model across multiple prompt and starter variants."}
        </p>
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-medium">
              Comparison Mode
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-2">
            <button
              type="button"
              onClick={() => setComparisonMode("many-models")}
              className={`rounded-lg border p-4 text-left transition-colors ${
                comparisonMode === "many-models"
                  ? "border-primary bg-primary/5"
                  : "border-border hover:border-primary/40"
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <p className="font-medium text-sm">Many models, one input</p>
                {comparisonMode === "many-models" && (
                  <Badge variant="secondary">Active</Badge>
                )}
              </div>
              <p className="mt-2 text-sm text-muted-foreground">
                Reuse one prompt and starter template across multiple models.
              </p>
            </button>
            <button
              type="button"
              onClick={() => setComparisonMode("many-inputs")}
              className={`rounded-lg border p-4 text-left transition-colors ${
                comparisonMode === "many-inputs"
                  ? "border-primary bg-primary/5"
                  : "border-border hover:border-primary/40"
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <p className="font-medium text-sm">One model, many inputs</p>
                {comparisonMode === "many-inputs" && (
                  <Badge variant="secondary">Active</Badge>
                )}
              </div>
              <p className="mt-2 text-sm text-muted-foreground">
                Hold the model fixed and compare different prompt/template pairs.
              </p>
            </button>
          </CardContent>
        </Card>

        {comparisonMode === "many-models" ? (
          <>
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-medium flex items-center gap-2">
                  <FileText className="w-4 h-4" />
                  Prompt
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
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
                  <>
                    <div className="h-[min(22rem,50vh)] overflow-y-auto overscroll-contain rounded-lg border bg-muted/20 p-3">
                      <div className="flex flex-wrap content-start gap-2">
                        {filteredModels.map((model: ModelConfig) => {
                          const isSelected = selectedModels.some(
                            (selected) =>
                              selected.modelId === model.id &&
                              selected.providerId === model.providerId,
                          );
                          return (
                            <button
                              key={`${model.id}-${model.providerId}`}
                              type="button"
                              onClick={() =>
                                toggleModel(model.id, model.providerId)
                              }
                              disabled={isSubmitting}
                              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-all duration-150 select-none ${
                                isSelected
                                  ? "border-primary bg-primary text-primary-foreground shadow-sm"
                                  : "border-border bg-background hover:border-primary/50 hover:bg-muted"
                              } disabled:cursor-not-allowed disabled:opacity-50`}
                            >
                              <span
                                className={`flex size-4 shrink-0 items-center justify-center rounded border transition-colors duration-150 ${
                                  isSelected
                                    ? "border-primary-foreground/30 bg-primary-foreground/20"
                                    : "border-muted-foreground/30"
                                }`}
                              >
                                {isSelected && <Check className="size-3" />}
                              </span>
                              <span className="font-medium">
                                {model.modelName}
                              </span>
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
                    </div>
                    {selectedModels.some((sel) =>
                      availableModels.some(
                        (m) =>
                          m.id === sel.modelId &&
                          m.providerId === sel.providerId &&
                          m.supportsReasoning,
                      ),
                    ) && (
                      <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-3">
                        <div>
                          <p className="text-sm font-medium">Reasoning effort</p>
                          <p className="text-xs text-muted-foreground">
                            Per model. Only models that support extended thinking
                            are listed.
                          </p>
                        </div>
                        <div className="space-y-2">
                          {selectedModels.map((sel) => {
                            const meta = availableModels.find(
                              (m) =>
                                m.id === sel.modelId &&
                                m.providerId === sel.providerId,
                            );
                            if (!meta?.supportsReasoning) return null;
                            const levels = reasoningLevelsForModel(meta);
                            return (
                              <div
                                key={`${sel.modelId}-${sel.providerId}`}
                                className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between"
                              >
                                <span className="text-sm text-muted-foreground truncate pr-2">
                                  {meta.modelName}
                                </span>
                                <Select
                                  value={sel.thinkingLevel}
                                  onValueChange={(v) =>
                                    setThinkingForSelectedModel(
                                      sel.modelId,
                                      sel.providerId,
                                      v as ThinkingLevel,
                                    )
                                  }
                                  disabled={isSubmitting}
                                >
                                  <SelectTrigger className="w-full sm:w-[200px]">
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
                  </>
                )}
              </CardContent>
            </Card>
          </>
        ) : (
          <>
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base font-medium flex items-center gap-2">
                    <Cpu className="w-4 h-4" />
                    Model
                  </CardTitle>
                  <span className="text-xs text-muted-foreground">
                    {selectedSingleModel ? "1 selected" : "Choose 1"}
                  </span>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="space-y-2">
                  <Label htmlFor="single-model-search" className="sr-only">
                    Search models
                  </Label>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                    <Input
                      id="single-model-search"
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
                  <>
                    <div className="h-[min(22rem,50vh)] overflow-y-auto overscroll-contain rounded-lg border bg-muted/20 p-3">
                      <div className="flex flex-wrap content-start gap-2">
                        {filteredModels.map((model: ModelConfig) => {
                          const isSelected =
                            selectedSingleModel?.modelId === model.id &&
                            selectedSingleModel.providerId === model.providerId;
                          return (
                            <button
                              key={`${model.id}-${model.providerId}`}
                              type="button"
                              onClick={() =>
                                toggleSingleModel(model.id, model.providerId)
                              }
                              disabled={isSubmitting}
                              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-all duration-150 select-none ${
                                isSelected
                                  ? "border-primary bg-primary text-primary-foreground shadow-sm"
                                  : "border-border bg-background hover:border-primary/50 hover:bg-muted"
                              } disabled:cursor-not-allowed disabled:opacity-50`}
                            >
                              <span
                                className={`flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors duration-150 ${
                                  isSelected
                                    ? "border-primary-foreground/30 bg-primary-foreground/20"
                                    : "border-muted-foreground/30"
                                }`}
                              >
                                {isSelected && <Check className="size-3" />}
                              </span>
                              <span className="font-medium">
                                {model.modelName}
                              </span>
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
                    </div>
                    {selectedSingleModel &&
                      singleModelReasoningMeta?.supportsReasoning && (
                        <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-3">
                          <div>
                            <Label className="text-sm font-medium">
                              Reasoning effort
                            </Label>
                            <p className="text-xs text-muted-foreground">
                              Default is medium; adjust before starting the run.
                            </p>
                          </div>
                          <Select
                            value={selectedSingleModel.thinkingLevel}
                            onValueChange={(v) =>
                              setSingleModelThinking(v as ThinkingLevel)
                            }
                            disabled={isSubmitting}
                          >
                            <SelectTrigger className="w-full sm:max-w-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {reasoningLevelsForModel(
                                singleModelReasoningMeta,
                              ).map((lv) => (
                                <SelectItem key={lv} value={lv}>
                                  {REASONING_LABELS[lv]}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      )}
                  </>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-3">
                  <CardTitle className="text-base font-medium flex items-center gap-2">
                    <FileText className="w-4 h-4" />
                    Session Inputs
                  </CardTitle>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={addInputDraft}
                    disabled={isSubmitting}
                  >
                    <Plus className="w-3.5 h-3.5 mr-2" />
                    Add Input
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {inputDrafts.map((draft, index) => {
                  const selectedDraftPrompt = isInputDraftCustom(draft)
                    ? null
                    : getStoredPrompt(draft.selectedPromptId);
                  const effectiveStarterId = getEffectiveStarterId(
                    draft.starterTemplateId,
                  );
                  const effectiveStarter = availableStarters.find(
                    (starter) => starter.id === effectiveStarterId,
                  );

                  return (
                    <div key={draft.id} className="rounded-lg border p-4 space-y-4">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium">Input {index + 1}</p>
                          <p className="text-xs text-muted-foreground">
                            {isInputDraftCustom(draft)
                              ? draft.customPromptTitle.trim() || "Custom prompt"
                              : selectedDraftPrompt?.title || "Choose a prompt"}
                          </p>
                        </div>
                        {inputDrafts.length > 1 && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-destructive hover:text-destructive"
                            onClick={() => removeInputDraft(draft.id)}
                            disabled={isSubmitting}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        )}
                      </div>

                      <div className="grid gap-4 md:grid-cols-2">
                        <div className="space-y-2">
                          <Label>Prompt</Label>
                          <Select
                            value={draft.selectedPromptId}
                            onValueChange={(value) =>
                              updateInputDraft(draft.id, {
                                selectedPromptId: value,
                                isPromptExpanded: false,
                              })
                            }
                            disabled={isSubmitting}
                          >
                            <SelectTrigger>
                              <SelectValue placeholder="Select a prompt..." />
                            </SelectTrigger>
                            <SelectContent>
                              {storedPrompts.map((prompt) => (
                                <SelectItem
                                  key={prompt.id}
                                  value={prompt.id.toString()}
                                >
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

                        <div className="space-y-2">
                          <Label>Starter template</Label>
                          {availableStarters.length === 0 ? (
                            <div className="rounded-md border px-3 py-2 text-sm text-muted-foreground">
                              No starter templates available
                            </div>
                          ) : (
                            <Select
                              value={effectiveStarterId}
                              onValueChange={(value) =>
                                updateInputDraft(draft.id, {
                                  starterTemplateId: value,
                                })
                              }
                              disabled={isSubmitting}
                            >
                              <SelectTrigger>
                                <SelectValue placeholder="Select a starter template...">
                                  {effectiveStarter?.name}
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
                        </div>
                      </div>

                      {isInputDraftCustom(draft) ? (
                        <div className="space-y-3 rounded-lg border border-dashed bg-muted/30 p-4">
                          <Input
                            value={draft.customPromptTitle}
                            onChange={(e) =>
                              updateInputDraft(draft.id, {
                                customPromptTitle: e.target.value,
                              })
                            }
                            placeholder="Prompt title"
                            disabled={isSubmitting}
                          />
                          <Textarea
                            value={draft.customPromptText}
                            onChange={(e) =>
                              updateInputDraft(draft.id, {
                                customPromptText: e.target.value,
                              })
                            }
                            placeholder="Describe what you want the AI to build..."
                            className="min-h-[120px] resize-y"
                            disabled={isSubmitting}
                          />
                          <p className="text-xs text-muted-foreground">
                            Custom prompts are saved to the prompt library when the
                            comparison starts.
                          </p>
                        </div>
                      ) : (
                        selectedDraftPrompt && (
                          <Collapsible
                            open={draft.isPromptExpanded}
                            onOpenChange={(open) =>
                              updateInputDraft(draft.id, {
                                isPromptExpanded: open,
                              })
                            }
                            className="space-y-2"
                          >
                            <CollapsibleTrigger asChild>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="gap-2 text-muted-foreground hover:text-foreground"
                              >
                                {draft.isPromptExpanded ? (
                                  <ChevronUp className="w-4 h-4" />
                                ) : (
                                  <ChevronDown className="w-4 h-4" />
                                )}
                                <span>
                                  {draft.isPromptExpanded ? "Hide" : "Show"} prompt
                                  details
                                </span>
                              </Button>
                            </CollapsibleTrigger>
                            <CollapsibleContent>
                              <div className="p-4 bg-muted/50 rounded-lg border text-sm">
                                <pre className="whitespace-pre-wrap font-sans leading-relaxed text-foreground/90">
                                  {selectedDraftPrompt.description}
                                </pre>
                              </div>
                            </CollapsibleContent>
                          </Collapsible>
                        )
                      )}
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </>
        )}

        <div className="flex justify-end pt-2">
          <Button
            size="lg"
            onClick={handleStartComparison}
            disabled={
              comparisonMode === "many-models"
                ? !canSubmitManyModels
                : !canSubmitManyInputs
            }
            className="min-w-[220px]"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Creating...
              </>
            ) : (
              <>
                Start Comparison
                <Badge
                  variant="secondary"
                  className="ml-2 bg-primary-foreground/20 text-primary-foreground border-0"
                >
                  {comparisonMode === "many-models"
                    ? selectedModels.length
                    : inputDrafts.length}
                </Badge>
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}

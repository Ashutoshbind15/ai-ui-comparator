import { useState, useMemo, useEffect } from "react";
import { motion } from "motion/react";
import {
  Maximize2,
  Minimize2,
  RefreshCw,
  ExternalLink,
  Play,
  Square,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Clock,
  Zap,
  Lightbulb,
  Trash2,
  Plus,
  Search,
  Cpu,
  Brain,
  Sparkles,
  Wrench,
  PlayCircle,
  ListTodo,
  FileEdit,
  Terminal,
  MessageSquare,
  Coffee,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useBatches,
  useBatch,
  useRunningSessions,
  useRunSession,
  useStartDevServer,
  useStopDevServer,
  useDeleteSession,
  useDeleteBatch,
  useAvailablePorts,
  useModels,
  useAddBatchSessions,
  useRunBatch,
  type Session,
  type BatchWithoutSessions,
  type ModelConfig,
} from "@/hooks/queries";
import {
  useSessionEvents,
  type ProgressStep,
} from "@/hooks/useSessionEvents";
import { cn } from "@/lib/utils";
import { useNavigate, useParams } from "react-router";

// Status badge component
function SessionStatusBadge({ status }: { status: Session["status"] }) {
  const statusConfig = {
    setup_pending: {
      label: "Setting up",
      variant: "outline" as const,
      icon: Clock,
    },
    setup_failed: {
      label: "Setup Failed",
      variant: "destructive" as const,
      icon: AlertCircle,
    },
    ready: {
      label: "Ready",
      variant: "secondary" as const,
      icon: CheckCircle2,
    },
    prompting: { label: "Prompting", variant: "default" as const, icon: Zap },
    completed: {
      label: "Completed",
      variant: "secondary" as const,
      icon: CheckCircle2,
    },
    failed: {
      label: "Failed",
      variant: "destructive" as const,
      icon: AlertCircle,
    },
    uninitialized: {
      label: "Uninitialized",
      variant: "outline" as const,
      icon: Clock,
    },
  };

  const config = statusConfig[status];
  const Icon = config.icon;

  return (
    <Badge variant={config.variant} className="gap-1">
      <Icon className="w-3 h-3" />
      {config.label}
    </Badge>
  );
}

// Dev server status badge
function DevServerStatusBadge({
  status,
}: {
  status: Session["devServerStatus"];
}) {
  const statusConfig = {
    stopped: { label: "Stopped", variant: "outline" as const, icon: Square },
    starting: {
      label: "Starting",
      variant: "secondary" as const,
      icon: Loader2,
    },
    running: { label: "Running", variant: "default" as const, icon: Play },
    error: {
      label: "Error",
      variant: "destructive" as const,
      icon: AlertCircle,
    },
  };

  const config = statusConfig[status];
  const Icon = config.icon;

  return (
    <Badge
      variant={config.variant}
      className={`gap-1 ${status === "running" ? "bg-primary text-primary-foreground hover:bg-primary/90" : ""}`}
    >
      <Icon
        className={`w-3 h-3 ${status === "starting" ? "animate-spin" : ""}`}
      />
      {config.label}
    </Badge>
  );
}

type StepVisual = {
  Icon: LucideIcon;
  label: string;
  accent: "muted" | "highlight" | "destructive";
};

function stepVisual(kind: string, message: string): StepVisual {
  const lower = message.toLowerCase();
  if (kind === "status") {
    if (lower.includes("idle"))
      return { Icon: Coffee, label: "Idle", accent: "muted" };
    if (lower.includes("retry"))
      return { Icon: RefreshCw, label: "Retry", accent: "muted" };
    return { Icon: Brain, label: "Thinking", accent: "muted" };
  }
  switch (kind) {
    case "assistant":
      return { Icon: Sparkles, label: "Writing", accent: "highlight" };
    case "tool":
      return { Icon: Wrench, label: "Tool", accent: "muted" };
    case "command":
      return { Icon: PlayCircle, label: "Command", accent: "muted" };
    case "todos":
      return { Icon: ListTodo, label: "Tasks", accent: "muted" };
    case "error":
      return { Icon: AlertCircle, label: "Error", accent: "destructive" };
    case "file":
      return { Icon: FileEdit, label: "File", accent: "muted" };
    case "terminal":
      return { Icon: Terminal, label: "Terminal", accent: "muted" };
    default:
      return { Icon: MessageSquare, label: "Activity", accent: "muted" };
  }
}

const accentStyles = {
  muted: {
    icon: "text-muted-foreground",
    label: "text-muted-foreground",
    text: "text-foreground",
  },
  highlight: {
    icon: "text-step-accent",
    label: "text-step-accent",
    text: "text-foreground",
  },
  destructive: {
    icon: "text-destructive",
    label: "text-destructive",
    text: "text-destructive",
  },
};

function ProgressStepRow({ step }: { step: ProgressStep }) {
  const v = stepVisual(step.kind, step.message);
  const Icon = v.Icon;
  const styles = accentStyles[v.accent];
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.15 }}
      className="w-full"
    >
      <div className="flex items-start gap-3 px-1 py-2">
        <Icon
          className={cn("size-4 mt-0.5 shrink-0", styles.icon)}
          strokeWidth={1.5}
        />
        <div className="min-w-0 flex-1">
          <span
            className={cn(
              "text-[10px] font-semibold uppercase tracking-wider",
              styles.label,
            )}
          >
            {v.label}
          </span>
          <p
            className={cn(
              "text-sm leading-relaxed wrap-break-word",
              styles.text,
            )}
          >
            {step.message}
          </p>
        </div>
      </div>
    </motion.li>
  );
}

// Session card component
function SessionCard({
  session,
  expanded,
  onExpand,
  showBatchName,
  onRequestDeleteSession,
  isDeletePending,
}: {
  session: Session;
  expanded: boolean;
  onExpand: () => void;
  showBatchName?: boolean;
  onRequestDeleteSession: (session: Session) => void;
  isDeletePending: boolean;
}) {
  const runSession = useRunSession();
  const startDev = useStartDevServer();
  const stopDev = useStopDevServer();
  const { progressSteps } = useSessionEvents(
    session.id,
    session.status === "prompting",
  );

  const isDevRunning = session.devServerStatus === "running";
  const isDevStarting = session.devServerStatus === "starting";
  const canStartDev =
    session.status === "completed" && session.devServerStatus === "stopped";
  const canRun =
    session.status === "uninitialized" || session.status === "setup_failed";

  const handleRunSession = () => {
    runSession.mutate({ sessionId: session.id });
  };

  const handleStartDev = () => {
    startDev.mutate(session.id);
  };

  const handleStopDev = () => {
    stopDev.mutate(session.id);
  };

  return (
    <div className="flex flex-col h-full min-h-[400px] rounded-xl border bg-card shadow-sm overflow-hidden ring-offset-background transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2 border-b bg-muted/30">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex flex-col">
            <div className="font-medium text-sm">
              {session.providerId}/{session.modelId}
            </div>
            {showBatchName && session.batchName && (
              <span className="text-xs text-muted-foreground font-normal">
                {session.batchName}
              </span>
            )}
          </div>
          <SessionStatusBadge status={session.status} />
          <DevServerStatusBadge status={session.devServerStatus} />
          {session.port && (
            <Badge variant="outline" className="text-xs">
              Port: {session.port}
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-1">
          {/* Run session button */}
          {canRun && (
            <Button
              variant="default"
              size="sm"
              className="h-7 gap-1"
              onClick={handleRunSession}
              disabled={runSession.isPending}
            >
              {runSession.isPending ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Play className="w-3 h-3" />
              )}
              Run
            </Button>
          )}

          {/* Start dev server button */}
          {canStartDev && (
            <Button
              variant="outline"
              size="sm"
              className="h-7 gap-1"
              onClick={handleStartDev}
              disabled={startDev.isPending}
            >
              {startDev.isPending ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Play className="w-3 h-3" />
              )}
              Start Dev
            </Button>
          )}

          {/* Stop dev server button */}
          {(isDevRunning || isDevStarting) && (
            <Button
              variant="destructive"
              size="sm"
              className="h-7 gap-1"
              onClick={handleStopDev}
              disabled={stopDev.isPending}
            >
              {stopDev.isPending ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Square className="w-3 h-3" />
              )}
              Stop
            </Button>
          )}

          {/* Open in new tab */}
          {session.port && isDevRunning && (
            <Button
              variant="ghost"
              size="icon-sm"
              className="h-7 w-7"
              title="Open in new tab"
              asChild
            >
              <a
                href={`http://localhost:${session.port}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </Button>
          )}

          {/* Expand/minimize */}
          <Button
            variant="ghost"
            size="icon-sm"
            className="h-7 w-7"
            onClick={onExpand}
            title={expanded ? "Minimize" : "Maximize"}
          >
            {expanded ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </Button>

          <Button
            variant="destructive"
            size="icon-sm"
            className="h-7 w-7"
            title="Delete session"
            onClick={() => onRequestDeleteSession(session)}
            disabled={isDeletePending}
          >
            {isDeletePending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Trash2 className="w-3.5 h-3.5" />
            )}
          </Button>
        </div>
      </div>

      {/* Content */}
      <div className="relative min-h-0 flex-1 bg-background group">
        {isDevRunning && session.port ? (
          <iframe
            src={`http://localhost:${session.port}`}
            className="w-full h-full border-0"
            title={`${session.providerId}/${session.modelId} Preview`}
            sandbox="allow-same-origin allow-scripts allow-popups allow-forms"
          />
        ) : (
          <div
            className={cn(
              "h-full min-h-0 w-full",
              session.status === "prompting" && progressSteps.length > 0
                ? "flex flex-col text-foreground"
                : "flex items-center justify-center text-muted-foreground",
            )}
          >
            <div
              className={cn(
                session.status === "prompting" && progressSteps.length > 0
                  ? "flex min-h-0 flex-1 flex-col"
                  : "p-8 text-center",
              )}
            >
              {session.status === "setup_pending" && (
                <>
                  <Loader2 className="w-8 h-8 mx-auto mb-3 animate-spin text-muted-foreground/50" />
                  <p className="text-sm">Setting up environment...</p>
                </>
              )}
              {session.status === "prompting" &&
                (progressSteps.length === 0 ? (
                  <div className="flex flex-col items-center justify-center">
                    <motion.div
                      animate={{ y: [0, -10, 0], opacity: [1, 0.8, 1] }}
                      transition={{
                        duration: 2,
                        repeat: Infinity,
                        ease: "easeInOut",
                      }}
                    >
                      <Lightbulb className="w-8 h-8 mx-auto mb-3 text-primary" />
                    </motion.div>
                    <p className="text-sm">AI is coding...</p>
                  </div>
                ) : (
                  <ul
                    className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overflow-x-hidden px-4 py-4"
                    aria-live="polite"
                    aria-label="Agent progress"
                  >
                    {progressSteps.map((step, i) => (
                      <ProgressStepRow key={i} step={step} />
                    ))}
                  </ul>
                ))}
              {session.status === "completed" &&
                session.devServerStatus === "stopped" && (
                  <>
                    <CheckCircle2 className="w-8 h-8 mx-auto mb-3 text-primary" />
                    <p className="text-sm mb-3">Session completed</p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleStartDev}
                      disabled={startDev.isPending}
                    >
                      {startDev.isPending ? (
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      ) : (
                        <Play className="w-4 h-4 mr-2" />
                      )}
                      Start Dev Server
                    </Button>
                  </>
                )}
              {session.devServerStatus === "starting" && (
                <>
                  <Loader2 className="w-8 h-8 mx-auto mb-3 animate-spin text-primary/70" />
                  <p className="text-sm">Starting dev server...</p>
                </>
              )}
              {session.status === "failed" && (
                <>
                  <AlertCircle className="w-8 h-8 mx-auto mb-3 text-destructive" />
                  <p className="text-sm text-destructive">Session failed</p>
                  {session.error && (
                    <p className="text-xs text-muted-foreground mt-2 max-w-xs">
                      {session.error}
                    </p>
                  )}
                </>
              )}
              {session.devServerStatus === "error" && (
                <>
                  <AlertCircle className="w-8 h-8 mx-auto mb-3 text-destructive" />
                  <p className="text-sm text-destructive">Dev server error</p>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const BATCH_SELECT_ALL = "__none__";

// Batch selector component
function BatchSelector({
  batches,
  selectedBatchId,
  onSelect,
}: {
  batches: BatchWithoutSessions[];
  selectedBatchId: number | null;
  onSelect: (id: number | null) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <Select
        value={
          selectedBatchId != null ? String(selectedBatchId) : BATCH_SELECT_ALL
        }
        onValueChange={(value) =>
          value === BATCH_SELECT_ALL
            ? onSelect(null)
            : onSelect(parseInt(value, 10))
        }
      >
        <SelectTrigger className="w-[220px]">
          <SelectValue placeholder="Select a batch..." />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={BATCH_SELECT_ALL}>
            All running sessions
          </SelectItem>
          {batches.map((batch) => (
            <SelectItem key={batch.id} value={batch.id.toString()}>
              {batch.name} ({batch.sessionCount ?? 0} sessions)
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function AddModelsToBatch({
  batchId,
  inBatchKeys,
}: {
  batchId: number;
  inBatchKeys: Set<string>;
}) {
  const [open, setOpen] = useState(false);
  const [modelSearch, setModelSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [picked, setPicked] = useState<{ modelId: string; providerId: string }[]>(
    [],
  );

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
    <Collapsible open={open} onOpenChange={setOpen} className="rounded-lg border bg-card/50">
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
            <p className="text-sm text-muted-foreground py-2">No models available</p>
          ) : (
            <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto">
              {filteredModels.map((model: ModelConfig) => {
                const key = `${model.providerId}\0${model.id}`;
                const inBatch = inBatchKeys.has(key);
                const isPicked = picked.some(
                  (p) => p.providerId === model.providerId && p.modelId === model.id,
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
                      <span className="block font-medium">{model.modelName}</span>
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

// Port status indicator
function PortStatus() {
  const { data: ports } = useAvailablePorts();

  if (!ports) return null;

  return (
    <div className="flex items-center gap-2 text-sm text-muted-foreground">
      <span className="inline-block w-2 h-2 rounded-full bg-primary/70"></span>
      <span>
        {ports.available.length} ports available / {ports.used.length} in use
      </span>
    </div>
  );
}

type DeleteConfirmState =
  | { kind: "session"; session: Session }
  | { kind: "batch"; sessionCount: number };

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

  const handleExpand = (id: number) => {
    if (expandedRun === id) {
      setExpandedRun(null);
    } else {
      setExpandedRun(id);
    }
  };

  // Determine which sessions to show - use selectedBatch from useBatch hook for full session data
  const sessionsToShow: Session[] =
    selectedBatch?.sessions ?? runningSessions ?? [];

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden">
      {/* Header */}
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
              onSelect={(id) => {
                if (id == null) navigate("/runs");
                else navigate(`/runs/${id}`);
              }}
            />
          )}
          {selectedBatchId && runnableSessions.length > 0 && (
            <Button
              size="sm"
              className="gap-2"
              onClick={handleRunBatch}
              disabled={runBatch.isPending}
            >
              {runBatch.isPending ? (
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
              onClick={requestDeleteBatch}
              disabled={deleteBatch.isPending}
            >
              {deleteBatch.isPending ? (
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
            onClick={() => refetchBatches()}
          >
            <RefreshCw className="w-3 h-3" />
            Refresh
          </Button>
        </div>
      </div>

      {/* Batch Prompt Banner */}
      {selectedBatch?.prompt && (
        <div className="px-6 py-4 border-b bg-muted/30">
          <div className="flex items-start gap-3 text-sm">
            <span className="font-semibold text-muted-foreground uppercase tracking-wide text-xs mt-1 shrink-0">
              Prompt:
            </span>
            <p className="text-foreground whitespace-pre-wrap font-mono leading-relaxed">
              {selectedBatch.prompt}
            </p>
          </div>
        </div>
      )}

      {selectedBatchId && (
        <div className="px-6 py-3 border-b bg-background">
          <AddModelsToBatch
            batchId={selectedBatchId}
            inBatchKeys={inBatchKeys}
          />
        </div>
      )}

      {/* Content */}
      <div className="flex-1 p-4 overflow-auto">
        {sessionsToShow.length === 0 ? (
          <div className="flex items-center justify-center h-full text-muted-foreground">
            <div className="text-center">
              <p className="text-lg mb-2">No sessions to display</p>
              <p className="text-sm">
                {batches && batches.length > 0
                  ? "Select a batch from the dropdown to view sessions"
                  : "Create a batch from the Requests page to get started"}
              </p>
            </div>
          </div>
        ) : (
          <div
            className={`grid gap-4 h-full ${
              expandedRun ? "grid-cols-1" : "grid-cols-1 md:grid-cols-2"
            } transition-all duration-300`}
          >
            {sessionsToShow.map((session) => {
              if (expandedRun && expandedRun !== session.id) return null;

              return (
                <SessionCard
                  key={session.id}
                  session={session}
                  expanded={expandedRun === session.id}
                  onExpand={() => handleExpand(session.id)}
                  showBatchName={!selectedBatchId}
                  onRequestDeleteSession={requestDeleteSession}
                  isDeletePending={deleteSession.isPending}
                />
              );
            })}
          </div>
        )}
      </div>

      <Dialog
        open={deleteConfirm !== null}
        onOpenChange={(open) => {
          if (!open) {
            if (deleteSession.isPending || deleteBatch.isPending) return;
            setDeleteConfirm(null);
          }
        }}
      >
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>
              {deleteConfirm?.kind === "batch"
                ? "Delete batch?"
                : "Delete session?"}
            </DialogTitle>
            <DialogDescription>
              {deleteConfirm?.kind === "batch"
                ? `This will delete this batch and all ${deleteConfirm.sessionCount} session(s). Dev servers will be stopped and files on disk will be removed.`
                : "Dev server will be stopped and project files on disk will be removed."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteConfirm(null)}
              disabled={deleteSession.isPending || deleteBatch.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={confirmDelete}
              disabled={deleteSession.isPending || deleteBatch.isPending}
            >
              {deleteSession.isPending || deleteBatch.isPending ? (
                <>
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Deleting…
                </>
              ) : (
                "Delete"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

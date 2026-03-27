import { useState } from "react";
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
  type Session,
  type BatchWithoutSessions,
} from "@/hooks/queries";
import {
  useSessionEvents,
  type ProgressStep,
} from "@/hooks/useSessionEvents";
import { cn } from "@/lib/utils";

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
      className={`gap-1 ${status === "running" ? "bg-green-600 hover:bg-green-700" : ""}`}
    >
      <Icon
        className={`w-3 h-3 ${status === "starting" ? "animate-spin" : ""}`}
      />
      {config.label}
    </Badge>
  );
}

type ProgressVisual = {
  Icon: LucideIcon;
  label: string;
  row: string;
  iconBox: string;
  labelClass: string;
  textClass: string;
};

function progressStepVisual(kind: string, message: string): ProgressVisual {
  const lower = message.toLowerCase();
  if (kind === "status") {
    if (lower.includes("idle")) {
      return {
        Icon: Coffee,
        label: "Idle",
        row: "border-slate-200/90 bg-slate-50/90 dark:border-slate-700 dark:bg-slate-950/40",
        iconBox:
          "bg-slate-200/90 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
        labelClass: "text-slate-600 dark:text-slate-400",
        textClass: "text-slate-800 dark:text-slate-200",
      };
    }
    if (lower.includes("retry")) {
      return {
        Icon: RefreshCw,
        label: "Retry",
        row: "border-amber-200/90 bg-amber-50/90 dark:border-amber-900/60 dark:bg-amber-950/35",
        iconBox:
          "bg-amber-200/90 text-amber-900 dark:bg-amber-900/50 dark:text-amber-100",
        labelClass: "text-amber-800 dark:text-amber-200/90",
        textClass: "text-amber-950 dark:text-amber-50",
      };
    }
    return {
      Icon: Brain,
      label: "Thinking",
      row: "border-violet-200/90 bg-violet-50/90 dark:border-violet-900/55 dark:bg-violet-950/35",
      iconBox:
        "bg-violet-200/90 text-violet-800 dark:bg-violet-900/55 dark:text-violet-100",
      labelClass: "text-violet-800 dark:text-violet-200/90",
      textClass: "text-violet-950 dark:text-violet-50",
    };
  }
  switch (kind) {
    case "assistant":
      return {
        Icon: Sparkles,
        label: "Writing",
        row: "border-sky-200/90 bg-sky-50/90 dark:border-sky-900/55 dark:bg-sky-950/35",
        iconBox:
          "bg-sky-200/90 text-sky-800 dark:bg-sky-900/55 dark:text-sky-100",
        labelClass: "text-sky-800 dark:text-sky-200/90",
        textClass: "text-sky-950 dark:text-sky-50",
      };
    case "tool":
      return {
        Icon: Wrench,
        label: "Tool",
        row: "border-fuchsia-200/90 bg-fuchsia-50/90 dark:border-fuchsia-900/50 dark:bg-fuchsia-950/30",
        iconBox:
          "bg-fuchsia-200/90 text-fuchsia-800 dark:bg-fuchsia-900/50 dark:text-fuchsia-100",
        labelClass: "text-fuchsia-800 dark:text-fuchsia-200/90",
        textClass: "text-fuchsia-950 dark:text-fuchsia-50",
      };
    case "command":
      return {
        Icon: PlayCircle,
        label: "Command",
        row: "border-orange-200/90 bg-orange-50/90 dark:border-orange-900/50 dark:bg-orange-950/35",
        iconBox:
          "bg-orange-200/90 text-orange-800 dark:bg-orange-900/50 dark:text-orange-100",
        labelClass: "text-orange-800 dark:text-orange-200/90",
        textClass: "text-orange-950 dark:text-orange-50",
      };
    case "todos":
      return {
        Icon: ListTodo,
        label: "Tasks",
        row: "border-zinc-200/90 bg-zinc-50/90 dark:border-zinc-700 dark:bg-zinc-950/40",
        iconBox:
          "bg-zinc-200/90 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-100",
        labelClass: "text-zinc-600 dark:text-zinc-400",
        textClass: "text-zinc-900 dark:text-zinc-100",
      };
    case "error":
      return {
        Icon: AlertCircle,
        label: "Error",
        row: "border-red-200/90 bg-red-50/90 dark:border-red-900/55 dark:bg-red-950/40",
        iconBox:
          "bg-red-200/90 text-red-800 dark:bg-red-900/55 dark:text-red-100",
        labelClass: "text-red-800 dark:text-red-200/90",
        textClass: "text-red-950 dark:text-red-50",
      };
    case "file":
      return {
        Icon: FileEdit,
        label: "File",
        row: "border-emerald-200/90 bg-emerald-50/90 dark:border-emerald-900/50 dark:bg-emerald-950/35",
        iconBox:
          "bg-emerald-200/90 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-100",
        labelClass: "text-emerald-800 dark:text-emerald-200/90",
        textClass: "text-emerald-950 dark:text-emerald-50",
      };
    case "terminal":
      return {
        Icon: Terminal,
        label: "Terminal",
        row: "border-cyan-200/90 bg-cyan-50/90 dark:border-cyan-900/50 dark:bg-cyan-950/35",
        iconBox:
          "bg-cyan-200/90 text-cyan-800 dark:bg-cyan-900/50 dark:text-cyan-100",
        labelClass: "text-cyan-800 dark:text-cyan-200/90",
        textClass: "text-cyan-950 dark:text-cyan-50",
      };
    default:
      return {
        Icon: MessageSquare,
        label: "Activity",
        row: "border-border bg-muted/40",
        iconBox: "bg-muted text-muted-foreground",
        labelClass: "text-muted-foreground",
        textClass: "text-foreground",
      };
  }
}

function ProgressStepRow({ step }: { step: ProgressStep }) {
  const v = progressStepVisual(step.kind, step.message);
  const Icon = v.Icon;
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="w-full"
    >
      <div
        className={cn(
          "flex w-full gap-3 rounded-xl border px-3 py-3.5 shadow-sm",
          v.row,
        )}
      >
        <div
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-lg",
            v.iconBox,
          )}
          aria-hidden
        >
          <Icon className="size-4" strokeWidth={2} />
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div
            className={cn(
              "text-[10px] font-semibold uppercase tracking-wide",
              v.labelClass,
            )}
          >
            {v.label}
          </div>
          <p className={cn("text-sm leading-relaxed wrap-break-word", v.textClass)}>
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
      <div className="relative min-h-0 flex-1 bg-white group">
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
                      <Lightbulb className="w-8 h-8 mx-auto mb-3 text-yellow-500" />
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
                    <CheckCircle2 className="w-8 h-8 mx-auto mb-3 text-green-500" />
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
                  <Loader2 className="w-8 h-8 mx-auto mb-3 animate-spin text-blue-500" />
                  <p className="text-sm">Starting dev server...</p>
                </>
              )}
              {session.status === "failed" && (
                <>
                  <AlertCircle className="w-8 h-8 mx-auto mb-3 text-red-500" />
                  <p className="text-sm text-red-600">Session failed</p>
                  {session.error && (
                    <p className="text-xs text-muted-foreground mt-2 max-w-xs">
                      {session.error}
                    </p>
                  )}
                </>
              )}
              {session.devServerStatus === "error" && (
                <>
                  <AlertCircle className="w-8 h-8 mx-auto mb-3 text-red-500" />
                  <p className="text-sm text-red-600">Dev server error</p>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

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
        value={selectedBatchId?.toString() ?? ""}
        onValueChange={(value) => onSelect(value ? parseInt(value) : null)}
      >
        <SelectTrigger className="w-[180px]">
          <SelectValue placeholder="Select a batch..." />
        </SelectTrigger>
        <SelectContent>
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

// Port status indicator
function PortStatus() {
  const { data: ports } = useAvailablePorts();

  if (!ports) return null;

  return (
    <div className="flex items-center gap-2 text-sm text-muted-foreground">
      <span className="inline-block w-2 h-2 rounded-full bg-green-500"></span>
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
  const [selectedBatchId, setSelectedBatchId] = useState<number | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<DeleteConfirmState | null>(
    null,
  );

  const { data: batches, refetch: refetchBatches } = useBatches();
  const { data: selectedBatch } = useBatch(selectedBatchId);
  const { data: runningSessions } = useRunningSessions();
  const deleteBatch = useDeleteBatch();
  const deleteSession = useDeleteSession();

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
            setSelectedBatchId(null);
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
        setSelectedBatchId(null);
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
    <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden bg-muted/10">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-3 border-b bg-background/50 backdrop-blur-sm z-10">
        <div className="flex items-center gap-4">
          <h1 className="text-lg font-semibold flex items-center gap-2">
            <span className="inline-block w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
            Live Comparison
          </h1>
          <PortStatus />
        </div>
        <div className="flex items-center gap-3">
          {batches && batches.length > 0 && (
            <BatchSelector
              batches={batches}
              selectedBatchId={selectedBatchId}
              onSelect={setSelectedBatchId}
            />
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
        <div className="px-6 py-4 border-b bg-muted/10">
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

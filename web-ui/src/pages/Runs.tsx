import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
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
import { useSessionEvents } from "@/hooks/useSessionEvents";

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
  const { currentStep } = useSessionEvents(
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
      <div className="flex-1 bg-white relative group">
        {isDevRunning && session.port ? (
          <iframe
            src={`http://localhost:${session.port}`}
            className="w-full h-full border-0"
            title={`${session.providerId}/${session.modelId} Preview`}
            sandbox="allow-same-origin allow-scripts allow-popups allow-forms"
          />
        ) : (
          <div className="flex items-center justify-center h-full text-muted-foreground">
            <div className="text-center p-8">
              {session.status === "setup_pending" && (
                <>
                  <Loader2 className="w-8 h-8 mx-auto mb-3 animate-spin text-muted-foreground/50" />
                  <p className="text-sm">Setting up environment...</p>
                </>
              )}
              {session.status === "prompting" && (
                <>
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
                  <AnimatePresence mode="wait">
                    {currentStep && (
                      <motion.p
                        key={currentStep}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.2 }}
                        className="text-xs text-muted-foreground mt-2"
                      >
                        {currentStep}
                      </motion.p>
                    )}
                  </AnimatePresence>
                </>
              )}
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

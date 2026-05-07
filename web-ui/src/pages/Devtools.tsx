import { useState } from "react";
import {
  ExternalLink,
  Loader2,
  Square,
  Eye,
  X,
  AlertTriangle,
  Info,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  useDevtoolsPorts,
  useTerminatePort,
  useStopDevServer,
  type PortEntry,
} from "@/hooks/queries";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

function PortCard({
  entry,
  onPreview,
}: {
  entry: PortEntry;
  onPreview: (port: number) => void;
}) {
  const terminatePort = useTerminatePort();
  const stopDev = useStopDevServer();
  const [confirmTerminate, setConfirmTerminate] = useState(false);

  if (entry.status === "free") {
    return (
      <div className="rounded-lg border border-dashed border-muted-foreground/20 p-3 flex items-center justify-between opacity-50">
        <span className="text-sm font-mono text-muted-foreground">
          {entry.port}
        </span>
        <Badge variant="outline" className="text-xs">
          Free
        </Badge>
      </div>
    );
  }

  if (entry.status === "untracked") {
    return (
      <>
        <div className="rounded-lg border border-yellow-500/40 bg-yellow-500/5 p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-mono font-medium">{entry.port}</span>
            <Badge
              variant="outline"
              className="text-xs border-yellow-500/40 text-yellow-600 dark:text-yellow-400"
            >
              <AlertTriangle className="w-3 h-3 mr-1" />
              Untracked
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            Occupied by an unknown process — likely a dev server from a previous
            server session.
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs gap-1"
              onClick={() => onPreview(entry.port)}
            >
              <Eye className="w-3 h-3" />
              Preview
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs gap-1"
              asChild
            >
              <a
                href={`http://localhost:${entry.port}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink className="w-3 h-3" />
                Open
              </a>
            </Button>
            <Button
              variant="destructive"
              size="sm"
              className="h-7 text-xs gap-1"
              onClick={() => setConfirmTerminate(true)}
              disabled={terminatePort.isPending}
            >
              {terminatePort.isPending ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Square className="w-3 h-3" />
              )}
              Terminate
            </Button>
          </div>
        </div>

        <Dialog open={confirmTerminate} onOpenChange={setConfirmTerminate}>
          <DialogContent showCloseButton={false}>
            <DialogHeader>
              <DialogTitle>Terminate process on port {entry.port}?</DialogTitle>
              <DialogDescription>
                This will forcefully stop whatever is running on this port.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setConfirmTerminate(false)}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  terminatePort.mutate(entry.port, {
                    onSuccess: () => {
                      toast.success(`Terminated process on port ${entry.port}`);
                      setConfirmTerminate(false);
                    },
                    onError: (err) =>
                      toast.error(
                        err instanceof Error ? err.message : "Termination failed",
                      ),
                  });
                }}
                disabled={terminatePort.isPending}
              >
                {terminatePort.isPending ? (
                  <Loader2 className="w-3 h-3 animate-spin mr-2" />
                ) : (
                  <Square className="w-3 h-3 mr-2" />
                )}
                Terminate
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </>
    );
  }

  return (
    <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-sm font-mono font-medium">{entry.port}</span>
        <Badge variant="default" className="text-xs gap-1">
          <Square className="w-2.5 h-2.5 fill-current" />
          {entry.devServerStatus}
        </Badge>
      </div>
      <div className="text-xs text-muted-foreground">
        <span className="font-medium text-foreground">
          {entry.providerId}/{entry.modelId}
        </span>
        {entry.batchId && (
          <span className="ml-2 text-muted-foreground">
            batch #{entry.batchId}
          </span>
        )}
      </div>
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          className="h-7 text-xs gap-1"
          onClick={() => onPreview(entry.port)}
        >
          <Eye className="w-3 h-3" />
          Preview
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="h-7 text-xs gap-1"
          asChild
        >
          <a
            href={`http://localhost:${entry.port}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <ExternalLink className="w-3 h-3" />
            Open
          </a>
        </Button>
        <Button
          variant="destructive"
          size="sm"
          className="h-7 text-xs gap-1"
          onClick={() =>
            stopDev.mutate({ sessionId: entry.sessionId, batchId: entry.batchId }, {
              onSuccess: () =>
                toast.success(
                  `Stopped dev server for session ${entry.sessionId}`,
                ),
              onError: (err) =>
                toast.error(
                  err instanceof Error ? err.message : "Stop failed",
                ),
            })
          }
          disabled={stopDev.isPending}
        >
          {stopDev.isPending ? (
            <Loader2 className="w-3 h-3 animate-spin" />
          ) : (
            <Square className="w-3 h-3" />
          )}
          Stop
        </Button>
      </div>
    </div>
  );
}

export default function Devtools() {
  const { data } = useDevtoolsPorts();
  const [previewPort, setPreviewPort] = useState<number | null>(null);

  const ports = data?.ports ?? [];
  const freeCount = ports.filter((p) => p.status === "free").length;
  const sessionCount = ports.filter((p) => p.status === "session").length;
  const untrackedCount = ports.filter((p) => p.status === "untracked").length;

  return (
    <div className="h-[calc(100vh-57px)] flex flex-col overflow-hidden">
      <div className="flex items-center justify-between px-6 py-3 border-b bg-background/80 backdrop-blur-lg z-10">
        <div className="flex items-center gap-4">
          <h1 className="text-lg font-semibold">Dev Server Ports</h1>
          {data && (
            <div className="flex gap-3 text-sm text-muted-foreground">
              <span>
                {freeCount}{" "}
                <span className="text-xs opacity-70">free</span>
              </span>
              <span>
                {sessionCount}{" "}
                <span className="text-xs opacity-70">active</span>
              </span>
              {untrackedCount > 0 && (
                <span className="text-yellow-600 dark:text-yellow-400">
                  {untrackedCount}{" "}
                  <span className="text-xs opacity-70">untracked</span>
                </span>
              )}
            </div>
          )}
        </div>
        {data && (
          <span className="text-xs text-muted-foreground font-mono">
            {data.range.start}–{data.range.end}
          </span>
        )}
      </div>

      <div className="flex-1 overflow-auto p-6 space-y-4">
        <Alert
          variant="default"
          className="border-muted-foreground/20 bg-muted/30"
        >
          <Info className="h-4 w-4" />
          <AlertDescription className="text-sm text-muted-foreground">
            Port-to-session mapping is held in server memory. After a server
            restart, previously running dev servers will appear as{" "}
            <span className="font-medium text-yellow-600 dark:text-yellow-400">
              untracked
            </span>{" "}
            - you can preview them, terminate them, or just restart the dev
            server
            from the Runs page.
          </AlertDescription>
        </Alert>

        <div
          className={cn(
            "grid gap-3",
            "grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4",
          )}
        >
          {ports.map((entry) => (
            <PortCard
              key={entry.port}
              entry={entry}
              onPreview={setPreviewPort}
            />
          ))}
        </div>
      </div>

      <Dialog
        open={previewPort !== null}
        onOpenChange={(open) => {
          if (!open) setPreviewPort(null);
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="max-w-4xl h-[80vh] flex flex-col p-0 gap-0"
        >
          <DialogHeader className="px-4 py-3 border-b shrink-0">
            <div className="flex items-center justify-between">
              <DialogTitle className="font-mono text-sm">
                localhost:{previewPort}
              </DialogTitle>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" className="h-7" asChild>
                  <a
                    href={`http://localhost:${previewPort}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink className="w-3 h-3 mr-1" />
                    Open
                  </a>
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="h-7 w-7"
                  onClick={() => setPreviewPort(null)}
                >
                  <X className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
            <DialogDescription className="sr-only">
              Preview of port {previewPort}
            </DialogDescription>
          </DialogHeader>
          {previewPort && (
            <iframe
              src={`http://localhost:${previewPort}`}
              className="flex-1 w-full border-0"
              title={`Preview port ${previewPort}`}
              sandbox="allow-same-origin allow-scripts allow-popups allow-forms"
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

import {
  ExternalLink,
  Loader2,
  Maximize2,
  Minimize2,
  Play,
  Square,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Session } from "@/hooks/queries";

export type SessionCardActionsProps = {
  session: Session;
  expanded: boolean;
  onExpand: () => void;
  onRequestDeleteSession: (session: Session) => void;
  isDeletePending: boolean;
  onRun: () => void;
  onStartDev: () => void;
  onStopDev: () => void;
  runPending: boolean;
  startDevPending: boolean;
  stopDevPending: boolean;
};

/**
 * Toolbar actions for a session card (run/dev/expand/delete).
 * Keep new controls here so action UX can evolve without touching the preview/info areas.
 */
export function SessionCardActions({
  session,
  expanded,
  onExpand,
  onRequestDeleteSession,
  isDeletePending,
  onRun,
  onStartDev,
  onStopDev,
  runPending,
  startDevPending,
  stopDevPending,
}: SessionCardActionsProps) {
  const isDevRunning = session.devServerStatus === "running";
  const isDevStarting = session.devServerStatus === "starting";
  const canStartDev =
    session.status === "completed" && session.devServerStatus === "stopped";
  const canRun =
    session.status === "uninitialized" || session.status === "setup_failed";

  return (
    <div className="flex items-center gap-1">
      {canRun && (
        <Button
          variant="default"
          size="sm"
          className="h-7 gap-1"
          onClick={onRun}
          disabled={runPending}
        >
          {runPending ? (
            <Loader2 className="w-3 h-3 animate-spin" />
          ) : (
            <Play className="w-3 h-3" />
          )}
          Run
        </Button>
      )}

      {canStartDev && (
        <Button
          variant="outline"
          size="sm"
          className="h-7 gap-1"
          onClick={onStartDev}
          disabled={startDevPending}
        >
          {startDevPending ? (
            <Loader2 className="w-3 h-3 animate-spin" />
          ) : (
            <Play className="w-3 h-3" />
          )}
          Start Dev
        </Button>
      )}

      {(isDevRunning || isDevStarting) && (
        <Button
          variant="destructive"
          size="sm"
          className="h-7 gap-1"
          onClick={onStopDev}
          disabled={stopDevPending}
        >
          {stopDevPending ? (
            <Loader2 className="w-3 h-3 animate-spin" />
          ) : (
            <Square className="w-3 h-3" />
          )}
          Stop
        </Button>
      )}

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
  );
}

import {
  ExternalLink,
  Loader2,
  Maximize2,
  Minimize2,
  MoreVertical,
  Play,
  Square,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
    <div className="flex items-center gap-1.5 bg-muted/50 rounded-md p-1">
      {canRun && (
        <Button
          variant="default"
          size="sm"
          className="h-7 gap-1 px-2"
          onClick={onRun}
          disabled={runPending}
          aria-label="Run session"
          title="Run session"
        >
          {runPending ? (
            <Loader2 className="w-3 h-3 animate-spin" />
          ) : (
            <Play className="w-3 h-3" />
          )}
          <span className="hidden sm:inline">Run</span>
        </Button>
      )}

      {canStartDev && (
        <Button
          variant="outline"
          size="sm"
          className="h-7 gap-1 px-2"
          onClick={onStartDev}
          disabled={startDevPending}
          aria-label="Start dev server"
          title="Start dev server"
        >
          {startDevPending ? (
            <Loader2 className="w-3 h-3 animate-spin" />
          ) : (
            <Play className="w-3 h-3" />
          )}
          <span className="hidden sm:inline">Start Dev</span>
        </Button>
      )}

      {(isDevRunning || isDevStarting) && (
        <Button
          variant="destructive"
          size="sm"
          className="h-7 gap-1 px-2"
          onClick={onStopDev}
          disabled={stopDevPending}
          aria-label="Stop dev server"
          title="Stop dev server"
        >
          {stopDevPending ? (
            <Loader2 className="w-3 h-3 animate-spin" />
          ) : (
            <Square className="w-3 h-3" />
          )}
          <span className="hidden sm:inline">Stop</span>
        </Button>
      )}

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            className="h-7 w-7"
            aria-label="More session actions"
          >
            <MoreVertical className="w-4 h-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          {session.port && isDevRunning && (
            <DropdownMenuItem asChild>
              <a
                href={`http://localhost:${session.port}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center cursor-pointer"
              >
                <ExternalLink className="w-4 h-4 mr-2" />
                Open in new tab
              </a>
            </DropdownMenuItem>
          )}

          <DropdownMenuItem onClick={onExpand} className="cursor-pointer">
            {expanded ? (
              <>
                <Minimize2 className="w-4 h-4 mr-2" />
                Minimize
              </>
            ) : (
              <>
                <Maximize2 className="w-4 h-4 mr-2" />
                Maximize
              </>
            )}
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <DropdownMenuItem
            onClick={() => onRequestDeleteSession(session)}
            disabled={isDeletePending}
            className="text-destructive focus:text-destructive cursor-pointer"
          >
            {isDeletePending ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <Trash2 className="w-4 h-4 mr-2" />
            )}
            Delete session
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

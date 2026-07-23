import { Badge } from "@/components/ui/badge";
import { Info } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { Session } from "@/hooks/queries";
import { DevServerStatusBadge } from "./DevServerStatusBadge";
import { SessionStatusBadge } from "./SessionStatusBadge";

export type SessionCardMetaProps = {
  session: Session;
  showBatchName?: boolean;
};

/**
 * Identity + status chips for the card header (separate from action buttons).
 */
export function SessionCardMeta({
  session,
  showBatchName,
}: SessionCardMetaProps) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1.5">
      <div className="flex min-w-0 flex-col">
        <div
          className="truncate text-sm font-medium"
          title={`${session.providerId}/${session.modelId}`}
        >
          {session.providerId}/{session.modelId}
        </div>
        {showBatchName && session.batchName && (
          <span
            className="truncate text-xs font-normal text-muted-foreground"
            title={session.batchName}
          >
            {session.batchName}
          </span>
        )}
      </div>
      <Dialog>
        <DialogTrigger asChild>
          <button
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            aria-label="Session details"
          >
            <Info className="w-4 h-4" />
          </button>
        </DialogTrigger>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="truncate pr-6">
              {session.providerId}/{session.modelId}
            </DialogTitle>
            <DialogDescription>
              {session.promptTitle || "Untitled prompt"}
              {showBatchName && session.batchName
                ? ` · ${session.batchName}`
                : ""}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <dl className="grid gap-3 text-sm">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted-foreground">Template</dt>
                <dd>
                  <Badge variant="outline" className="max-w-[220px] truncate">
                    {session.starterTemplate}
                  </Badge>
                </dd>
              </div>
              {session.thinkingLevel && session.thinkingLevel !== "off" && (
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-muted-foreground">Reasoning</dt>
                  <dd>
                    <Badge variant="outline" className="text-xs capitalize">
                      {session.thinkingLevel}
                    </Badge>
                  </dd>
                </div>
              )}
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted-foreground">Session Status</dt>
                <dd>
                  <SessionStatusBadge status={session.status} />
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted-foreground">Dev Server</dt>
                <dd>
                  <DevServerStatusBadge status={session.devServerStatus} />
                </dd>
              </div>
              {session.port && (
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-muted-foreground">Port</dt>
                  <dd>
                    <Badge variant="outline" className="text-xs">
                      {session.port}
                    </Badge>
                  </dd>
                </div>
              )}
            </dl>

            <div className="space-y-2 border-t pt-4">
              <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                Prompt Text
              </p>
              <pre className="max-h-[min(40vh,20rem)] overflow-y-auto whitespace-pre-wrap rounded-md bg-muted/40 px-3 py-2.5 font-mono text-xs leading-relaxed text-foreground/80">
                {session.promptText || "No prompt text"}
              </pre>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

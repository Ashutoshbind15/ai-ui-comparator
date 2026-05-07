import { Badge } from "@/components/ui/badge";
import { Info } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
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
export function SessionCardMeta({ session, showBatchName }: SessionCardMetaProps) {
  return (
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
      <Popover>
        <PopoverTrigger asChild>
          <button className="text-muted-foreground hover:text-foreground transition-colors flex items-center justify-center h-6 w-6 rounded-md hover:bg-muted">
            <Info className="w-4 h-4" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-3 flex flex-col gap-3" align="start">
          <div className="flex items-center justify-between gap-6">
            <span className="text-sm text-muted-foreground">Prompt</span>
            <Badge variant="outline" className="max-w-[220px] truncate">
              {session.promptTitle || "Untitled prompt"}
            </Badge>
          </div>
          <div className="flex items-center justify-between gap-6">
            <span className="text-sm text-muted-foreground">Template</span>
            <Badge variant="outline" className="max-w-[220px] truncate">
              {session.starterTemplate}
            </Badge>
          </div>
          {session.thinkingLevel && session.thinkingLevel !== "off" && (
            <div className="flex items-center justify-between gap-6">
              <span className="text-sm text-muted-foreground">Reasoning</span>
              <Badge variant="outline" className="text-xs capitalize">
                {session.thinkingLevel}
              </Badge>
            </div>
          )}
          <div className="flex items-center justify-between gap-6">
            <span className="text-sm text-muted-foreground">Session Status</span>
            <SessionStatusBadge status={session.status} />
          </div>
          <div className="flex items-center justify-between gap-6">
            <span className="text-sm text-muted-foreground">Dev Server</span>
            <DevServerStatusBadge status={session.devServerStatus} />
          </div>
          {session.port && (
            <div className="flex items-center justify-between gap-6">
              <span className="text-sm text-muted-foreground">Port</span>
              <Badge variant="outline" className="text-xs">
                {session.port}
              </Badge>
            </div>
          )}
          <div className="border-t pt-3">
            <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider mb-2">
              Prompt Text
            </p>
            <pre className="max-h-40 overflow-y-auto whitespace-pre-wrap font-mono text-xs leading-relaxed text-foreground/80">
              {session.promptText}
            </pre>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}

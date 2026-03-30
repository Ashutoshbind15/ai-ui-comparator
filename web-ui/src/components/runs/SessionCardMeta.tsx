import { Badge } from "@/components/ui/badge";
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
      <SessionStatusBadge status={session.status} />
      <DevServerStatusBadge status={session.devServerStatus} />
      {session.port && (
        <Badge variant="outline" className="text-xs">
          Port: {session.port}
        </Badge>
      )}
    </div>
  );
}
